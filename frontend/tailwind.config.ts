import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F8FB',
        navy: { DEFAULT: '#0B1F3A', 700: '#12294A', 600: '#1A3358' },
        brand: { DEFAULT: '#1D4ED8', soft: '#E8EEFC' },
        gold: '#C9A227',
        ink: { DEFAULT: '#0F172A', muted: '#64748B', faint: '#94A3B8' },
        line: '#E6EAF2',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px -12px rgba(15,23,42,0.12)',
        float: '0 18px 50px -20px rgba(11,31,58,0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
