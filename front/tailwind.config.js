/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#08090d',
        card: '#11141d',
        'card-hover': '#181c2a',
        accent: '#e50914',
        'accent-hover': '#f40612',
        muted: '#9ca3af',
        border: '#202637',
      },
      boxShadow: {
        'glow': '0 0 25px -5px rgba(229, 9, 20, 0.45)',
        'card-glow': '0 12px 35px -10px rgba(229, 9, 20, 0.3)',
      }
    },
  },
  plugins: [],
}
