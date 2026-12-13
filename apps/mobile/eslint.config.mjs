import { fixupPluginRules } from '@eslint/compat';
import expo from 'eslint-config-expo/flat.js';
import a11y from 'eslint-plugin-react-native-a11y';
import { base } from '../../eslint.config.mjs';

export default [
  ...expo,
  ...base,
  {
    // Resolve the `@/` alias from this app's tsconfig, even when ESLint runs from the repo root
    settings: {
      'import/resolver': {
        typescript: { project: `${import.meta.dirname}/tsconfig.json` },
      },
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    // The plugin was written for ESLint 8; fixupPluginRules adapts it to ESLint 9
    plugins: { 'react-native-a11y': fixupPluginRules(a11y) },
    rules: {
      ...a11y.configs.all.rules,
      // Hints are optional on both platforms; labels and roles are what screen readers need
      'react-native-a11y/has-accessibility-hint': 'off',
      // Expo Router screens are default exports by design
      'import/no-default-export': 'off',
    },
  },
  {
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}', 'jest.setup.ts'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
      },
    },
  },
];
