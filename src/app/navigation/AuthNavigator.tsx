import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SignInScreen } from '../../screens/auth/SignInScreen';
import { SignUpScreen } from '../../screens/auth/SignUpScreen';
import { AUTH_ROUTES } from './routes';
import type { AuthStackParamList } from './types';

const Stack = createNativeStackNavigator<AuthStackParamList>();

/**
 * The signed-out flow. Sign-up is pushed on top of sign-in rather than being a
 * sibling, so backing out of it returns to the screen most people want.
 */
export function AuthNavigator(): React.JSX.Element {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name={AUTH_ROUTES.signIn} component={SignInScreen} />
      <Stack.Screen name={AUTH_ROUTES.signUp} component={SignUpScreen} />
    </Stack.Navigator>
  );
}
