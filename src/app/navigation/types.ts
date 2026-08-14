import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** Signed out: the only two places you can be. */
export type AuthStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
};

/** Signed in: the five tabs. */
export type TabParamList = {
  HomeTab: undefined;
  CreateTab: undefined;
  JoinTab: undefined;
  MessagesTab: undefined;
  ProfileTab: undefined;
};

/**
 * Signed in, above the tabs. A room is not a tab: it is full-bleed, it holds a
 * live socket, and leaving it is a decision rather than a swipe.
 */
export type AppStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList>;
  Room: { code: string };
  Friends: undefined;
  Recent: undefined;
  /**
   * The other person travels with the route so the header renders before the
   * first fetch returns — a chat that opens with a blank name reads as broken.
   */
  Chat: {
    conversationId: string;
    user: { id: string; name: string; avatarUrl: string | null };
  };
};

/** The root only ever chooses a flow — it holds no screens of its own. */
export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  App: NavigatorScreenParams<AppStackParamList>;
};

export type AuthScreenProps<T extends keyof AuthStackParamList> = NativeStackScreenProps<
  AuthStackParamList,
  T
>;

export type AppScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>;

/**
 * A tab screen can navigate to Room, which lives in the parent stack, so its
 * props compose both navigators — otherwise `navigate('Room')` type-errors even
 * though it works at runtime.
 */
export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  AppScreenProps<'Tabs'>
>;

/** Makes `useNavigation()` typed everywhere without passing generics by hand. */
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
