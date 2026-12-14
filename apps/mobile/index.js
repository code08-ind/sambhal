// App entry. On phones this is just Expo Router. In the web preview, expo-sqlite runs in a web
// worker that must finish loading before the app's synchronous database reads (preferences, the
// device database), so the router starts once one database has opened.
import { Platform } from 'react-native';

if (Platform.OS === 'web') {
  const { openDatabaseAsync } = require('expo-sqlite');
  openDatabaseAsync('sambhal.db').then(() => require('expo-router/entry'));
} else {
  require('expo-router/entry');
}
