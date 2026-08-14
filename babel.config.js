module.exports = {
  presets: ['module:@react-native/babel-preset'],
  /*
   * Reanimated 4 moved its worklet transform into react-native-worklets, so the
   * plugin is imported from there rather than from reanimated itself. It
   * rewrites worklet functions and has to run after everything else, which is
   * why it stays last in this list.
   */
  plugins: ['react-native-worklets/plugin'],
};
