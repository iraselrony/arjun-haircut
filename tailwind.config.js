/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: {
          950: '#0f0f0e',
          900: '#161514',
          850: '#1b1a18',
          800: '#21201d',
          700: '#2c2a26',
          600: '#3a3732',
        },
        cream: {
          50: '#faf7f1',
          100: '#f4efe4',
          200: '#e9e1d1',
          300: '#d6cbb6',
          400: '#a89f8c',
          500: '#8a8271',
        },
        brass: {
          400: '#d3b177',
          500: '#c19a5b',
          600: '#a37f43',
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 12px 40px -18px rgba(0,0,0,0.75)',
      },
    },
  },
  plugins: [],
};
