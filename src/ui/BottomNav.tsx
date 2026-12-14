import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing, ReduceMotion } from 'react-native-reanimated';
import { Icon, type IconName } from './Icon';
import { press } from './pressable';
import { colors, layout, radii, shadows, spacing } from './tokens';
import { Text } from './Text';
import { useReduceMotion } from './useReduceMotion';

const ITEMS: { route: string; labelKey: string; icon: IconName }[] = [
  { route: 'index', labelKey: 'nav.today', icon: 'home' },
  { route: 'foods', labelKey: 'nav.foods', icon: 'foods' },
  { route: 'calendar', labelKey: 'nav.history', icon: 'calendar' },
];

export function BottomNav({ state, navigation, insets }: BottomTabBarProps) {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const activeRoute = state.routes[state.index]?.name;
  const activeIndex = Math.max(0, ITEMS.findIndex((item) => item.route === activeRoute));
  const [tabWidth, setTabWidth] = useState(0);

  return (
    <View style={{ backgroundColor: colors.paper, paddingHorizontal: layout.screenInset, paddingTop: spacing.xs, paddingBottom: Math.max(insets.bottom, spacing.sm) }}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setTabWidth((e.nativeEvent.layout.width - 2 - spacing.xs * 2) / ITEMS.length)}
        style={{
          minHeight: layout.navHeight,
          flexDirection: 'row',
          padding: spacing.xs,
          borderWidth: 1,
          borderColor: colors.hairline,
          borderRadius: radii.lg,
          backgroundColor: colors.surface,
          ...shadows.nav,
        }}
      >
        {tabWidth > 0 && (
          <TabHighlight activeIndex={activeIndex} tabWidth={tabWidth} reduceMotion={reduceMotion} />
        )}
        {ITEMS.map((item, index) => {
          const selected = index === activeIndex;
          const label = t(item.labelKey);
          return (
            <Pressable
              key={item.route}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              disabled={selected}
              onPress={() => {
                const route = state.routes.find((r) => r.name === item.route);
                if (!route) return;
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                // Empty params so a tab press clears a filter or picker opened from Home.
                if (!event.defaultPrevented) navigation.navigate(item.route, {});
              }}
              style={press({
                flex: 1,
                minHeight: 58,
                borderRadius: radii.md,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xxs,
              })}
            >
              <Icon name={item.icon} size={21} color={selected ? colors.accent : colors.muted} strokeWidth={2.1} />
              <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 11, lineHeight: 15, fontWeight: '800', color: selected ? colors.accent : colors.inkSecondary }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabHighlight({ activeIndex, tabWidth, reduceMotion }: {
  activeIndex: number;
  tabWidth: number;
  reduceMotion: boolean;
}) {
  const target = activeIndex * tabWidth;
  const offset = useSharedValue(target);

  const previousIndex = useRef(activeIndex);
  useLayoutEffect(() => {
    const selectionChanged = activeIndex !== previousIndex.current;
    previousIndex.current = activeIndex;
    offset.value = reduceMotion || !selectionChanged
      ? target
      : withTiming(target, {
          duration: 260,
          easing: Easing.out(Easing.cubic),
          // The live preference above already controls whether to animate.
          reduceMotion: ReduceMotion.Never,
        });
  }, [activeIndex, target, reduceMotion, offset]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[{
        position: 'absolute',
        top: spacing.xs,
        bottom: spacing.xs,
        left: spacing.xs,
        width: tabWidth,
        borderRadius: radii.md,
        backgroundColor: colors.accentTint,
      }, pillStyle]}
    />
  );
}
