// A screenshot with feedback: straight to the storage with a signed address (feedback-screenshot)
import type { SupabaseClient } from '@supabase/supabase-js';

const KINDS = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPT = KINDS.join(',');
const MAX_BYTES = 5 * 1024 * 1024;

export const pictureProblem = (f: Pick<File, 'type' | 'size'>): 'kind' | 'size' | null =>
  !KINDS.includes(f.type) || !f.size ? 'kind' : f.size > MAX_BYTES ? 'size' : null;

/** True when it is in the storage */
export async function sendPicture(db: SupabaseClient, id: string, file: File): Promise<boolean> {
  try {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const { data, error } = await db.functions.invoke('feedback-screenshot', {
      body: {
        feedback_id: id,
        mime_type: file.type,
        bytes: file.size,
        sha256: [...hash].map((b) => b.toString(16).padStart(2, '0')).join(''),
      },
    });
    if (error) return false;
    const place = data as { upload_url: string; headers: Record<string, string> };
    return (await fetch(place.upload_url, { method: 'PUT', headers: place.headers, body: file }))
      .ok;
  } catch {
    return false; // offline
  }
}
