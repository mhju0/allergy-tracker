import {
  autoclosedBy, deriveStatus, decideStartTrial, isWindowElapsed,
  latestTrial, pendingAutoclose, reactionTrial, windowEnd, TrialLike,
} from './status';
import { MS_PER_DAY } from '../observation';

const D = (s: string) => new Date(s);
let n = 0;
const mk = (over: Partial<TrialLike>): TrialLike => ({
  id: `t${n++}`, startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3, outcome: null, ...over,
});

describe('deriveStatus', () => {
  test('no trials → untried', () => {
    expect(deriveStatus([])).toBe('untried');
  });
  test('active trial → testing (even past window — no auto-flip)', () => {
    expect(deriveStatus([mk({})])).toBe('testing');
  });
  test('latest outcome safe → safe', () => {
    expect(deriveStatus([mk({ outcome: 'safe' })])).toBe('safe');
  });
  test('latest outcome reacted → reacted', () => {
    expect(deriveStatus([mk({ outcome: 'reacted' })])).toBe('reacted');
  });
  test('retest wins: reacted then later safe → safe', () => {
    expect(deriveStatus([
      mk({ startedAt: D('2026-07-01T10:00:00Z'), outcome: 'reacted' }),
      mk({ startedAt: D('2026-07-10T10:00:00Z'), outcome: 'safe' }),
    ])).toBe('safe');
  });
  test('cancelled trials are invisible: safe then cancelled → safe', () => {
    expect(deriveStatus([
      mk({ startedAt: D('2026-07-01T10:00:00Z'), outcome: 'safe' }),
      mk({ startedAt: D('2026-07-10T10:00:00Z'), outcome: 'cancelled' }),
    ])).toBe('safe');
  });
  test('only cancelled trials → untried', () => {
    expect(deriveStatus([mk({ outcome: 'cancelled' })])).toBe('untried');
  });
});

describe('window math', () => {
  const t = mk({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 });
  test('windowEnd = startedAt + windowDays', () => {
    expect(windowEnd(t).getTime()).toBe(D('2026-07-01T10:00:00Z').getTime() + 3 * MS_PER_DAY);
  });
  test('not elapsed 1ms before boundary', () => {
    expect(isWindowElapsed(t, new Date(windowEnd(t).getTime() - 1))).toBe(false);
  });
  test('elapsed exactly at boundary', () => {
    expect(isWindowElapsed(t, windowEnd(t))).toBe(true);
  });
});

describe('latestTrial', () => {
  test('keeps input order on equal timestamps without mutating the records', () => {
    const first = mk({ outcome: 'reacted' });
    const second = mk({ outcome: 'safe' });
    const rows = [first, second];
    expect(latestTrial(rows)).toBe(first);
    expect(rows).toEqual([first, second]);
  });
  test('picks most recent non-cancelled by startedAt', () => {
    const a = mk({ startedAt: D('2026-07-01T00:00:00Z'), outcome: 'safe' });
    const b = mk({ startedAt: D('2026-07-05T00:00:00Z'), outcome: 'cancelled' });
    expect(latestTrial([a, b])?.id).toBe(a.id);
  });
});

describe('reactionTrial', () => {
  const older = mk({ startedAt: D('2026-07-01T00:00:00Z'), outcome: 'cancelled' });
  const newer = mk({ startedAt: D('2026-07-05T00:00:00Z'), outcome: 'cancelled' });
  test('only cancelled trials → the most recent one, whatever the row order', () => {
    expect(reactionTrial([older, newer])).toBe(newer);
    expect(reactionTrial([newer, older])).toBe(newer);
  });
  test('a trial that was not cancelled wins over a later cancelled one', () => {
    const safe = mk({ startedAt: D('2026-06-20T00:00:00Z'), outcome: 'safe' });
    expect(reactionTrial([older, safe, newer])).toBe(safe);
  });
  test('no trials → none', () => {
    expect(reactionTrial([])).toBeUndefined();
  });
});

