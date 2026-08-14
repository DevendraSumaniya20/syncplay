module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // Reanimated 4 keeps its worklet runtime in react-native-worklets, which
  // resolves to a native build Jest cannot load. This resolver points those
  // requires at the JS implementation instead.
  resolver: 'react-native-worklets/jest/resolver',
  // The server has its own runner (node:test) — jest must not try to parse it.
  testPathIgnorePatterns: ['/node_modules/', '/server/'],
  // These packages ship untranspiled ESM, so they have to go through babel.
  transformIgnorePatterns: [
    'node_modules/(?!(?:@react-native|react-native|@react-navigation|react-native-.*|@react-native-async-storage)/)',
  ],
};
