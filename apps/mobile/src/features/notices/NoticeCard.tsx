// News from the team on Home, in the colours of the offline banner (a problem) or a plain card. Not in
// the designs. One at a time.
import { useEffect } from 'react';
import { AppState, Linking, View } from 'react-native';
import { config } from '@/lib/config';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, toast, useUi } from '@/ui';
import { Info, TriangleAlert } from '@/ui/icons';
import { checkNotices, current, markRead, useNotices } from './notices';

export function NoticeCard() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const state = useNotices();
  useEffect(() => {
    void checkNotices();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void checkNotices();
    });
    return () => sub.remove();
  }, []);
  const n = current(state)[0];
  if (!n) return null;
  const hi = language === 'hi';
  const title = hi ? n.title_hi : n.title_en;
  const body = hi ? n.body_hi : n.body_en;
  const problem = n.kind === 'problem';
  const Icon = problem ? TriangleAlert : Info;
  const open = () =>
    void Linking.openURL(`${config.siteUrl}${hi ? '/hi' : ''}/${n.page}`).catch(() =>
      toast({ message: t('notice.cantOpen'), problem: true }),
    );
  return (
    <View className={`gap-3 rounded-lg p-4 ${problem ? 'bg-expiring-50' : 'bg-surface'}`}>
      <View className="flex-row items-start gap-3">
        <Icon size={22} color={problem ? palette.expiring700 : palette.brand700} />
        <View className="flex-1 gap-1">
          <Text
            accessibilityRole="header"
            variant="bodyL"
            weight="600"
            tone={problem ? 'expiring-700' : 'ink-900'}
          >
            {title}
          </Text>
          {body ? (
            <Text variant="body" tone={problem ? 'expiring-700' : 'ink-600'}>
              {body}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row flex-wrap gap-3">
        <Button
          label={t('notice.ok')}
          accessibilityHint={title}
          variant="secondary"
          size="M"
          onPress={() => markRead(n.id)}
        />
        {n.page && config.siteUrl ? (
          <Button label={t('notice.more')} variant="ghost" size="M" onPress={open} />
        ) : null}
      </View>
    </View>
  );
}
