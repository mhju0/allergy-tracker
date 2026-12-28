import { Profiler } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Home from '../app/(tabs)';
import { createTestDatabase } from './sqlite';

jest.mock('expo-sqlite', () => ({ addDatabaseChangeListener: () => ({ remove: () => undefined }) }));
jest.mock('../src/db/client', () => ({ get db() { return mockDatabase.db; } }));
jest.mock('../src/data/mutations', () => ({ updateBabySettings: jest.fn() }));
jest.mock('../src/trialLifecycle/sqlite', () => ({ confirmSafe: jest.fn(), cancelTrial: jest.fn() }));
jest.mock('../src/observation/sqlite', () => ({ recordObservation: jest.fn() }));
jest.mock('../src/ui/useFreshNow', () => ({ useFreshNow: () => new Date('2026-12-05T12:00:00Z') }));
jest.mock('../src/i18n', () => ({ foodLabel: (food: { name: string }) => food.name }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({}), useFocusEffect: () => undefined }));

let mockDatabase: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  mockDatabase = createTestDatabase();
  mockDatabase.sqlite.exec(`
    INSERT INTO baby (id, default_window_days, welcomed_at) VALUES ('baby', 3, 1764900000);
    INSERT INTO food (id, name, is_custom, allergen_group) VALUES ('milk', 'foodName.milk', 0, 'milk');
    INSERT INTO trial (id, food_id, started_at, window_days) VALUES ('t-milk', 'milk', ${Date.parse('2026-12-05T08:00:00Z') / 1000}, 3);
  `);
});
afterEach(() => mockDatabase.sqlite.close());

test('Today never says "no records yet" on the way to a running trial', async () => {
  let view!: ReactTestRenderer;
  const frames: string[] = [];
  const onRender = () => frames.push(JSON.stringify(view.toJSON()));

  await act(async () => { view = create(<Profiler id="today" onRender={onRender}><Home /></Profiler>); });

  expect(frames.at(-1)).toContain('foodName.milk');
  expect(frames.filter((frame) => frame.includes('home.emptyTitle'))).toEqual([]);
  act(() => view.unmount());
});
