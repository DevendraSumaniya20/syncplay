import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { setSessionLostHandler } from '../../services/api/client';
import { useAuthStore } from '../../store/auth';
import { color, type } from '../../theme';
import { AppNavigator } from './AppNavigator';
import { AuthNavigator } from './AuthNavigator';
import { ROOT_ROUTES } from './routes';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme: Theme = {
  dark: true,
  colors: {
    primary: color.you,
    background: color.ink,
    card: color.ink,
    text: color.bone,
    border: color.line,
    notification: color.you,
  },
  fonts: {
    regular: { fontFamily: type.body.fontFamily, fontWeight: '400' },
    medium: { fontFamily: type.display.fontFamily, fontWeight: '500' },
    bold: { fontFamily: type.display.fontFamily, fontWeight: '700' },
    heavy: { fontFamily: type.display.fontFamily, fontWeight: '800' },
  },
};

/**
 * Chooses a flow, and nothing else.
 *
 * The two flows are mounted conditionally rather than navigated between, so
 * signing out cannot leave a room screen — and its socket — alive underneath
 * the sign-in form. Losing the session unmounts the whole signed-in tree.
 */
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
        <ActivityIndicator color={color.you} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {user ? (
          <Stack.Screen name={ROOT_ROUTES.app} component={AppNavigator} />
        ) : (
          <Stack.Screen name={ROOT_ROUTES.auth} component={AuthNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.ink },
});
