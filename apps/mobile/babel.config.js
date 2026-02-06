module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo', 'nativewind/babel'],
    plugins: [
      [
        'module-resolver',
        {
          alias: {
            '@/features': './src/features',
            '@/shared': './src/shared',
            '@/lib': './lib',
            '@': './',
          },
        },
      ],
      'react-native-reanimated/plugin',
    ],
  };
};
