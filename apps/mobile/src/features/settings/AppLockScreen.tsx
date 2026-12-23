// Settings - App lock (Designs/Settings - App lock): lock on open, when to lock again, hide the
// screen in recent apps. The phone's own unlock is used (fingerprint or face, PIN as fallback); a
// "phone PIN only" choice isn't offered because the phone decides which method it shows.
import { goBack } from '@/lib/nav';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type LockAfter, usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, SwitchRow, Text, toast, useUi } from '@/ui';
import { ArrowLeft, Info, ScanFace } from '@/ui/icons';
import { canLock, hideScreen, nothingToUnlockWith, unlock } from './appLockNative';

export function AppLockScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const { appLock, setAppLock } = usePrefs();
  const afters: LockAfter[] = [0, 1, 5, 15];

  const toggle = async (on: boolean) => {
    if (on) {
      if (!(await canLock())) {
        toast({ message: t('appLock.noLock'), problem: true });
        return;
      }
      if (!(await unlock(t('appLock.prompt')))) return;
    } else if (!(await nothingToUnlockWith()) && !(await unlock(t('appLock.prompt')))) {
      return; // someone holding the open phone can't just switch it off
    }
    setAppLock({ enabled: on });
    await hideScreen(on && appLock.hideInRecents);
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="display">
            {t('appLock.title')}
          </Text>
        </View>
        <Card className="flex-row items-center gap-4">
          <View className="h-11 w-11 items-center justify-center rounded-pill bg-brand-50">
            <ScanFace size={26} color={palette.brand700} strokeWidth={1.75} />
          </View>
          <View className="flex-1">
            <SwitchRow
              label={t('appLock.lock')}
              hint={t('appLock.lockHint')}
              value={appLock.enabled}
              onChange={(v) => void toggle(v)}
            />
          </View>
        </Card>
        {appLock.enabled ? (
          <>
            <Text variant="headline" accessibilityRole="header" className="mt-2">
              {t('appLock.after')}
            </Text>
            <Card className="py-1" accessibilityRole="radiogroup">
              {afters.map((a, i) => {
                const on = appLock.after === a;
                const label = a === 0 ? t('appLock.rightAway') : t('appLock.minutes', { count: a });
                return (
                  <Pressable
                    key={a}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: on }}
                    onPress={() => setAppLock({ after: a })}
                    className={`min-h-14 flex-row items-center gap-3 py-2 ${i < afters.length - 1 ? 'border-b border-line' : ''}`}
                  >
                    <Text variant="body" weight={on ? '600' : undefined} className="flex-1">
                      {label}
                    </Text>
                    {a === 5 ? (
                      <View className="rounded-pill bg-surface-2 px-2.5 py-1">
                        <Text variant="micro" tone="ink-600">
                          {t('appLock.default')}
                        </Text>
                      </View>
                    ) : null}
                    <View
                      className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-covered-dot' : 'border-line-strong'}`}
                    >
                      {on ? <View className="h-3 w-3 rounded-pill bg-covered-dot" /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </Card>
            <Card>
              <SwitchRow
                label={t('appLock.hide')}
                hint={t('appLock.hideHint')}
                value={appLock.hideInRecents}
                onChange={(v) => {
                  setAppLock({ hideInRecents: v });
                  void hideScreen(v);
                }}
              />
            </Card>
          </>
        ) : null}
        <View className="flex-row gap-3 px-1">
          <Info size={18} color={palette.ink600} />
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('appLock.pinNote')}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
