/** @type {import('jest').Config} */
module.exports = {
  // The first screen test in a file can take several seconds on CI while modules load
  testTimeout: 20000,
  preset: 'jest-expo',
  setupFiles: ['./jest.setup.ts'],
  // Integration tests need the local Supabase stack: jest.integration.config.js
  testPathIgnorePatterns: ['/node_modules/', '\\.integration\\.test\\.ts$'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Jest picks lucide's ESM build (.mjs, not transformed); use its CommonJS build instead
    '^lucide-react-native$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  // pnpm keeps packages under node_modules/.pnpm, so allow-list by the path inside it too
  transformIgnorePatterns: [
    'node_modules/(?!(\\.pnpm|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css-interop|lucide-react-native|react-native-svg|standard-navigation|@sambhal/.*|@noble/.*|uuid))',
  ],
};
