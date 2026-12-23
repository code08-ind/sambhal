import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { changeMessages, loadMessages, type MessageStatus, useMessages } from './model';

/** Title and back button; the choices once they are read, or a way to try again */
export function MessagePage({
  title,
  children,
}: {
  title: string;
  children: (
    s: MessageStatus,
    save: (c: Parameters<typeof changeMessages>[0]) => void,
  ) => ReactNode;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const status = useMessages((s) => s.status);
  const [failed, setFailed] = useState(false);
  const load = () =>
    loadMessages()
      .catch(() => false)
      .then((ok) => setFailed(!ok));
  useEffect(() => {
    void load();
  }, []);
  const save = (c: Parameters<typeof changeMessages>[0]) =>
    void changeMessages(c).then(
      (ok) => ok || toast({ message: t('messages.offline'), problem: true }),
    );

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {title}
          </Text>
        </View>
        {status ? (
          children(status, save)
        ) : failed ? (
          <Card className="gap-4">
            <Text variant="body" accessibilityRole="alert">
              {t('messages.offline')}
            </Text>
            <Button
              label={t('messages.tryAgain')}
              variant="secondary"
              onPress={() => void load()}
            />
          </Card>
        ) : (
          <View className="h-40 items-center justify-center">
            <ActivityIndicator color={palette.ink900} accessibilityLabel={t('messages.loading')} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
