// Base ESLint config for every package. apps/mobile adds the Expo and accessibility rules on top.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export const ignores = {
  ignores: [
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    '**/.expo/**',
    '**/.next/**',
    'apps/web/out/**',
    'out/**',
    '**/.wrangler/**',
    '**/.maestro/**', // runs in Maestro, with its own globals
    '**/.turbo/**',
    '**/android/**',
    '**/ios/**',
    'Design Code/**',
    'Designs/**',
    'prototype/**',
    'docs/**',
  ],
};

export const base = [
  ignores,
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },
  {
    // CommonJS config files (babel, metro, jest, tailwind)
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
];

export default base;
