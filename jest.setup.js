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

// Reanimated 4 needs no manual mock — the worklets resolver in jest.config.js
// already points its native requires at the JS implementation, and mocking on
// top of that loads a web shim that throws.

// Gesture handler ships its own setup, which registers the native module the
// root view looks for.
require('react-native-gesture-handler/jestSetup');

// Gifted Chat pulls in the worklet runtime, which resolves to a web shim under
// Jest and throws on import. Nothing here tests the library's internals — the
// screen's own logic is the translation around it — so it stands in as a view.
jest.mock('react-native-gifted-chat', () => {
  const React = require('react');
  const stub = name => props => React.createElement(name, props, props?.children);
  return {
    __esModule: true,
    GiftedChat: Object.assign(stub('GiftedChat'), {
      append: (current = [], incoming = []) => [...incoming, ...current],
    }),
    Bubble: stub('Bubble'),
    InputToolbar: stub('InputToolbar'),
    Send: stub('Send'),
    Composer: stub('Composer'),
  };
});

jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);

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
