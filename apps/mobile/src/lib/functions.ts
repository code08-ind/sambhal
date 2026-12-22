// Calls to the Edge Functions as the signed-in user.
import { config, functionsUrl } from './config';
import { CALL_MS, fetchWithin } from './limits';
import { supabase } from './supabase';

/** The address and headers for a function, or null when nobody is signed in */
export async function functionRequest(path: string) {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return null;
  return {
    url: `${functionsUrl()}/${path}`,
    headers: { apikey: config.supabaseKey, Authorization: `Bearer ${token}` },
  };
}

/** The response, or null when signed out or offline */
export async function callFunction(
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown,
): Promise<Response | null> {
  const req = await functionRequest(path);
  if (!req) return null;
  try {
    return await fetchWithin(CALL_MS)(req.url, {
      method,
      headers: body ? { ...req.headers, 'Content-Type': 'application/json' } : req.headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    return null;
  }
}
