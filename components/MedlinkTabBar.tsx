import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { theme } from '@/constants/theme';

const ACTIVE = theme.colors.blue;
const INACTIVE = theme.colors.muted;
const VISIBLE_ROUTES = new Set(['index', 'feed', 'messages', 'ai', 'profile']);

export function MedlinkTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter(route => VISIBLE_ROUTES.has(route.name));

  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {routes.map(route => {
        const index = state.routes.findIndex(item => item.key === route.key);
        const options = descriptors[route.key].options;
        const focused = state.index === index;
        const label = typeof options.tabBarLabel === 'string'
          ? options.tabBarLabel
          : options.title ?? route.name;
        const color: ColorValue = focused ? ACTIVE : INACTIVE;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name as never);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={s.item}
            accessibilityRole="button"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected: focused }}
          >
            {options.tabBarIcon?.({ focused, color, size: 23 })}
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[s.label, { color, fontWeight: focused ? '700' : '500' }]}
            >
              {label}
            </Text>
            <View style={[s.dot, focused && { backgroundColor: ACTIVE }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  label: {
    maxWidth: '100%',
    fontSize: 11,
    marginTop: 2,
  },
  dot: {
    height: 3,
    width: 24,
    borderRadius: 2,
    marginTop: 3,
    backgroundColor: 'transparent',
  },
});
