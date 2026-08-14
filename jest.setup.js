/* eslint-env jest */

// Native modules that have no JS implementation in the test environment.
// The player and storage are exercised on device, not here.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(key => Promise.resolve(store.get(key) ?? null)),
      setItem: jest.fn((key, value) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      removeItem: jest.fn(key => {
        store.delete(key);
        return Promise.resolve();
      }),
      clear: jest.fn(() => {
        store.clear();
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('react-native-webview', () => {
  const React = require('react');
  return { WebView: props => React.createElement('WebView', props) };
});

jest.mock('react-native-youtube-iframe', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: React.forwardRef((props, ref) => React.createElement('YoutubePlayer', { ...props, ref })),
  };
});

// The library ships its own mock, which answers GRANTED for everything and
// keeps the PERMISSIONS constants real — so a wrong constant still fails here.
jest.mock('react-native-permissions', () => require('react-native-permissions/mock'));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(() => Promise.resolve({ didCancel: true })),
  launchImageLibrary: jest.fn(() => Promise.resolve({ didCancel: true })),
}));

jest.mock('react-native-svg', () => {
  const React = require('react');
  const mock = name => props => React.createElement(name, props);
  return {
    __esModule: true,
    default: mock('Svg'),
    Svg: mock('Svg'),
    Circle: mock('Circle'),
    Path: mock('Path'),
    G: mock('G'),
  };
});
