/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('./brand/tailwind.preset.js')],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
};
