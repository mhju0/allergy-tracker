import { Text as NativeText } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '../src/ui/Text';

const NBSP = '\u00a0';
let view: ReactTestRenderer;
afterEach(() => act(() => view?.unmount()));

test('text built from several strings gets the same Korean line rules as one string', () => {
  const first = '기록은 이 기기에만 저장돼요.';
  const second = '진단을 대신하지 않아요.';
  act(() => { view = create(<Text>{first}{'\n'}{second}</Text>); });
  expect(view.root.findByType(NativeText).props.children)
    .toBe(`기록은 이 기기에만${NBSP}저장돼요.\n진단을 대신하지${NBSP}않아요.`);
});
