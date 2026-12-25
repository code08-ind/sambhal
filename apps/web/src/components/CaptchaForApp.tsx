'use client';
// Opened by the app, out of sight, before it asks for a log-in code (apps/mobile/src/auth/captcha.tsx).
// Tells the app the answer, or that there is a box to tick and it must show the page.
import { useEffect } from 'react';
import { captchaToken } from '@/captcha';

const tell = (message: { token?: string; ask?: true; failed?: true }) =>
  (
    window as { ReactNativeWebView?: { postMessage: (s: string) => void } }
  ).ReactNativeWebView?.postMessage(JSON.stringify(message));

export function CaptchaForApp() {
  useEffect(() => {
    const lang = new URLSearchParams(window.location.search).get('lang') === 'hi' ? 'hi' : 'en';
    captchaToken(lang, () => tell({ ask: true })).then(
      (token) => tell(token ? { token } : { failed: true }),
      () => tell({ failed: true }),
    );
  }, []);
  return <main id="main" className="min-h-screen bg-canvas" />;
}
