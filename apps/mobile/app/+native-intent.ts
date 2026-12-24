import { GOOGLE_RETURN } from '@/auth/googleReturn';

/**
 * Google's page comes back to sambhal://google, which signInWithGoogle is waiting for: it isn't a screen.
 * Everything else goes where it says.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  return path.startsWith(GOOGLE_RETURN) ? null : path;
}
