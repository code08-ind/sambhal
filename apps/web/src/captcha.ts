// "Are you a person?" before a log-in code is sent: Cloudflare Turnstile, which mostly asks nothing. Off
// until NEXT_PUBLIC_TURNSTILE_KEY is set. The auth server checks the answer once it is on there.
import { site } from './site';

interface Turnstile {
  render: (box: HTMLElement, options: Record<string, unknown>) => string | undefined;
  remove: (id: string) => void;
}
const turnstile = () => (window as { turnstile?: Turnstile }).turnstile;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  loading ??= new Promise<void>((done, failed) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.onload = () => done();
    s.onerror = () => {
      loading = null; // offline: the next try fetches it again
      s.remove();
      failed(new Error('turnstile'));
    };
    document.head.append(s);
  });
  return loading;
}

/**
 * A new answer each time: one is good for one code. Undefined when it is off; an error when it couldn't be
 * had. `onAsk`: it has a box to tick, which shows at the bottom of the page.
 */
export async function captchaToken(lang: string, onAsk?: () => void): Promise<string | undefined> {
  if (!site.turnstileKey) return undefined;
  await load();
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60';
  document.body.append(box);
  let id: string | undefined;
  try {
    return await new Promise<string>((done, failed) => {
      const fail = () => failed(new Error('turnstile'));
      id = turnstile()?.render(box, {
        sitekey: site.turnstileKey,
        language: lang,
        appearance: 'interaction-only',
        callback: done,
        'error-callback': fail,
        'timeout-callback': fail,
        'unsupported-callback': fail,
        'before-interactive-callback': () => onAsk?.(),
      });
      if (!id) fail();
    });
  } finally {
    if (id) turnstile()?.remove(id);
    box.remove();
  }
}
