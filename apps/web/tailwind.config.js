/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('./brand/tailwind.preset.js')],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Redesign 17 Dec 2026 (owner brief): Manrope for headings, Inter for text; deep navy, teal, white and soft grey.
      fontFamily: {
        display: ['var(--font-manrope)', 'Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['var(--font-inter)', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: { mist: '#F5F7FA', line: '#E4E9EE' },
      boxShadow: {
        card: '0 1px 2px rgba(11,32,51,.04), 0 1px 3px rgba(11,32,51,.06)',
        lift: '0 4px 12px rgba(11,32,51,.08), 0 2px 4px rgba(11,32,51,.04)',
        hero: '0 20px 40px -12px rgba(6,20,33,.45)',
      },
      maxWidth: { page: '80rem' },
    },
  },
};
