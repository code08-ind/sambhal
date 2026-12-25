import type { ExpoConfig } from 'expo/config';
import { version } from './package.json';

// Android package and iOS bundle ID, from the domain roznio.com. They cannot change after the first
// store upload.
const APP_ID = 'com.roznio.sambhal';
/** The website (EXPO_PUBLIC_SITE_URL), whose invite links open in the app */
const SITE_HOST = 'sambhal.roznio.com';

// Set once the EAS project exists (`eas init`); kept out of the repo until then.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;

// Firebase's google-services.json, for notifications from the server: a file variable on EAS. Without it
// the app builds, and gets no notifications from the server.
const GOOGLE_SERVICES_FILE = process.env.GOOGLE_SERVICES_JSON;

/**
 * The same words in every plugin that can ask: `false` in any of them takes the microphone away from
 * all of them (expo-image-picker blocks RECORD_AUDIO on Android).
 */
const MICROPHONE = 'Sambhal uses the microphone only while you add something by voice.';

const config: ExpoConfig = {
  name: 'Sambhal',
  slug: 'sambhal',
  scheme: 'sambhal',
  version,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#F3F3F1',
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
  },
  android: {
    package: APP_ID,
    ...(GOOGLE_SERVICES_FILE ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
    // Family invites (/j/CODE). Android opens them in the app once the website has
    // /.well-known/assetlinks.json with the signing key's fingerprint; until then, in the browser.
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: SITE_HOST, pathPrefix: '/j/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    // Bills and the database stay on the phone: no copy in Google Drive or over a cable
    allowBackup: false,
    // Reminders at their minute. Android 14 and later: only once the person allows it (Settings, Reminders)
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM'],
    // Drawing over other apps: asked for by the template, never used
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      // The location is only for "Near you", while the app is open
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    ],
    adaptiveIcon: {
      backgroundColor: '#F3F3F1',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    // Web preview: expo-sqlite needs SharedArrayBuffer, which needs these headers (expo-sqlite docs)
    [
      'expo-router',
      {
        headers: {
          'Cross-Origin-Embedder-Policy': 'credentialless',
          'Cross-Origin-Opener-Policy': 'same-origin',
        },
      },
    ],
    // The phone's own buttons (back, home) on the app's colour, not on the grey strip Android adds
    ['expo-navigation-bar', { enforceContrast: false }],
    'expo-localization',
    // "Near you" on Service centres, only when somebody taps "Use my location"
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Sambhal uses your location, when you ask, to find service centres near you.',
        locationAlwaysPermission: false,
        locationAlwaysAndWhenInUsePermission: false,
      },
    ],
    'expo-font',
    // The mark in white, as Android wants it in the status bar
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#0F6B3A' }],
    [
      'react-native-document-scanner-plugin',
      { cameraPermission: 'Sambhal uses the camera to scan your bills and warranty cards.' },
    ],
    // Scanning a family invite's QR code (FR-FAM-1)
    [
      'expo-camera',
      {
        cameraPermission: 'Sambhal uses the camera to scan your bills and warranty cards.',
        microphonePermission: MICROPHONE,
        recordAudioAndroid: false,
      },
    ],
    // Fault photo for a warranty claim (FR-CLM-2)
    [
      'expo-image-picker',
      {
        cameraPermission: 'Sambhal uses the camera to scan your bills and warranty cards.',
        photosPermission: 'Sambhal lets you pick a photo of a fault for your warranty claim.',
        microphonePermission: MICROPHONE,
      },
    ],
    // Add by voice (FR-CAP-8)
    [
      'expo-speech-recognition',
      {
        microphonePermission: MICROPHONE,
        speechRecognitionPermission: 'Sambhal turns what you say into the details of your bill.',
      },
    ],
    // Readable crash reports: release builds upload their source maps. Needs the secret SENTRY_AUTH_TOKEN.
    ...(process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
      ? [
          [
            '@sentry/react-native/expo',
            { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT },
          ] as [string, object],
        ]
      : []),
    // Share a bill into Sambhal from other apps (FR-CAP-3). The iOS share extension comes with iOS (phase 4).
    [
      'expo-sharing',
      {
        android: { enabled: true, singleShareMimeTypes: ['application/pdf', 'image/*'] },
        ios: { enabled: false },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  runtimeVersion: { policy: 'appVersion' },
  ...(EAS_PROJECT_ID
    ? {
        updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
        extra: { eas: { projectId: EAS_PROJECT_ID } },
      }
    : {}),
};

export default config;
