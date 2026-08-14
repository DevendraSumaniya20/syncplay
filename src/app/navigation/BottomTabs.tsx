import React from 'react';
import { StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon, type TabIconName } from '../../components/ui/TabIcon';
import { HomeScreen } from '../../screens/home/HomeScreen';
import { CreateRoomScreen } from '../../screens/create-room/CreateRoomScreen';
import { JoinRoomScreen } from '../../screens/join-room/JoinRoomScreen';
import { ConversationsScreen } from '../../screens/chat/ConversationsScreen';
import { ProfileScreen } from '../../screens/profile/ProfileScreen';
import { color, type } from '../../theme';
import { TAB_LABELS, TAB_ROUTES } from './routes';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const ICONS: Record<keyof TabParamList, TabIconName> = {
  [TAB_ROUTES.home]: 'home',
  [TAB_ROUTES.create]: 'create',
  [TAB_ROUTES.join]: 'join',
  [TAB_ROUTES.messages]: 'messages',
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
/** The bar itself, above whatever the system puts below it. */
const BAR_HEIGHT = 64;

export function BottomTabs(): React.JSX.Element {
  const insets = useSafeAreaInsets();

  /*
   * The bar grows by the bottom inset rather than standing at a fixed height.
   *
   * That inset is 0 on a phone with gesture navigation, ~48dp on one with the
   * three-button bar, and ~34pt on a Face ID iPhone. A fixed height is correct
   * on exactly one of those and hides the tabs behind the system bar on the
   * others — which is what a three-button phone was showing.
   */
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: color.you,
        tabBarInactiveTintColor: color.boneFaint,
        // The inset pads the bar, not the item. Padding the item shrinks the box
        // the icon and label share, and the label is what gets dropped.
        tabBarStyle: [styles.bar, { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }],
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarLabel: TAB_LABELS[route.name],
        tabBarIcon: renderIcon(route.name),
      })}>
      <Tab.Screen name={TAB_ROUTES.home} component={HomeScreen} />
      <Tab.Screen name={TAB_ROUTES.create} component={CreateRoomScreen} />
      <Tab.Screen name={TAB_ROUTES.join} component={JoinRoomScreen} />
      <Tab.Screen name={TAB_ROUTES.messages} component={ConversationsScreen} />
      <Tab.Screen name={TAB_ROUTES.profile} component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: color.ink,
    borderTopColor: color.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  // A little below the label too, so it does not sit flush against the system
  // bar on a three-button phone.
  item: { paddingTop: 6, paddingBottom: 6 },
  label: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 4,
  },
});
