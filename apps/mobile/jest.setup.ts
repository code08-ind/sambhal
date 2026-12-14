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

// eslint-disable-next-line import/first -- the mock must be registered before i18n loads the store
import '@/lib/i18n';
