module.exports = {
  presets: [require('nativewind/preset')],
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
    './lib/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        hc: {
          primary: '#312E81',
          primarySoft: '#4F46E5',
          bg: '#FFFFFF',
          surface: '#F3F4F6',
          text: '#1F2937',
          muted: '#6B7280',
          border: '#E5E7EB',
          success: '#10B981',
          successBg: '#ECFDF5',
          error: '#EF4444',
          errorBg: '#FEF2F2',
          warning: '#F59E0B',
          warningBg: '#FFFBEB',
          info: '#3B82F6',
          infoBg: '#EFF6FF',
        },
      },
    },
  },
  plugins: [],
};
