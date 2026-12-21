// Tests that talk to the local Supabase stack (`pnpm db:start` and `pnpm functions:serve` at the
// repo root). Run with `pnpm test:integration`. Plain Node (no Expo preset), so the real fetch is used;
// only code without React Native imports can be tested here.
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/*.integration.test.ts'],
  transform: { '\\.[jt]sx?$': 'babel-jest' },
  // @noble (extra-private things) ships ES modules only
  transformIgnorePatterns: ['node_modules/(?!(\\.pnpm|@noble/.*))'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 30000,
};
