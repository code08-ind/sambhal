import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { config } from './config';
import { fetchWithin, SYNC_MS } from './limits';
import { secureStorage } from './secureStorage';

/** The app's Supabase client: auth only for now (data goes through sync) */
export const supabase = createClient(
  config.supabaseUrl || 'http://invalid.local',
  config.supabaseKey || 'missing',
  {
    global: { fetch: fetchWithin(SYNC_MS) },
    auth: {
      storage: secureStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase's React Native guidance)
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
