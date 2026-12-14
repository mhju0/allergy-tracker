import { Tabs } from 'expo-router';
import { useBaby } from '../../src/data/queries';
import { BottomNav } from '../../src/ui/BottomNav';
import { colors } from '../../src/ui/tokens';
import { useReduceMotion } from '../../src/ui/useReduceMotion';

// The tab bar stays put and only the content cross-fades (D-56). The welcome
// card has no tab bar, as before.
export default function TabsLayout() {
  const baby = useBaby();
  const reduceMotion = useReduceMotion();
  return (
    <Tabs
      tabBar={(props) => {
        const route = props.state.routes[props.state.index]?.name;
        if (route === 'index' && !baby?.welcomedAt) return null;
        return <BottomNav {...props} />;
      }}
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? 'none' : 'fade',
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="foods" />
      <Tabs.Screen name="calendar" />
    </Tabs>
  );
}
