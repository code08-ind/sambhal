/** What the function google-sign-in says on GET */
export interface GoogleStart {
  client_id: string | null;
  redirect_uri: string | null;
}

/** Who gets the answer: the website's address /google passes it on by this first word of the state */
export type GoogleFrom = 'app' | 'en' | 'hi';

/** Google's page, for a trip that comes back to our own address with a one-time code */
export function googleUrl(
  start: { client_id: string; redirect_uri: string },
  trip: { state: string; nonceHash: string; challenge: string },
): string {
  const q = {
    client_id: start.client_id,
    redirect_uri: start.redirect_uri,
    response_type: 'code',
    scope: 'openid email profile',
    state: trip.state,
    // The auth server compares the token's nonce with the hash of the one it is given
    nonce: trip.nonceHash,
    code_challenge: trip.challenge,
    code_challenge_method: 'S256',
    // People share phones: let them choose the account each time
    prompt: 'select_account',
  };
  return `https://accounts.google.com/o/oauth2/v2/auth?${Object.entries(q)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')}`;
}

/** Base64 as it goes in an address */
export const base64Url = (base64: string) =>
  base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
