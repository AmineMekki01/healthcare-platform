module.exports = ({ config }) => {
  const buildProfile = String(process.env.EAS_BUILD_PROFILE || '').toLowerCase();
  const appEnv = String(process.env.APP_ENV || process.env.EXPO_PUBLIC_APP_ENV || process.env.NODE_ENV || buildProfile || '').toLowerCase();
  const isProd = appEnv === 'production' || buildProfile === 'production' || buildProfile === 'prod';

  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL || process.env.API_BASE_URL;

  const enableApiBaseUrlOverrideEnv = process.env.EXPO_PUBLIC_ENABLE_API_BASE_URL_OVERRIDE || process.env.ENABLE_API_BASE_URL_OVERRIDE;
  const enableApiBaseUrlOverride = String(enableApiBaseUrlOverrideEnv || false).toLowerCase() === 'true';

  const allowCleartext = !isProd;
  const hasExpoLocation = (() => {
    try {
      require.resolve('expo-location/package.json');
      return true;
    } catch {
      return false;
    }
  })();

  const plugins = Array.isArray(config.plugins)
    ? config.plugins.filter((plugin) => {
        const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
        return pluginName !== 'expo-location' || hasExpoLocation;
      })
    : undefined;

  return {
    ...config,
    ...(plugins ? { plugins } : {}),
    extra: {
      ...(config.extra || {}),
      ...(apiBaseUrl ? { EXPO_PUBLIC_API_BASE_URL: apiBaseUrl } : {}),
      EXPO_PUBLIC_APP_ENV: appEnv || (isProd ? 'production' : 'development'),
      EXPO_PUBLIC_ENABLE_API_BASE_URL_OVERRIDE: String(enableApiBaseUrlOverride),
    },
    ios: {
      ...(config.ios || {}),
      infoPlist: {
        ...((config.ios && config.ios.infoPlist) || {}),
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: allowCleartext,
        },
      },
    },
    android: {
      ...(config.android || {}),
      usesCleartextTraffic: allowCleartext,
    },
  };
};
