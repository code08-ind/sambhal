// Same preset as apps/mobile, so a class means the same thing on the phone and the web.
// Tailwind 3 here as well, to match NativeWind 4; move both to Tailwind 4 together.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('@sambhal/tokens/tailwind-preset').default],
};
