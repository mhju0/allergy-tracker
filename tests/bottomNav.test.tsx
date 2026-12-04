import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Tabs } from 'expo-router';
import { ReduceMotion, withTiming } from 'react-native-reanimated';
import TabsLayout from '../app/(tabs)/_layout';
import { BottomNav } from '../src/ui/BottomNav';

jest.mock('expo-router', () => ({
  Tabs: Object.assign(() => null, { Screen: () => null }),
}));
jest.mock('../src/data/queries', () => ({ useBaby: () => ({ welcomedAt: null }) }));
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  return { ...mock, withTiming: jest.fn(mock.withTiming) };
});
jest.mock('../src/ui/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let mockReduceMotion = false;

const routes = ['index', 'foods', 'calendar'].map((name) => ({ key: `${name}-key`, name }));

function render(index: number, defaultPrevented = false) {
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented })),
    navigate: jest.fn(),
  };
  const props = {
    state: { index, routes },
    navigation,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
  } as unknown as BottomTabBarProps;
  let view!: ReactTestRenderer;
  act(() => { view = create(<BottomNav {...props} />); });
  const tabs = view.root.findAll((node) => node.props.accessibilityRole === 'tab' && typeof node.props.onPress === 'function', { deep: false });
  return { view, tabs, navigation, props };
}

test('marks the focused tab selected and disables it', () => {
  const { tabs } = render(1);
  expect(tabs.map((tab) => tab.props.accessibilityState.selected)).toEqual([false, true, false]);
  expect(tabs[1].props.disabled).toBe(true);
});

test('a tab press emits tabPress and navigates with empty params', () => {
  const { tabs, navigation } = render(0);
  act(() => tabs[1].props.onPress());
  expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'foods-key', canPreventDefault: true });
  // Empty params replace a Home tile's filter or picker on that tab.
  expect(navigation.navigate).toHaveBeenCalledWith('foods', {});
});

test('a prevented tabPress does not navigate', () => {
  const { tabs, navigation } = render(0, true);
  act(() => tabs[2].props.onPress());
  expect(navigation.navigate).not.toHaveBeenCalled();
});

function measureTabBar(view: ReactTestRenderer) {
  const tabList = view.root.findAll((node) => node.props.accessibilityRole === 'tablist')[0];
  act(() => tabList.props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
}

test('a direct link measures the active highlight without animating from Today', () => {
  jest.mocked(withTiming).mockClear();
  const { view } = render(1);
  measureTabBar(view);
  const pill = view.root.findAll((node) => node.props.pointerEvents === 'none' && node.props.style?.[0]?.position === 'absolute')[0];
  expect(pill.props.style[1].transform).toEqual([{ translateX: pill.props.style[0].width }]);
  expect(withTiming).not.toHaveBeenCalled();
  act(() => view.unmount());
});

test('the highlight resumes animating when Reduce Motion is turned off', () => {
  mockReduceMotion = true;
  jest.mocked(withTiming).mockClear();
  const { view, props } = render(1);
  measureTabBar(view);
  expect(withTiming).not.toHaveBeenCalled();

  mockReduceMotion = false;
  act(() => view.update(<BottomNav {...props} state={{ ...props.state, index: 2 }} />));
  expect(withTiming).toHaveBeenCalledWith(expect.any(Number), expect.objectContaining({
    reduceMotion: ReduceMotion.Never,
  }));
  act(() => view.unmount());
});

test('before onboarding, a direct link to Foods or History keeps Today reachable', () => {
  let view!: ReactTestRenderer;
  act(() => { view = create(<TabsLayout />); });
  const { tabBar } = view.root.findByType(Tabs).props;
  expect(tabBar({ state: { index: 0, routes } })).toBeNull();
  expect(tabBar({ state: { index: 1, routes } }).type).toBe(BottomNav);
  expect(tabBar({ state: { index: 2, routes } }).type).toBe(BottomNav);
  act(() => view.unmount());
});
