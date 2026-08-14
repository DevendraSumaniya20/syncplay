import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ChatScreen } from '../../screens/chat/ChatScreen';
import { FriendsScreen } from '../../screens/friends/FriendsScreen';
import { RecentScreen } from '../../screens/recent/RecentScreen';
import { RoomScreen } from '../../screens/room/RoomScreen';
import { BottomTabs } from './BottomTabs';
import { APP_ROUTES } from './routes';
import type { AppStackParamList } from './types';

const Stack = createNativeStackNavigator<AppStackParamList>();

/**
 * The signed-in flow: the tabs, with a room able to cover them.
 *
 * A room is not a tab. It holds a live socket and a playing video, and tabbing
 * away from it mid-track would either kill the room or leave it running
 * invisibly — both worse than making leaving an explicit act.
 */
export function AppNavigator(): React.JSX.Element {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name={APP_ROUTES.tabs} component={BottomTabs} />
      <Stack.Screen
        name={APP_ROUTES.room}
        component={RoomScreen}
        options={{ animation: 'slide_from_bottom' }}
      />
      <Stack.Screen name={APP_ROUTES.friends} component={FriendsScreen} />
      <Stack.Screen name={APP_ROUTES.recent} component={RecentScreen} />
      <Stack.Screen name={APP_ROUTES.chat} component={ChatScreen} />
    </Stack.Navigator>
  );
}