describe('decideStartTrial', () => {
  // Trials reaching this decision carry their Observations: whether the window was
  // ever observed is what decides which outcome an autoclose writes.
  const obs = (over: Partial<TrialLike>, ...days: string[]) => ({
    ...mk(over), observations: days.map((d) => ({ occurredAt: D(d) })),
  });

  test('no active trial → allowed, nothing to close', () => {
    expect(decideStartTrial(undefined, D('2026-07-04T10:00:00Z')))
      .toEqual({ allowed: true, autoClose: null });
  });
  test('an elapsed window that was observed closes 안전', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 }, '2026-07-02T10:00:00Z');
    expect(decideStartTrial(t, D('2026-07-04T10:00:00Z')))
      .toEqual({ allowed: true, autoClose: { trialId: t.id, outcome: 'safe' } });
  });
  // Elapsed time is not evidence. This used to write 'safe', so starting the
  // next food could print 안전 for a food nobody ever watched.
  test('an elapsed window nobody observed closes 미완료, not 안전', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 });
    expect(decideStartTrial(t, D('2026-07-04T10:00:00Z')))
      .toEqual({ allowed: true, autoClose: { trialId: t.id, outcome: 'cancelled' } });
  });
  test('a single backfilled day is still an observation', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 }, '2026-07-03T10:00:00Z');
    const d = decideStartTrial(t, D('2026-07-04T10:00:00Z'));
    expect(d.allowed && d.autoClose?.outcome).toBe('safe');
  });
  test('active trial inside window → blocked', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 });
    expect(decideStartTrial(t, D('2026-07-03T10:00:00Z')))
      .toEqual({ allowed: false, reason: 'trial_in_progress' });
  });
});

// Both screens that disclose the silent autoclose used to restate the rule
// themselves — the picker predicting it, Home reconstructing it from
// timestamps. These are those two questions, asked of the rule.
describe('pendingAutoclose', () => {
  const obs = (over: Partial<TrialLike>, ...days: string[]) => ({
    ...mk(over), observations: days.map((d) => ({ occurredAt: D(d) })),
  });
  const entry = (status: 'testing' | 'safe' | 'untried', latest?: ReturnType<typeof obs>) =>
    ({ status, latest });

  test('elapsed observed trial → that food would be closed 안전', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 }, '2026-07-02T10:00:00Z');
    const foods = [entry('safe', obs({ outcome: 'safe' })), entry('testing', t)];
    expect(pendingAutoclose(foods, D('2026-07-04T10:00:00Z')))
      .toEqual({ food: foods[1], outcome: 'safe' });
  });
  test('elapsed unobserved trial → the picker is told it would be 미완료', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 });
    const foods = [entry('testing', t)];
    expect(pendingAutoclose(foods, D('2026-07-04T10:00:00Z'))?.outcome).toBe('cancelled');
  });
  test('window still running → nothing would be closed', () => {
    const t = obs({ startedAt: D('2026-07-01T10:00:00Z'), windowDays: 3 });
    expect(pendingAutoclose([entry('testing', t)], D('2026-07-03T09:00:00Z'))).toBeUndefined();
  });
  test('no active trial → nothing would be closed', () => {
    expect(pendingAutoclose([entry('safe', obs({ outcome: 'safe' }))], D('2026-07-04T10:00:00Z')))
      .toBeUndefined();
  });
});

describe('autoclosedBy', () => {
  const started = D('2026-07-04T10:00:00Z');
  const newTrial = mk({ id: 'new', startedAt: started });

  test('an explicit early cancellation at the next start is not an autoclose', () => {
    const closed = mk({
      id: 'old', startedAt: D('2026-07-03T10:00:00Z'), outcome: 'cancelled', endedAt: started,
    });
    expect(autoclosedBy([{ trials: [closed] }], newTrial)).toBeUndefined();
  });

  test('the trial closed at the new trial’s start instant', () => {
    const closed = mk({ id: 'old', outcome: 'safe', endedAt: started });
    const foods = [{ trials: [closed] }, { trials: [newTrial] }];
    expect(autoclosedBy(foods, newTrial)).toEqual({ food: foods[0], outcome: 'safe' });
  });
  // latestTrial hides cancelled trials, so reading each food's `latest` would
  // have made the 미완료 autoclose invisible — a silent write, undisclosed.
  test('an unobserved window closed 미완료 is still reported', () => {
    const closed = mk({ id: 'old', outcome: 'cancelled', endedAt: started });
    expect(autoclosedBy([{ trials: [closed] }], newTrial)?.outcome).toBe('cancelled');
  });
  test('a trial closed a moment earlier was not this start’s doing', () => {
    const closed = mk({ id: 'old', outcome: 'safe', endedAt: D('2026-07-04T09:59:59Z') });
    expect(autoclosedBy([{ trials: [closed] }], newTrial)).toBeUndefined();
  });
  test('a reacted trial is never an autoclose', () => {
    const closed = mk({ id: 'old', outcome: 'reacted', endedAt: started });
    expect(autoclosedBy([{ trials: [closed] }], newTrial)).toBeUndefined();
  });
  test('the starting trial never reports itself', () => {
    expect(autoclosedBy([{ trials: [newTrial] }], newTrial)).toBeUndefined();
  });
});
