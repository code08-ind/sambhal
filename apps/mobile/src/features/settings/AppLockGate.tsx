// Covers the app when it's locked (App locked): after the chosen minutes away, and right at start.
// While switching apps the screen is covered too when "Hide screen in recent apps" is on.
import { useEffect, useRef, useState } from 'react';
import { useGreeting } from '@/features/welcome/Greeting';
import { AppState, View } from 'react-native';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';
import { Lock } from '@/ui/icons';
import { hideScreen, nothingToUnlockWith, unlock } from './appLockNative';

export function AppLockGate() {
  const { t } = useUi();
  const { palette, vars } = useTheme();
  const lock = usePrefs((s) => s.appLock);
  // Until the saved session has been read, assume there is one: the app must not show for a moment
  const active = useSession((s) => s.session !== null || !s.ready) && lock.enabled;
  const [locked, setLocked] = useState(lock.enabled);
  const asked = useRef(false);
  const prompting = useRef(false);
  const [covered, setCovered] = useState(false);
  const leftAt = useRef<number | null>(null);
  const tryUnlock = async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      // Without a screen lock on the phone any more there is nothing to unlock with: never shut them out
      if ((await nothingToUnlockWith()) || (await unlock(t('appLock.prompt')))) setLocked(false);
    } finally {
      // The phone's own prompt sends the app away and back; that isn't leaving it
      leftAt.current = null;
      prompting.current = false;
    }
  };

  useEffect(() => {
    void hideScreen(active && lock.hideInRecents);
  }, [active, lock.hideInRecents]);

  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') {
        if (prompting.current) return;
        // 'inactive' (iOS: a call, the app switcher) only covers; leaving is 'background'
        if (s === 'background') leftAt.current ??= Date.now();
        if (lock.hideInRecents) setCovered(true);
      } else if (s === 'active') {
        setCovered(false);
        if (prompting.current) return;
        const away = leftAt.current ? Date.now() - leftAt.current : 0;
        leftAt.current = null;
        if (away >= lock.after * 60_000 && (lock.after > 0 || away > 0)) {
          setLocked(true);
          // At start the logo is shown first, and the question comes after it (below)
          if (!useGreeting.getState().starting) void tryUnlock();
        }
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tryUnlock only reads t, which is stable
  }, [active, lock.after, lock.hideInRecents]);

  // Ask once at start when the app opens locked, after the logo (the prompt answers later, not during
  // the effect)
  const starting = useGreeting((s) => s.starting);
  const signedIn = useSession((s) => s.session !== null);
  useEffect(() => {
    if (!signedIn || starting || asked.current) return;
    asked.current = true;
    if (!lock.enabled) return;
    const id = setTimeout(() => void tryUnlock(), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on start
  }, [signedIn, starting]);

  if (!active || (!locked && !covered)) return null;
  return (
    <View
      style={[vars, { position: 'absolute', inset: 0 }]}
      className="items-center justify-center gap-4 bg-canvas px-8"
      accessibilityViewIsModal
    >
      <View className="h-20 w-20 items-center justify-center rounded-pill bg-brand-50">
        <Lock size={36} color={palette.brand700} strokeWidth={1.75} />
      </View>
      <Text accessibilityRole="header" variant="title" className="text-center">
        {t('appLock.locked')}
      </Text>
      <Text variant="body" tone="ink-600" className="text-center">
        {t('appLock.lockedHint')}
      </Text>
      {locked ? (
        <Button label={t('appLock.unlock')} block onPress={() => void tryUnlock()} />
      ) : null}
    </View>
  );
}
