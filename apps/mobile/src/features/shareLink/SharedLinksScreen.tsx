// Settings > Shared links (Designs/Shared links): every link to this person's things, with Stop.
import { asCategory, formatDate, localToday } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ItemIcon } from '@/features/items/ItemIcon';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, toast, useUi, Loader } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { listLinks, type Reason, type SharedLink, stopLink } from './server';

export function SharedLinksScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const [links, setLinks] = useState<SharedLink[] | null>(null);
  const [problem, setProblem] = useState<Reason | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);

  const load = async () => {
    const res = await listLinks();
    if (res.ok) setLinks(res.data);
    setProblem(res.ok ? null : res.reason);
  };
  useEffect(() => {
    let here = true;
    void listLinks().then((res) => {
      if (!here) return;
      if (res.ok) setLinks(res.data);
      else setProblem(res.reason);
    });
    return () => {
      here = false;
    };
  }, []);

  async function stop(id: string) {
    setStopping(id);
    const res = await stopLink(id);
    if (res.ok) {
      await load();
      toast({ message: t('shareLink.stopped') });
    } else toast({ message: t(`shareLink.error.${res.reason}`), problem: true });
    setStopping(null);
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1">
            {t('shareLink.listTitle')}
          </Text>
        </View>
        {problem ? (
          <Card className="gap-4">
            <Text variant="body" accessibilityRole="alert">
              {t(`shareLink.error.${problem}`)}
            </Text>
            <Button
              label={t('shareLink.tryAgain')}
              variant="secondary"
              onPress={() => void load()}
            />
          </Card>
        ) : !links ? (
          <View className="h-40 items-center justify-center">
            <Loader label={t('messages.loading')} size={48} />
          </View>
        ) : (
          <>
            <Text variant="body" tone="ink-600" className={links.length ? '' : 'mt-16 text-center'}>
              {t(links.length ? 'shareLink.listIntro' : 'shareLink.listEmpty')}
            </Text>
            {links.map((l) => {
              const date = formatDate(localToday(new Date(l.ends_at)), language);
              return (
                <Card key={l.id} className="gap-3">
                  <View className="flex-row items-start gap-4">
                    <View className="h-11 w-11 items-center justify-center rounded-md bg-surface-2">
                      <ItemIcon
                        name={l.name}
                        category={asCategory(l.category)}
                        size={22}
                        color={palette.ink900}
                      />
                    </View>
                    <View className="flex-1 gap-1">
                      <Text variant="headline">{l.name}</Text>
                      <Text variant="body" tone="ink-600" tabular>
                        {l.works
                          ? `${t('shareLink.worksUntil', { date })} · ${l.opened ? t('shareLink.opened', { count: l.opened }) : t('shareLink.openedNone')}`
                          : t('shareLink.endedOn', { date })}
                      </Text>
                    </View>
                    <View
                      className={`rounded-pill px-3 py-1 ${l.works ? 'bg-covered-50' : 'bg-surface-2'}`}
                    >
                      <Text
                        variant="caption"
                        weight="600"
                        tone={l.works ? 'covered-600' : 'ink-600'}
                      >
                        {t(l.works ? 'shareLink.on' : 'shareLink.endedChip')}
                      </Text>
                    </View>
                  </View>
                  <View className="items-end border-t border-line pt-2">
                    <Button
                      label={t(l.works ? 'shareLink.stop' : 'shareLink.again')}
                      accessibilityHint={t(
                        l.works ? 'shareLink.stopLabel' : 'shareLink.againLabel',
                        {
                          name: l.name,
                        },
                      )}
                      variant={l.works ? 'danger' : 'ghost'}
                      size="S"
                      loading={stopping === l.id}
                      onPress={() =>
                        l.works
                          ? void stop(l.id)
                          : router.push({
                              pathname: '/items/[id]/share',
                              params: { id: l.item_id },
                            })
                      }
                    />
                  </View>
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
