// Same preset as apps/mobile, so a class means the same thing on the phone and the web.
// Tailwind 3 here as well, to match NativeWind 4; move both to Tailwind 4 together.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('@sambhal/tokens/tailwind-preset').default],
  theme: {
    extend: {
      // Both scripts in one stack: Hindi pages have Latin words (PDF, WhatsApp) and the other way round
      fontFamily: {
        sans: ['var(--font-inter)', 'var(--font-noto)', 'system-ui', 'sans-serif'],
        // Headlines on the home page: Anek, one family drawn for both scripts (components/Home.tsx)
        display: ['var(--font-anek)', 'var(--font-anek-hindi)', 'var(--font-noto)', 'sans-serif'],
      },
    },
  },
};
