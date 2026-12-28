import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useStartTrialFlow } from '../src/data/useStartTrialFlow';
import { CheckinPill } from '../src/ui/CheckinPill';
import { MarkSafeButton } from '../src/ui/MarkSafeButton';
import { Button } from '../src/ui/Button';
import FoodDetail from '../app/food/[id]';
import { startTrial, confirmSafe, cancelTrial } from '../src/trialLifecycle/sqlite';
import { recordObservation } from '../src/observation/sqlite';
import type { FoodWithStatus } from '../src/data/queries';

jest.mock('../src/trialLifecycle/sqlite', () => ({
  startTrial: jest.fn(), confirmSafe: jest.fn(), cancelTrial: jest.fn(),
}));
jest.mock('../src/observation/sqlite', () => ({ recordObservation: jest.fn() }));
jest.mock('../src/data/queries', () => ({
  useBaby: () => ({ defaultWindowDays: 3 }),
  useFoodsWithStatus: () => mockFoods,
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { exists: () => false } }) }));
jest.mock('../src/i18n', () => ({ foodLabel: (food: { name: string }) => food.name }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'egg' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/ui/useFreshNow', () => ({ useFreshNow: () => new Date('2026-07-20T12:00:00Z') }));

const currentTrial = {
  id: 't1', foodId: 'egg', startedAt: new Date('2026-07-19T12:00:00Z'),
  windowDays: 3, outcome: null, endedAt: null,
  reactions: [], observations: [{ id: 'o1', trialId: 't1', occurredAt: new Date('2026-07-20T10:00:00Z'), note: null, backfilledAt: null }],
};
const mockFoods: FoodWithStatus[] = [{
  food: { id: 'egg', name: 'foodName.egg', isCustom: false, allergenGroup: 'egg' },
  status: 'testing', latest: currentTrial, trials: [currentTrial],
}];
const milk = { id: 'milk', name: 'foodName.milk', isCustom: false, allergenGroup: 'milk' };
let mockFocused = true;
let start: ReturnType<typeof useStartTrialFlow>;
let view: ReactTestRenderer;

function StartProbe() {
  start = useStartTrialFlow(mockFoods, 3);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => view?.unmount());
  jest.restoreAllMocks();
});

test('a failed start reports a save error without offering cancellation', async () => {
  jest.mocked(startTrial).mockResolvedValue({ ok: false, reason: 'persistence_failed' });
  const onStarted = jest.fn();
  act(() => { view = create(<StartProbe />); });
  await act(async () => { await start(milk, onStarted); });
  expect(Alert.alert).toHaveBeenCalledWith('errors.generic');
  expect(cancelTrial).not.toHaveBeenCalled();
  expect(onStarted).not.toHaveBeenCalled();
});

test('confirmed replacement uses one atomic command and reports failure', async () => {
  jest.mocked(startTrial)
    .mockResolvedValueOnce({ ok: false, reason: 'trial_in_progress' })
    .mockResolvedValueOnce({ ok: false, reason: 'persistence_failed' });
  const onStarted = jest.fn();
  act(() => { view = create(<StartProbe />); });
  await act(async () => { await start(milk, onStarted); });
  const confirm = jest.mocked(Alert.alert).mock.calls[0][2]?.find((button) => button.style === 'destructive');
  expect(confirm).toBeDefined();
  await act(async () => { await confirm?.onPress?.(); });
  expect(startTrial).toHaveBeenLastCalledWith({ food: milk, windowDays: 3, replaceActiveTrialId: 't1' });
  expect(startTrial).toHaveBeenCalledTimes(2);
  expect(cancelTrial).not.toHaveBeenCalled();
  expect(onStarted).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenLastCalledWith('errors.generic');
});

test.each(['start', 'cancel and start'])('a parent who opened another screen while iOS was answering stays there: %s', async (path) => {
  let answer!: (result: never) => void;
  const waiting = new Promise<never>((resolve) => { answer = resolve; });
  if (path === 'start') jest.mocked(startTrial).mockReturnValueOnce(waiting);
  else jest.mocked(startTrial).mockResolvedValueOnce({ ok: false, reason: 'trial_in_progress' }).mockReturnValueOnce(waiting);
  const onStarted = jest.fn();
  act(() => { view = create(<StartProbe />); });
  const started = start(milk, onStarted);
  if (path !== 'start') {
    await act(async () => { await started; });
    void jest.mocked(Alert.alert).mock.calls[0][2]?.find((button) => button.style === 'destructive')?.onPress?.();
  }

  mockFocused = false;
  await act(async () => { answer({ ok: true } as never); });

  expect(onStarted).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledTimes(path === 'start' ? 0 : 1);
});

test('cancel and start returns to 오늘 when the page is still in front', async () => {
  jest.mocked(startTrial)
    .mockResolvedValueOnce({ ok: false, reason: 'trial_in_progress' })
    .mockResolvedValueOnce({ ok: true } as never);
  const onStarted = jest.fn();
  act(() => { view = create(<StartProbe />); });
  await act(async () => { await start(milk, onStarted); });
  expect(onStarted).not.toHaveBeenCalled();
  const confirm = jest.mocked(Alert.alert).mock.calls[0][2]?.find((button) => button.style === 'destructive');
  await act(async () => { await confirm?.onPress?.(); });
  expect(onStarted).toHaveBeenCalledTimes(1);
});

