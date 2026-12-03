import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/lib/**/*.{ts,tsx}',
    './src/hooks/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: { '2xl': '1440px' },
    },
    extend: {
      colors: {
        border: '#E4E9F2',
        input: '#DCE3EE',
        ring: '#2563EB',
        background: '#F5F7FB',
        foreground: '#172B4D',
        primary: {
          DEFAULT: '#173B70',
          50: '#EFF4FC',
          100: '#DEE9F8',
          200: '#C2D5F0',
          300: '#93B4E4',
          400: '#5D8DD3',
          500: '#3A6FBF',
          600: '#2A56A2',
          700: '#234784',
          800: '#1D3A6B',
          900: '#173B70',
          950: '#0E2446',
          foreground: '#FFFFFF',
        },
        secondary: {
          DEFAULT: '#2563EB',
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          foreground: '#FFFFFF',
        },
        success: {
          DEFAULT: '#16A36A',
          50: '#E9F9F1',
          100: '#D1F2E1',
          600: '#16A36A',
          700: '#0E7A4E',
          foreground: '#FFFFFF',
        },
        warning: {
          DEFAULT: '#F59E0B',
          50: '#FEF8E7',
          100: '#FDF0C8',
          600: '#D97706',
          foreground: '#FFFFFF',
        },
        danger: {
          DEFAULT: '#DC2626',
          50: '#FDECEC',
          100: '#FBDADA',
          600: '#DC2626',
          700: '#B91C1C',
          foreground: '#FFFFFF',
        },
        destructive: {
          DEFAULT: '#DC2626',
          foreground: '#FFFFFF',
        },
        muted: {
          DEFAULT: '#F1F5F9',
          foreground: '#64748B',
        },
        accent: {
          DEFAULT: '#EFF4FF',
          foreground: '#173B70',
        },
        card: {
          DEFAULT: '#FFFFFF',
          foreground: '#172B4D',
        },
        popover: {
          DEFAULT: '#FFFFFF',
          foreground: '#172B4D',
        },
        navy: '#0E2446',
        clinical: '#0EA5E9',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,43,77,0.04), 0 6px 20px -8px rgba(23,43,77,0.12)',
        'card-hover': '0 2px 4px rgba(23,43,77,0.05), 0 12px 32px -12px rgba(23,43,77,0.18)',
        sidebar: '4px 0 24px -12px rgba(14,36,70,0.35)',
        soft: '0 1px 3px rgba(23,43,77,0.06)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in': {
          from: { opacity: '0', transform: 'translateX(-8px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.25s ease-out',
        'slide-in': 'slide-in 0.2s ease-out',
        'scale-in': 'scale-in 0.18s ease-out',
        shimmer: 'shimmer 1.6s infinite',
        'pulse-soft': 'pulse-soft 2s cubic-bezier(0.4,0,0.6,1) infinite',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
