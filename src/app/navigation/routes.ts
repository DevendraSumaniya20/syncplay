/**
 * Every route name in the app, in one place.
 *
 * Navigators take these strings, screens navigate with them, and the param
 * lists in ./types.ts are keyed off them. A typo in a literal
 * `navigation.navigate('Prfoile')` is a runtime nothing-happens; a typo here is
 * a compile error, which is the difference between a bug and a red squiggle.
 */

/** Screens shown while nobody is signed in. */
export const AUTH_ROUTES = {
  signIn: 'SignIn',
  signUp: 'SignUp',
} as const;

/** The five bottom tabs. */
export const TAB_ROUTES = {
  home: 'HomeTab',
  create: 'CreateTab',
  join: 'JoinTab',
  recent: 'RecentTab',
  profile: 'ProfileTab',
} as const;

/** Screens that sit above the tabs — a room takes the whole display. */
export const APP_ROUTES = {
  tabs: 'Tabs',
  room: 'Room',
  friends: 'Friends',
} as const;

/** The two flows the root switches between. */
export const ROOT_ROUTES = {
  auth: 'Auth',
  app: 'App',
} as const;

/**
 * Tab bar copy. Kept beside the route names because a tab's label and its
 * route are read together whenever either one changes.
 */
export const TAB_LABELS = {
  [TAB_ROUTES.home]: 'Home',
  [TAB_ROUTES.create]: 'Create',
  [TAB_ROUTES.join]: 'Join',
  [TAB_ROUTES.recent]: 'Recent',
  [TAB_ROUTES.profile]: 'Profile',
} as const;
