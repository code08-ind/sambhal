import type * as React from 'react';
import type * as ReactNative from 'react-native';

// The SQLite key-value store is native; tests use an in-memory stand-in.
jest.mock('expo-sqlite/kv-store', () => {
  const data = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (k: string) => data.get(k) ?? null,
      setItemSync: (k: string, v: string) => void data.set(k, v),
      removeItemSync: (k: string) => data.delete(k),
    },
  };
});

// Safe-area insets come from native code; the library ships a Jest stand-in
jest.mock(
  'react-native-safe-area-context',
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  () => require('react-native-safe-area-context/jest/mock').default,
);

// Reanimated runs animations on a native thread; tests use a small stand-in
jest.mock(
  'react-native-reanimated',
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  () => require('./src/test/reanimatedStub'),
);

// Swiping is native: tests see the card with its (hidden) actions beside it, drawn once they have fired
// 'swipeableOpenStartDrag' and 'swipeableWillClose' on it
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: (p: {
    children: React.ReactNode;
    onSwipeableOpenStartDrag: () => void;
    onSwipeableWillClose: () => void;
    renderRightActions: (a: unknown, b: unknown, m: { close: () => void }) => React.ReactNode;
  }) => {
    /* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories can't use import */
    const { createElement } = require('react') as typeof React;
    const { View } = require('react-native') as typeof ReactNative;
    /* eslint-enable @typescript-eslint/no-require-imports */
    const { onSwipeableOpenStartDrag, onSwipeableWillClose } = p;
    return createElement(
      View,
      { onSwipeableOpenStartDrag, onSwipeableWillClose } as object,
      p.children,
      p.renderRightActions({ get: () => 1 }, null, { close: () => undefined }),
    );
  },
}));

// Crash reports are native; tests look at what is handed over (lib/monitoring.ts)
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  close: jest.fn(async () => undefined),
  captureException: jest.fn(),
}));

// Native-only capture libraries: tests replace the calls they need (features/capture/native.ts)
jest.mock('react-native-document-scanner-plugin', () => ({
  __esModule: true,
  default: { scanDocument: jest.fn() },
  ResponseType: { Base64: 'base64', ImageFilePath: 'imageFilePath' },
  ScanDocumentResponseStatus: { Success: 'success', Cancel: 'cancel' },
}));
jest.mock('@infinitered/react-native-mlkit-text-recognition', () => ({ recognizeText: jest.fn() }));

// eslint-disable-next-line import/first -- the mock must be registered before i18n loads the store
import '@/lib/i18n';

// Phone lock and screenshot blocking are native; tests don't need them
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(async () => ({ success: true })),
  getEnrolledLevelAsync: jest.fn(async () => 2),
  SecurityLevel: { NONE: 0 },
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => undefined),
  allowScreenCaptureAsync: jest.fn(async () => undefined),
}));

// The vibration motor is native
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

// The connection and the speaking voice are native; tests are online unless they say otherwise
jest.mock('expo-network', () => ({
  useNetworkState: jest.fn(() => ({ isConnected: true, isInternetReachable: true })),
}));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  maxSpeechInputLength: 4000,
}));
// The camera is native (scanning a family invite)
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
}));
// The speech recogniser is native (Add by voice)
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: jest.fn(() => true),
    getPermissionsAsync: jest.fn(async () => ({ granted: false })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    supportsOnDeviceRecognition: jest.fn(() => false),
    getSupportedLocales: jest.fn(async () => ({ locales: [], installedLocales: [] })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

// Where the phone is: native, and unknown unless a test says so
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => {
    throw new Error('unknown');
  }),
}));

// Native code: "Are you a person?" (src/auth/captcha.tsx)
jest.mock('react-native-webview', () => ({
  WebView: jest.requireActual<{ View: unknown }>('react-native').View,
}));
