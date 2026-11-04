import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import FoodDetail from '../app/food/[id]';
import { Text } from '../src/ui/Text';
import type { FoodWithStatus } from '../src/data/queries';

jest.mock('../src/trialLifecycle/sqlite', () => ({ startTrial: jest.fn(), confirmSafe: jest.fn(), cancelTrial: jest.fn() }));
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
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/ui/useFreshNow', () => ({ useFreshNow: () => new Date('2026-07-25T12:00:00Z') }));

// Two reactions on different days, oldest first — the order connectFoods hands over.
const reactedTrial = {
  id: 't1', foodId: 'egg', startedAt: new Date('2026-07-19T12:00:00Z'),
  windowDays: 3, outcome: 'reacted' as const, endedAt: new Date('2026-07-19T15:00:00Z'),
  reactions: [
    { id: 'r1', trialId: 't1', occurredAt: new Date('2026-07-19T15:00:00Z'), severity: 'mild' as const, symptoms: ['rash'], note: null },
    { id: 'r2', trialId: 't1', occurredAt: new Date('2026-07-21T09:00:00Z'), severity: 'severe' as const, symptoms: ['hives'], note: null },
  ],
  observations: [],
};
const mockFoods: FoodWithStatus[] = [{
  food: { id: 'egg', name: 'foodName.egg', isCustom: false, allergenGroup: 'egg' },
  status: 'reacted', latest: reactedTrial, trials: [reactedTrial],
}];
let view: ReactTestRenderer;

afterEach(() => act(() => view?.unmount()));

test('the reacted subline describes the latest reaction, as Home does (D-58)', () => {
  act(() => { view = create(<FoodDetail />); });
  const texts = view.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''));
  // The subline sits right under the food's name; the history list below shows both reactions.
  const subline = texts[texts.indexOf('foodName.egg') + 1];
  expect(subline).toBe('reaction.severityLevel.severe · reaction.symptom.hives');
});
