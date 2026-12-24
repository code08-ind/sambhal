// Tailwind loads this file through jiti, so it can require the TypeScript preset directly.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset'), require('@sambhal/tokens/tailwind-preset').default],
  // Smaller corners than the website's, to go with the app's smaller type (phoneType)
  theme: { extend: { borderRadius: { sm: '10px', md: '12px', lg: '18px', xl: '24px' } } },
};
