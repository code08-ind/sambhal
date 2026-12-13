const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

// Expo sets up Metro for the pnpm monorepo on its own (watch folders and node_modules paths).
const config = getDefaultConfig(__dirname);
// Device migrations (drizzle/*.sql) are bundled with the app
config.resolver.sourceExts.push('sql');

module.exports = withNativeWind(config, {
  input: './global.css',
  // 1rem = 16 px, as on the web (NativeWind's default is 14)
  inlineRem: 16,
});
