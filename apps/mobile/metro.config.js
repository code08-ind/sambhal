const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

// Expo sets up Metro for the pnpm monorepo on its own (watch folders and node_modules paths).
// Sentry's version of Expo's config also gives each bundle an id, to match crash reports to source maps.
const config = getSentryExpoConfig(__dirname);
// Device migrations (drizzle/*.sql) are bundled with the app
config.resolver.sourceExts.push('sql');

// Web preview: expo-sqlite runs as WebAssembly and needs SharedArrayBuffer, which browsers allow
// only with these two headers (docs.expo.dev, SDK 58 expo-sqlite "Web setup")
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => {
  return (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    middleware(req, res, next);
  };
};

module.exports = withNativeWind(config, {
  input: './global.css',
  // 1rem = 16 px, as on the web (NativeWind's default is 14)
  inlineRem: 16,
});
