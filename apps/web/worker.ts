// The one page of the website that isn't a file: /google, where Google sends people back after they chose
// an account (03_API_DESIGN.md section 3). It passes the one-time code on to whoever started: the app, or
// the dashboard in either language. A redirect from here opens the app by itself; a page's script may not.
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const HOME = { app: 'sambhal://google', en: '/app', hi: '/hi/app' };

/** Only ever one of our own three places, whatever the address says */
export function onwards(url: URL): string {
  const from = url.searchParams.get('state')?.split('.')[0];
  const to = from === 'app' || from === 'hi' ? HOME[from] : HOME.en;
  const said = new URLSearchParams();
  for (const key of ['code', 'state', 'error']) {
    const value = url.searchParams.get(key);
    if (value) said.set(key, value);
  }
  return `${to}?${said}`;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    const url = new URL(request.url);
    if (url.pathname !== '/google') return env.ASSETS.fetch(request);
    return new Response(null, {
      status: 302,
      headers: {
        Location: onwards(url),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  },
};
