import { useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useVisitKey } from '../src/ui/useVisitKey';

type TabState = { index: number; routes: { key: string }[] };
let mockTabState: TabState;

jest.mock('expo-router', () => ({ useRoute: () => ({ key: 'foods-key' }) }));
jest.mock('expo-router/react-navigation', () => ({
  useNavigationState: (selector: (state: TabState) => unknown) => selector(mockTabState),
}));

const routes = [{ key: 'index-key' }, { key: 'foods-key' }, { key: 'calendar-key' }];
let seen: number[] = [];
// Records only committed renders, the ones that reach the screen.
function Probe() {
  const key = useVisitKey();
  useLayoutEffect(() => { seen.push(key); });
  return null;
}

let view: ReactTestRenderer;
function showTab(index: number) {
  mockTabState = { index, routes };
  act(() => view.update(<Probe />));
}

beforeEach(() => {
  seen = [];
  mockTabState = { index: 1, routes };
  act(() => { view = create(<Probe />); });
});

test('switching away and back to the tab gives a new key', () => {
  showTab(0);
  showTab(1);
  expect(seen.at(-1)).toBe(1);
  showTab(2);
  showTab(1);
  expect(seen.at(-1)).toBe(2);
});

test('re-rendering while the tab stays active keeps the key', () => {
  // A food page pushed over the tabs, then popped, leaves the tab index alone.
  showTab(1);
  showTab(1);
  expect(seen.at(-1)).toBe(0);
});

test('the key changes in the same render the tab becomes active', () => {
  showTab(0);
  const before = seen.length;
  showTab(1);
  // The first frame drawn after the switch already has the new key.
  expect(seen.slice(before)).toEqual([1]);
});
