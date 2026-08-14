import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { TabIcon, type TabIconName } from '../../components/ui/TabIcon';
import { HomeScreen } from '../../screens/home/HomeScreen';
import { CreateRoomScreen } from '../../screens/create-room/CreateRoomScreen';
import { JoinRoomScreen } from '../../screens/join-room/JoinRoomScreen';
import { RecentScreen } from '../../screens/recent/RecentScreen';
import { ProfileScreen } from '../../screens/profile/ProfileScreen';
import { color, type } from '../../theme';
import { TAB_LABELS, TAB_ROUTES } from './routes';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const ICONS: Record<keyof TabParamList, TabIconName> = {
  [TAB_ROUTES.home]: 'home',
  [TAB_ROUTES.create]: 'create',
  [TAB_ROUTES.join]: 'join',
  [TAB_ROUTES.recent]: 'recent',
  [TAB_ROUTES.profile]: 'profile',
};

/** Built once per route rather than inside screenOptions, which runs on every render. */
const renderIcon =
  (name: keyof TabParamList) =>
  ({ color: tint }: { color: string }): React.JSX.Element =>
    <TabIcon name={ICONS[name]} color={tint} />;

/**
 * The five places you can be while signed in and not in a room.
 *
 * Create and Join are tabs rather than buttons behind Home because they are the
 * two things people open this app to do; burying either one costs a tap on
 * every single use. Amber marks the active tab — the same "this one is live"
 * meaning it carries everywhere else.
 */
export function BottomTabs(): React.JSX.Element {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: color.you,
        tabBarInactiveTintColor: color.boneFaint,
        tabBarStyle: styles.bar,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarLabel: TAB_LABELS[route.name],
        tabBarIcon: renderIcon(route.name),
      })}>
      <Tab.Screen name={TAB_ROUTES.home} component={HomeScreen} />
      <Tab.Screen name={TAB_ROUTES.create} component={CreateRoomScreen} />
      <Tab.Screen name={TAB_ROUTES.join} component={JoinRoomScreen} />
      <Tab.Screen name={TAB_ROUTES.recent} component={RecentScreen} />
      <Tab.Screen name={TAB_ROUTES.profile} component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: color.ink,
    borderTopColor: color.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: Platform.select({ ios: 88, default: 64 }),
    paddingTop: 8,
  },
  item: { paddingVertical: 4 },
  label: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 4,
  },
});
