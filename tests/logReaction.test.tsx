import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert } from 'react-native';
import LogReaction from '../app/log-reaction';
import { food, reaction, trial } from '../src/db/schema';
import type { FoodWithStatus } from '../src/data/queries';
import { Button } from '../src/ui/Button';
import { Text } from '../src/ui/Text';
import { createTestDatabase } from './sqlite';

// The form with the real lifecycle and a real SQLite database behind it.
let mockDatabase: ReturnType<typeof createTestDatabase>;
jest.mock('../src/db/client', () => ({ get db() { return mockDatabase.db; } }));
jest.mock('../src/services/notify', () => ({
  ensurePermission: async () => false,
  isPermissionGranted: async () => false,
  replaceTrialNotifications: async () => undefined,
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'r1' }));
jest.mock('../src/data/queries', () => ({ useFoodsWithStatus: () => mockFoods }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../src/i18n', () => ({ foodLabel: (item: { name: string }) => item.name }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ foodId: 'egg' }),
  useFocusEffect: () => undefined,
  useNavigation: () => ({ isFocused: () => true }),
  useRouter: () => mockRouter,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);

const egg = { id: 'egg', name: 'foodName.egg', isCustom: false, allergenGroup: 'egg' };
const stopped = new Date('2026-07-17T15:00:00Z');
const cancelled = {
  id: 't1', foodId: 'egg', startedAt: new Date('2026-07-17T12:00:00Z'), windowDays: 3,
  outcome: 'cancelled' as const, endedAt: stopped, reactions: [], observations: [],
};
const mockFoods: FoodWithStatus[] = [{ food: egg, status: 'untried', latest: undefined, trials: [cancelled] }];
const mockRouter = { back: jest.fn() };
let view: ReactTestRenderer;

beforeEach(() => {
  mockDatabase = createTestDatabase();
  mockDatabase.db.insert(food).values(egg).run();
  const { reactions: _reactions, observations: _observations, ...row } = cancelled;
  mockDatabase.db.insert(trial).values(row).run();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => view?.unmount());
  mockDatabase.sqlite.close();
  jest.restoreAllMocks();
});

test('a late reaction is saved, with the 119 card, for a food whose only trial was cancelled (D-62)', async () => {
  act(() => { view = create(<LogReaction />); });
  const texts = () => view.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''));
  const breathing = view.root.findAll((node) => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function')
    .find((node) => node.findAllByType(Text).some((label) => label.props.children === 'reaction.symptom.breathing'));

  act(() => breathing!.props.onPress());
  expect(texts()).toContain('reaction.emergency');
  await act(async () => { await view.root.findByType(Button).props.onPress(); });

  expect(mockDatabase.db.select().from(trial).all())
    .toEqual([expect.objectContaining({ id: 't1', outcome: 'reacted', endedAt: stopped })]);
  expect(mockDatabase.db.select().from(reaction).all())
    .toEqual([expect.objectContaining({ trialId: 't1', symptoms: ['breathing'] })]);
  expect(Alert.alert).toHaveBeenCalledWith('reaction.savedTitle', 'reaction.savedBodyDelayed', undefined);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});
