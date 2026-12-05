import type { ConfigContext, ExpoConfig } from 'expo/config';

// GitHub Pages serves the site from /<repo-name>. Set EXPO_BASE_URL=/pricepact when building for Pages.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: {
    ...config.experiments,
    baseUrl: process.env.EXPO_BASE_URL || undefined,
  },
});
