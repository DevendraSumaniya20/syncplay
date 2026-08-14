import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SignInScreen } from '../../screens/auth/SignInScreen';
import { SignUpScreen } from '../../screens/auth/SignUpScreen';
import { HomeScreen } from '../../screens/home/HomeScreen';
import { CreateRoomScreen } from '../../screens/create-room/CreateRoomScreen';
import { JoinRoomScreen } from '../../screens/join-room/JoinRoomScreen';
import { RoomScreen } from '../../screens/room/RoomScreen';
import { setSessionLostHandler } from '../../services/api/client';
import { useAuthStore } from '../../store/auth';
import { color, font } from '../../theme';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme: Theme = {
  dark: true,
  colors: {
    primary: color.amber,
    background: color.ink,
    card: color.ink,
    text: color.bone,
    border: color.line,
    notification: color.amber,
  },
  fonts: {
    regular: { fontFamily: font.sans, fontWeight: '400' },
    medium: { fontFamily: font.sansMedium, fontWeight: '500' },
    bold: { fontFamily: font.sansMedium, fontWeight: '700' },
    heavy: { fontFamily: font.sansMedium, fontWeight: '800' },
  },
};

export function RootNavigator(): React.JSX.Element {
  const user = useAuthStore(state => state.user);
  const isRestoring = useAuthStore(state => state.isRestoring);
  const restore = useAuthStore(state => state.restore);
  const clearSession = useAuthStore(state => state.clearSession);

  useEffect(() => {
    setSessionLostHandler(clearSession);
    void restore();
  }, [clearSession, restore]);

  if (isRestoring) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={color.amber} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
        {user ? (
          <Stack.Group>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="CreateRoom" component={CreateRoomScreen} />
            <Stack.Screen name="JoinRoom" component={JoinRoomScreen} />
            <Stack.Screen name="Room" component={RoomScreen} />
          </Stack.Group>
        ) : (
          <Stack.Group>
            <Stack.Screen name="SignIn" component={SignInScreen} />
            <Stack.Screen name="SignUp" component={SignUpScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.ink },
});
