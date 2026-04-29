/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50:  '#f0f4ff',
          100: '#dce6ff',
          200: '#b3ccff',
          300: '#7aabff',
          400: '#3d82f7',
          500: '#1a60e8',
          600: '#1049c5',
          700: '#0d38a0',
          800: '#0b2d82',
          900: '#082066',
        },
        dark: {
          50:  '#1e2030',
          100: '#181a2a',
          200: '#141624',
          300: '#10121e',
          400: '#0c0e18',
          500: '#080912',
        }
      },
      animation: {
        'fade-in':    'fadeIn 0.3s ease-in-out',
        'slide-in':   'slideIn 0.3s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'shimmer':    'shimmer 2s linear infinite',
      },
      keyframes: {
        fadeIn:  { '0%': { opacity: 0 },            '100%': { opacity: 1 } },
        slideIn: { '0%': { transform: 'translateX(-16px)', opacity: 0 }, '100%': { transform: 'translateX(0)', opacity: 1 } },
        shimmer: { '0%': { backgroundPosition: '-1000px 0' }, '100%': { backgroundPosition: '1000px 0' } },
      },
    },
  },
  plugins: [],
}
