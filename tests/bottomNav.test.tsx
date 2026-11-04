import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { BottomNav } from '../src/ui/BottomNav';

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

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
  return { view, tabs, navigation };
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
