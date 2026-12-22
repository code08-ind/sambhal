// EAS runs this first in every build (eas-build-pre-install). Without its two settings an app builds
// well, and then can't sign anybody in. They are EAS environment variables: preview and production.
const wanted = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_KEY'];
const missing = wanted.filter(
  (k) => !process.env[k] || /127\.0\.0\.1|localhost|example\.com/.test(process.env[k]),
);
// A development build gets its settings from the computer it is connected to
if (missing.length && process.env.EAS_BUILD_PROFILE !== 'development') {
  console.error(`Set these in EAS before building: ${missing.join(', ')}`);
  process.exit(1);
}
