import {
  createTrialLifecycle,
  type LifecycleFood,
  type LifecycleNotifier,
  type LifecyclePersistence,
  type LifecycleReaction,
  type LifecycleTransaction,
  type LifecycleTrial,
} from '.';
import { dayMark } from '../domain/calendar';

const D = (value: string) => new Date(value);
const NOW = D('2026-07-20T12:00:00Z');

const food = (id: string): LifecycleFood => ({ id, name: `foodName.${id}`, isCustom: false });
const trial = (over: Partial<LifecycleTrial> = {}): LifecycleTrial => ({
  id: 't1',
  foodId: 'egg',
  startedAt: D('2026-07-19T12:00:00Z'),
  windowDays: 3,
  outcome: null,
  endedAt: null,
  observations: [],
  ...over,
});

function harness(initialTrials: LifecycleTrial[] = []) {
  const foods = [food('egg'), food('milk')];
  const trials = initialTrials;
  const reactions: LifecycleReaction[] = [];
  let transactions = 0;
  const tx: LifecycleTransaction = {
    activeTrial: () => trials.find((item) => item.outcome === null),
    trialsForFood: (foodId) => trials.filter((item) => item.foodId === foodId),
    trialById: (trialId) => trials.find((item) => item.id === trialId),
    foodById: (foodId) => foods.find((item) => item.id === foodId),
    insertTrial: (item) => { trials.push(item); },
    insertReaction: (item) => { reactions.push(item); },
    closeOpenTrial: (trialId, outcome, endedAt) => {
      const item = trials.find((candidate) => candidate.id === trialId && candidate.outcome === null);
      if (!item) return false;
      item.outcome = outcome;
      item.endedAt = endedAt;
      return true;
    },
    markReacted: (trialId, endedAt) => {
      const item = trials.find((candidate) => candidate.id === trialId);
      if (!item) return;
      item.outcome = 'reacted';
      item.endedAt = endedAt;
    },
  };
  const persistence: LifecyclePersistence = {
    transaction: (work) => {
      transactions++;
      return work(tx);
    },
  };
  const notifier: jest.Mocked<LifecycleNotifier> = {
    ensurePermission: jest.fn(async () => true),
    permissionGranted: jest.fn(async () => true),
    replace: jest.fn(async (_active) => undefined),
  };
  let id = 0;
  const clock = { now: NOW };
  const lifecycle = createTrialLifecycle({
    persistence,
    notifier,
    now: () => clock.now,
    newId: () => `new-${++id}`,
  });
  return { lifecycle, notifier, trials, reactions, clock, transactions: () => transactions };
}

