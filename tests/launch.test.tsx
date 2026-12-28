import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import * as SplashScreen from 'expo-splash-screen';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import RootLayout from '../app/_layout';
import { seedIfEmpty } from '../src/db/seed';
import { reconcileTrialLifecycle } from '../src/trialLifecycle/sqlite';

jest.mock('expo-router', () => {
  const Stack = () => 'app';
  Stack.Screen = () => null;
  return { Stack };
});
// hideAsync() only calls hide(), as in the library.
jest.mock('expo-splash-screen', () => {
  const hide = jest.fn();
  return { hide, hideAsync: async () => hide() };
});
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: () => null }));
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ useMigrations: jest.fn() }));
jest.mock('../drizzle/migrations', () => ({}));
jest.mock('../src/db/client', () => ({ db: {} }));
jest.mock('../src/db/seed', () => ({ seedIfEmpty: jest.fn() }));
jest.mock('../src/observation/sqlite', () => ({ recordObservation: jest.fn() }));
jest.mock('../src/services/notify', () => ({
  CHECKIN_ACTION: 'checkinClear',
  initNotificationHandler: jest.fn(),
  registerCheckinAction: jest.fn(async () => undefined),
}));
jest.mock('../src/trialLifecycle/sqlite', () => ({ reconcileTrialLifecycle: jest.fn() }));
jest.mock('../src/ui/DialogHost', () => ({ DialogHost: () => null }));

let view: ReactTestRenderer;
const start = () => act(async () => { view = create(<RootLayout />); });
const nextFrame = () => act(() => jest.runOnlyPendingTimers());

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(useMigrations).mockReturnValue({ success: true, error: undefined });
  jest.mocked(seedIfEmpty).mockResolvedValue(undefined);
  // iOS can take seconds to answer the permission read a running trial asks for.
  jest.mocked(reconcileTrialLifecycle).mockReturnValue(new Promise(() => undefined));
});
afterEach(() => {
  act(() => view.unmount());
  jest.useRealTimers();
});

test('the launch picture goes away as soon as the app can draw, without waiting for reminders', async () => {
  await start();

  expect(reconcileTrialLifecycle).toHaveBeenCalled();
  expect(view.toJSON()).not.toBeNull();
  expect(SplashScreen.hide).not.toHaveBeenCalled(); // would show a blank frame
  nextFrame();
  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
});

test('the launch picture stays up while the database is getting ready', async () => {
  jest.mocked(seedIfEmpty).mockReturnValue(new Promise(() => undefined));

  await start();
  nextFrame();

  expect(view.toJSON()).toBeNull();
  expect(SplashScreen.hide).not.toHaveBeenCalled();
});

test('the launch picture goes away when the database cannot be opened', async () => {
  jest.mocked(useMigrations).mockReturnValue({ success: false, error: new Error('no database') });

  await start();
  nextFrame();

  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
});