test('a food with a recorded reaction asks before starting, and starts only on confirm', async () => {
  jest.mocked(startTrial).mockResolvedValue({ ok: true } as never);
  const reactedTrial = { ...currentTrial, id: 't0', foodId: 'milk', outcome: 'reacted' as const, endedAt: new Date('2026-07-10T12:00:00Z') };
  const foods: FoodWithStatus[] = [{ food: milk, status: 'reacted', latest: reactedTrial, trials: [reactedTrial] }];
  let startReacted: ReturnType<typeof useStartTrialFlow> | undefined;
  function ReactedProbe() {
    startReacted = useStartTrialFlow(foods, 3);
    return null;
  }
  const onStarted = jest.fn();
  act(() => { view = create(<ReactedProbe />); });
  await act(async () => { await startReacted?.(milk, onStarted); });
  expect(startTrial).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledWith('food.retestReactedTitle', 'food.retestReactedBody', expect.any(Array));
  const buttons = jest.mocked(Alert.alert).mock.calls[0][2];
  expect(buttons?.find((button) => button.style === 'cancel')?.text).toBe('food.close');
  const confirm = buttons?.find((button) => button.text === 'food.retestReactedConfirm');
  await act(async () => { confirm?.onPress?.(); });
  expect(startTrial).toHaveBeenCalledWith({ food: milk, windowDays: 3 });
  expect(onStarted).toHaveBeenCalledTimes(1);
});

test('a failed safe confirmation is visible', async () => {
  jest.mocked(confirmSafe).mockResolvedValue({ ok: false, reason: 'persistence_failed' });
  act(() => { view = create(<MarkSafeButton trial={currentTrial} />); });
  await act(async () => { view.root.findByType(Button).props.onPress(); });
  expect(confirmSafe).toHaveBeenCalledWith({ trialId: 't1' });
  expect(Alert.alert).toHaveBeenCalledWith('errors.generic');
});

test('zero-coverage safe confirmation still requires the explicit extra tap', async () => {
  jest.mocked(confirmSafe).mockResolvedValue({ ok: false, reason: 'persistence_failed' });
  act(() => { view = create(<MarkSafeButton trial={{ ...currentTrial, observations: [] }} />); });
  act(() => { view.root.findByType(Button).props.onPress(); });
  expect(confirmSafe).not.toHaveBeenCalled();
  const confirm = jest.mocked(Alert.alert).mock.calls[0][2]?.[0];
  await act(async () => { await confirm?.onPress?.(); });
  expect(confirmSafe).toHaveBeenCalledTimes(1);
  expect(Alert.alert).toHaveBeenLastCalledWith('errors.generic');
});

test('a failed cancellation from Food detail is visible', async () => {
  jest.mocked(cancelTrial).mockResolvedValue({ ok: false, reason: 'persistence_failed' });
  act(() => { view = create(<FoodDetail />); });
  const cancel = view.root.findAllByType(Button).find((button) => button.props.label === 'food.cancelTrial');
  expect(cancel).toBeDefined();
  act(() => { cancel?.props.onPress(); });
  const confirm = jest.mocked(Alert.alert).mock.calls[0][2]?.find((button) => button.style === 'destructive');
  await act(async () => { await confirm?.onPress?.(); });
  expect(cancelTrial).toHaveBeenCalledWith({ trialId: 't1' });
  expect(Alert.alert).toHaveBeenLastCalledWith('errors.generic');
});

// The second half of a double tap lands on a button that has only just come up (D-63).
// A change at 12:00:00.999 is stored as 12:00:00: 300 ms later it reads as 1299 ms old.
const changedAt = new Date('2026-07-20T12:00:00Z');
const atAge = (ms: number) => jest.spyOn(Date, 'now').mockReturnValue(changedAt.getTime() + ms);

test('a double tap that starts a Trial records no check-in', async () => {
  jest.mocked(recordObservation).mockResolvedValue({ ok: true } as never);
  const justStarted = { ...currentTrial, startedAt: changedAt, observations: [] };
  act(() => { view = create(<CheckinPill foodId="egg" trial={justStarted} now={changedAt} filled />); });
  const tap = () => act(async () => { view.root.findAllByProps({ accessibilityHint: 'food.checkinHint' })[0].props.onPress(); });
  atAge(1299);
  await tap();
  expect(recordObservation).not.toHaveBeenCalled();
  atAge(2000);
  await tap();
  expect(recordObservation).toHaveBeenCalledTimes(1);
});

const safeBefore = { ...currentTrial, id: 't0', foodId: 'milk', outcome: 'safe' as const, endedAt: new Date('2026-07-10T12:00:00Z') };
const markedSafe = { ...currentTrial, foodId: 'milk', outcome: 'safe' as const, endedAt: changedAt };
const stopped = { ...currentTrial, foodId: 'milk', outcome: 'cancelled' as const, endedAt: changedAt };
test.each([
  ['안전으로 표시', { status: 'safe' as const, latest: markedSafe, trials: [markedSafe] }],
  ['관찰 중단', { status: 'untried' as const, latest: undefined, trials: [stopped] }],
  ['관찰 중단 of a food that was safe', { status: 'safe' as const, latest: safeBefore, trials: [safeBefore, stopped] }],
])('a double tap on %s starts no new Trial', async (_, milkNow) => {
  jest.mocked(startTrial).mockResolvedValue({ ok: true } as never);
  const foods: FoodWithStatus[] = [{ food: milk, ...milkNow }];
  let again: ReturnType<typeof useStartTrialFlow> | undefined;
  function EndedProbe() {
    again = useStartTrialFlow(foods, 3);
    return null;
  }
  act(() => { view = create(<EndedProbe />); });
  const tap = () => act(async () => { await again?.(milk); });
  atAge(1299);
  await tap();
  expect(startTrial).not.toHaveBeenCalled();
  atAge(2000);
  await tap();
  expect(startTrial).toHaveBeenCalledTimes(1);
  // A phone clock that was moved back must not block the button until it catches up.
  atAge(-3_600_000);
  await tap();
  expect(startTrial).toHaveBeenCalledTimes(2);
});
