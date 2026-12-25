// "Are you a person?" before a log-in code is asked for: the website's /captcha page (Cloudflare Turnstile),
// out of sight, because it mostly asks nothing. It shows only when there is a box to tick. Off until the
// build has EXPO_PUBLIC_CAPTCHA=1; the auth server may only be turned on after that build is on the phones.
import { useEffect } from 'react';
import { BackHandler, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { create } from 'zustand';
import { config } from '@/lib/config';
import { useUi } from '@/ui';

const WAIT_MS = 20_000;

interface Asking {
  id: number;
  shown: boolean;
  answer: (token: string | undefined) => void;
}
const useAsking = create<{ now: Asking | null }>(() => ({ now: null }));
let count = 0;

/** Undefined when it is off, or couldn't be had: the server then says so (captcha_failed) */
export function captchaToken(): Promise<string | undefined> {
  if (!config.captcha || !config.siteUrl) return Promise.resolve(undefined);
  useAsking.getState().now?.answer(undefined);
  return new Promise((resolve) => {
    const id = ++count;
    const answer = (token: string | undefined) => {
      clearTimeout(timer);
      if (useAsking.getState().now?.id === id) useAsking.setState({ now: null });
      resolve(token);
    };
    // Once there is a box to tick, people get the time they need
    const timer = setTimeout(() => {
      const { now } = useAsking.getState();
      if (now?.id === id && !now.shown) answer(undefined);
    }, WAIT_MS);
    useAsking.setState({ now: { id, shown: false, answer } });
  });
}

function read(now: Asking, e: WebViewMessageEvent): void {
  let said: { token?: unknown; ask?: unknown };
  try {
    said = JSON.parse(e.nativeEvent.data) as typeof said;
  } catch {
    return;
  }
  if (said.ask) useAsking.setState({ now: { ...now, shown: true } });
  else now.answer(typeof said.token === 'string' ? said.token : undefined);
}

export function CaptchaHost() {
  const now = useAsking((s) => s.now);
  const { language } = useUi();
  const shown = now?.shown === true;
  useEffect(() => {
    if (!shown) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      useAsking.getState().now?.answer(undefined);
      return true;
    });
    return () => back.remove();
  }, [shown]);
  if (!now) return null;
  return (
    <View
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'yes' : 'no-hide-descendants'}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: shown ? 1 : 0 }}
    >
      <WebView
        key={now.id}
        testID="captcha"
        source={{ uri: `${config.siteUrl}/captcha?lang=${language}` }}
        originWhitelist={[config.siteUrl, 'https://challenges.cloudflare.com', 'about:*']}
        onMessage={(e) => read(now, e)}
        onError={() => now.answer(undefined)}
        onHttpError={(e) => {
          // Only the page itself: a picture that is missing doesn't matter
          if (e.nativeEvent.url.startsWith(config.siteUrl)) now.answer(undefined);
        }}
      />
    </View>
  );
}