describe('Trial lifecycle', () => {
  test('two starts at once create only one active Trial', async () => {
    const h = harness();

    const [first, second] = await Promise.all([
      h.lifecycle.start({ food: food('egg'), windowDays: 3 }),
      h.lifecycle.start({ food: food('milk'), windowDays: 3 }),
    ]);

    expect(first).toMatchObject({ ok: true, notifications: 'ready' });
    expect(second).toEqual({ ok: false, reason: 'trial_in_progress' });
    expect(h.trials).toHaveLength(1);
    expect(h.notifier.ensurePermission).toHaveBeenCalledTimes(1);
  });

  test('auto-closes an elapsed observed Trial and starts the next one atomically', async () => {
    const previous = trial({
      startedAt: D('2026-07-16T12:00:00Z'),
      observations: [{ id: 'o1', trialId: 't1', occurredAt: D('2026-07-17T09:00:00Z') }],
    });
    const h = harness([previous]);

    const result = await h.lifecycle.start({ food: food('milk'), windowDays: 5 });

    expect(result).toMatchObject({ ok: true, autoClosed: { trialId: 't1', outcome: 'safe' } });
    expect(previous).toMatchObject({ outcome: 'safe', endedAt: NOW });
    expect(h.trials[1]).toMatchObject({ foodId: 'milk', windowDays: 5, outcome: null, startedAt: NOW });
    expect(h.transactions()).toBe(1);
  });

  test('keeps a started Trial authoritative when notification delivery fails', async () => {
    const h = harness();
    h.notifier.replace.mockRejectedValueOnce(new Error('notifications unavailable'));

    const result = await h.lifecycle.start({ food: food('egg'), windowDays: 3 });

    expect(result).toMatchObject({ ok: true, notifications: 'degraded' });
    expect(h.trials).toHaveLength(1);
  });

  test('starts after notification denial and reports notifications as unavailable', async () => {
    const h = harness();
    h.notifier.ensurePermission.mockResolvedValueOnce(false);

    const result = await h.lifecycle.start({ food: food('egg'), windowDays: 3 });

    expect(result).toMatchObject({ ok: true, notifications: 'unavailable' });
    expect(h.notifier.replace).toHaveBeenCalledWith(undefined);
    expect(h.trials).toHaveLength(1);
  });

  test('records a reaction and closes its latest Trial in one transaction', async () => {
    const active = trial();
    const h = harness([active]);

    const result = await h.lifecycle.react({
      foodId: 'egg',
      symptoms: ['hives'],
      severity: 'moderate',
      occurredAt: D('2026-07-20T11:30:00Z'),
      note: null,
    });

    expect(result).toMatchObject({ ok: true, closedActive: true });
    expect(h.reactions).toHaveLength(1);
    expect(active).toMatchObject({ outcome: 'reacted', endedAt: NOW });
    expect(h.transactions()).toBe(1);
    await new Promise(setImmediate);
    expect(h.notifier.replace).toHaveBeenCalledWith(undefined);
  });

  test('a late reaction marks the latest Trial when every Trial of the food was cancelled', async () => {
    const older = trial({ id: 't0', startedAt: D('2026-07-10T12:00:00Z'), outcome: 'cancelled', endedAt: D('2026-07-11T12:00:00Z') });
    // Local times: the calendar checks below are about local days.
    const stopped = D('2026-07-17T15:00:00');
    const latest = trial({ startedAt: D('2026-07-17T12:00:00'), outcome: 'cancelled', endedAt: stopped });
    const milk = trial({ id: 't2', foodId: 'milk' });
    const h = harness([latest, older, milk]);

    const result = await h.lifecycle.react({
      foodId: 'egg',
      symptoms: ['hives'],
      severity: 'moderate',
      occurredAt: D('2026-07-20T11:30:00Z'),
      note: null,
    });

    expect(result).toMatchObject({ ok: true, closedActive: false });
    expect(h.reactions).toEqual([expect.objectContaining({ trialId: 't1' })]);
    expect(older.outcome).toBe('cancelled');
    // It keeps the day it was stopped, so the calendar marks no day that nobody watched.
    expect(latest).toMatchObject({ outcome: 'reacted', endedAt: stopped });
    expect(dayMark(D('2026-07-17T12:00:00'), [latest], [], [], NOW).tint).toBe('amber');
    expect(dayMark(D('2026-07-18T12:00:00'), [latest], [], [], NOW).tint).toBeNull();
    // Another food's running Trial and its reminders are left alone.
    expect(milk.outcome).toBeNull();
    expect(h.notifier.replace).not.toHaveBeenCalled();
  });

  test('a late reaction still goes to a finished Trial before a later cancelled one', async () => {
    const safe = trial({ id: 't0', startedAt: D('2026-07-10T12:00:00Z'), outcome: 'safe', endedAt: D('2026-07-13T12:00:00Z') });
    const cancelled = trial({ outcome: 'cancelled', endedAt: D('2026-07-19T15:00:00Z') });
    const h = harness([safe, cancelled]);

    await h.lifecycle.react({ foodId: 'egg', symptoms: ['rash'], severity: 'mild', occurredAt: NOW, note: null });

    expect(h.reactions).toEqual([expect.objectContaining({ trialId: 't0' })]);
    expect(safe).toMatchObject({ outcome: 'reacted', endedAt: NOW });
    expect(cancelled.outcome).toBe('cancelled');
  });

  test('a food that was never tried has no Trial for a reaction', async () => {
    const h = harness([trial()]);

    const result = await h.lifecycle.react({ foodId: 'milk', symptoms: ['rash'], severity: 'mild', occurredAt: NOW, note: null });

    expect(result).toEqual({ ok: false, reason: 'no_trial' });
    expect(h.reactions).toHaveLength(0);
  });

  test('rejects an early safe confirmation and idempotently accepts a closed Trial', async () => {
    const active = trial();
    const h = harness([active]);
    await expect(h.lifecycle.confirmSafe({ trialId: active.id }))
      .resolves.toEqual({ ok: false, reason: 'window_not_elapsed' });

    active.outcome = 'safe';
    active.endedAt = D('2026-07-20T11:00:00Z');
    await expect(h.lifecycle.confirmSafe({ trialId: active.id }))
      .resolves.toMatchObject({ ok: true, status: 'existing' });
    expect(h.notifier.replace).not.toHaveBeenCalled();
  });

  test('cancel never overwrites a finished Trial', async () => {
    const finished = trial({ outcome: 'safe', endedAt: D('2026-07-20T11:00:00Z') });
    const h = harness([finished]);

    const result = await h.lifecycle.cancel({ trialId: finished.id });

    expect(result).toMatchObject({ ok: true, status: 'existing' });
    expect(finished.outcome).toBe('safe');
    expect(h.notifier.replace).not.toHaveBeenCalled();
  });

  test('reminders that could not be cleared are cleared by the next reconcile', async () => {
    const h = harness([trial()]);
    h.notifier.replace.mockRejectedValueOnce(new Error('notifications unavailable'));

    await expect(h.lifecycle.react({ foodId: 'egg', symptoms: ['hives'], severity: 'mild', occurredAt: NOW, note: null }))
      .resolves.toMatchObject({ ok: true });
    await expect(h.lifecycle.reconcile()).resolves.toEqual({ ok: true, notifications: 'ready' });

    expect(h.notifier.replace.mock.calls).toEqual([[undefined], [undefined]]);
  });

  // While a Trial is running, every launch and return to the app asks iOS whether
  // notifications are allowed, and iOS can take seconds to answer. Records do not
  // wait for it (D-63).
  describe('while iOS has not answered about notifications', () => {
    const opened = async (trials: LifecycleTrial[], at = NOW) => {
      const h = harness(trials);
      h.clock.now = at;
      let answer!: (granted: boolean) => void;
      h.notifier.permissionGranted.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
      void h.lifecycle.reconcile();
      await Promise.resolve();
      expect(h.notifier.permissionGranted).toHaveBeenCalledTimes(1);
      const iosAnswers = async () => {
        answer(true);
        await new Promise(setImmediate);
      };
      return { ...h, iosAnswers };
    };

    test('a reaction is recorded at once, and its Trial keeps no reminder afterwards', async () => {
      const active = trial();
      const h = await opened([active]);

      await expect(h.lifecycle.react({ foodId: 'egg', symptoms: ['hives'], severity: 'moderate', occurredAt: NOW, note: null }))
        .resolves.toMatchObject({ ok: true, closedActive: true });

      expect(h.reactions).toHaveLength(1);
      expect(active).toMatchObject({ outcome: 'reacted', endedAt: NOW });
      expect(h.notifier.replace).not.toHaveBeenCalled();
      await h.iosAnswers();
      expect(h.notifier.replace).toHaveBeenLastCalledWith(undefined);
    });

    test.each([['confirmSafe', 'safe'], ['cancel', 'cancelled']] as const)('%s closes the Trial at once, and it keeps no reminder afterwards', async (command, outcome) => {
      const elapsed = trial({ startedAt: D('2026-07-16T12:00:00Z') });
      const h = await opened([elapsed]);

      await expect(h.lifecycle[command]({ trialId: elapsed.id })).resolves.toEqual({ ok: true, status: 'recorded' });

      expect(elapsed).toMatchObject({ outcome, endedAt: NOW });
      expect(h.notifier.replace).not.toHaveBeenCalled();
      await h.iosAnswers();
      expect(h.notifier.replace).toHaveBeenLastCalledWith(undefined);
    });

    test('a new Trial is recorded at once and ends up with the reminders', async () => {
      const h = await opened([trial()]);

      const started = h.lifecycle.start({ food: food('milk'), windowDays: 3, replaceActiveTrialId: 't1' });

      expect(h.trials).toEqual([
        expect.objectContaining({ id: 't1', outcome: 'cancelled', endedAt: NOW }),
        expect.objectContaining({ foodId: 'milk', outcome: null }),
      ]);
      await h.iosAnswers();
      await expect(started).resolves.toMatchObject({ ok: true, notifications: 'ready' });
      expect(h.notifier.replace).toHaveBeenLastCalledWith(expect.objectContaining({ food: food('milk') }));
    });

    test('a reaction to a Trial that has just started leaves no reminder behind', async () => {
      const h = await opened([trial()]);

      const started = h.lifecycle.start({ food: food('milk'), windowDays: 3, replaceActiveTrialId: 't1' });
      await h.lifecycle.react({ foodId: 'milk', symptoms: ['hives'], severity: 'moderate', occurredAt: NOW, note: null });

      expect(h.trials[1]).toMatchObject({ foodId: 'milk', outcome: 'reacted' });
      await h.iosAnswers();
      await started;
      expect(h.notifier.replace).toHaveBeenLastCalledWith(undefined);
    });

    test.each(['react', 'cancel'] as const)('a Trial started right after %s keeps its reminders', async (command) => {
      const h = await opened([trial()]);

      const closed = command === 'react'
        ? h.lifecycle.react({ foodId: 'egg', symptoms: ['hives'], severity: 'mild', occurredAt: NOW, note: null })
        : h.lifecycle.cancel({ trialId: 't1' });
      const started = h.lifecycle.start({ food: food('milk'), windowDays: 3 });

      await h.iosAnswers();
      await expect(Promise.all([closed, started])).resolves.toEqual([
        expect.objectContaining({ ok: true }), expect.objectContaining({ ok: true, notifications: 'ready' }),
      ]);
      expect(h.notifier.replace).toHaveBeenLastCalledWith(expect.objectContaining({ food: food('milk') }));
    });

    test('a reminder time that passed before iOS answered is left out', async () => {
      const h = await opened([trial({ startedAt: D('2026-07-20T18:00:00') })], D('2026-07-20T18:59:00'));
      h.clock.now = D('2026-07-20T19:00:01');
      await h.iosAnswers();

      expect(h.notifier.replace.mock.lastCall?.[0]?.planned[0]).toEqual({ kind: 'checkin', day: 2, fireAt: D('2026-07-21T09:00:00') });
    });
  });

  test('foreground reconciliation derives the future schedule from the active Trial', async () => {
    const active = trial();
    const h = harness([active]);

    const result = await h.lifecycle.reconcile();

    expect(result).toEqual({ ok: true, notifications: 'ready' });
    expect(h.notifier.ensurePermission).not.toHaveBeenCalled();
    expect(h.notifier.permissionGranted).toHaveBeenCalledTimes(1);
    expect(h.notifier.replace).toHaveBeenCalledWith(expect.objectContaining({
      trial: active,
      food: expect.objectContaining({ id: 'egg' }),
      planned: expect.any(Array),
    }));
  });
});
