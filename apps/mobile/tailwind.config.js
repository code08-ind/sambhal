// Tailwind loads this file through jiti, so it can require the TypeScript preset directly.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset'), require('@sambhal/tokens/tailwind-preset').default],
};
