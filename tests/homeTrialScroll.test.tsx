import { ScrollView } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Home from '../app/(tabs)';
import type { FoodWithStatus } from '../src/data/queries';

jest.mock('../src/data/queries', () => ({
  useBaby: () => ({ welcomedAt: new Date() }),
  useFoodsWithStatus: () => mockFoods,
}));
jest.mock('../src/data/mutations', () => ({ updateBabySettings: jest.fn() }));
jest.mock('../src/trialLifecycle/sqlite', () => ({ confirmSafe: jest.fn(), cancelTrial: jest.fn() }));
jest.mock('../src/observation/sqlite', () => ({ recordObservation: jest.fn() }));
jest.mock('../src/ui/useFreshNow', () => ({ useFreshNow: () => new Date('2026-12-05T12:00:00Z') }));
jest.mock('../src/i18n', () => ({ foodLabel: (food: { name: string }) => food.name }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => { if (mockFocused) effect(); }, [effect, mockFocused]);
  },
}));

let mockFocused = true;
let mockFoods: FoodWithStatus[] = [];

test('reveals a new active trial when Today regains focus and keeps scroll on later visits', () => {
  let view!: ReactTestRenderer;
  act(() => { view = create(<Home />); });
  const scrollTo = view.root.findByType(ScrollView).instance.scrollTo;
  const trial = {
    id: 'trial-1', foodId: 'egg', startedAt: new Date('2026-12-05T08:00:00Z'),
    windowDays: 3, outcome: null, endedAt: null, reactions: [], observations: [],
  };

  mockFocused = false;
  act(() => view.update(<Home />));
  mockFoods = [{
    food: { id: 'egg', name: 'foodName.egg', isCustom: false, allergenGroup: 'egg' },
    status: 'testing', latest: trial, trials: [trial],
  }];
  act(() => view.update(<Home />));
  expect(scrollTo).not.toHaveBeenCalled();

  mockFocused = true;
  act(() => view.update(<Home />));
  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });

  mockFocused = false;
  act(() => view.update(<Home />));
  mockFocused = true;
  act(() => view.update(<Home />));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  act(() => view.unmount());
});
