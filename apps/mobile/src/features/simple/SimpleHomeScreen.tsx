// Home in Simple Mode (Designs/Simple Mode Home; Design Doc 6.10): four big buttons and what's
// coming up next. "Help" leads to the Help tab, where "Call Amit" is (FR-FAM-5): the helper's number is
// fetched here already, so that it is on the phone when it is needed offline.
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { AddNameCard } from '@/features/home/AddNameCard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAddSheet } from '@/features/capture/actions';
import { useHelperPhone } from '@/features/family/helperPhone';
import { firstName } from '@/features/family/model';
import { useFamily } from '@/features/family/useFamily';
import { ToReviewCard } from '@/features/forwarding/ForwardCard';
import type { AgendaEntry } from '@/features/home/agenda';
import { attentionTitle } from '@/features/home/entryText';
import { NoticeCard } from '@/features/notices/NoticeCard';
import { OfflineBanner } from '@/features/shell/OfflineBanner';
import { useTheme } from '@/theme/ThemeProvider';
import { StatusChip, Text, useTabBarSpace, useUi, Stagger } from '@/ui';
import { Camera, ChevronRight, CircleHelp, Layers, Phone, Wrench } from '@/ui/icons';
import { BigButton } from './BigButton';

const SHOWN = 3;

export function SimpleHomeScreen({
  name,
  attention,
}: {
  name: string | null;
  attention: AgendaEntry[];
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const space = useTabBarSpace();
  const { family } = useFamily();
  const phone = useHelperPhone(family, family?.me);
  const helper = family?.me.helper?.name;
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <ScrollView
        contentContainerClassName="gap-3 px-4"
        contentContainerStyle={{ paddingBottom: space }}
      >
        <Text accessibilityRole="header" variant="display" className="pb-2 pt-4">
          {name ? t('simple.greeting', { name }) : t('home.hello')}
        </Text>
        <OfflineBanner />
        {name ? null : <AddNameCard />}
        <NoticeCard />
        <ToReviewCard />
        <Stagger>
          <BigButton
            brand
            icon={Camera}
            label={t('simple.addBill')}
            onPress={() => useAddSheet.getState().show()}
          />
          <BigButton
            icon={Layers}
            label={t('simple.things')}
            onPress={() => router.navigate('/items')}
          />
          <BigButton icon={Wrench} label={t('help.broke')} onPress={() => router.push('/broke')} />
          <BigButton
            icon={phone ? Phone : CircleHelp}
            label={t('simple.help')}
            hint={phone && helper ? t('family.callHelper', { name: firstName(helper) }) : undefined}
            onPress={() => router.navigate('/help')}
          />

          <Text accessibilityRole="header" variant="title" className="mt-4">
            {t('simple.comingUp')}
          </Text>
          {attention.length ? (
            attention.slice(0, SHOWN).map((e) => {
              const title = attentionTitle(e, t);
              const late = e.daysLeft < 0;
              const urgent = e.urgency === 'urgent' || late;
              return (
                <Pressable
                  key={e.key}
                  accessibilityRole="button"
                  accessibilityLabel={[title, e.kind === 'return' ? e.item?.name : null]
                    .filter(Boolean)
                    .join(', ')}
                  onPress={() => router.push(e.url as never)}
                  className="flex-row items-center gap-3 rounded-lg bg-surface p-4 active:opacity-90"
                >
                  <View className="flex-1 gap-2">
                    <Text variant="headline">{title}</Text>
                    {e.kind === 'return' && e.item ? (
                      <Text variant="body" tone="ink-600">
                        {e.item.name}
                      </Text>
                    ) : null}
                    {e.daysLeft >= 0 ? (
                      <StatusChip
                        status={urgent ? 'expired' : 'expiring'}
                        label={
                          e.daysLeft
                            ? t('status.daysLeft', { count: e.daysLeft })
                            : t('calendar.today')
                        }
                      />
                    ) : null}
                  </View>
                  <ChevronRight size={24} color={palette.ink600} />
                </Pressable>
              );
            })
          ) : (
            <Text variant="body" tone="ink-600">
              {t('simple.nothingComing')}
            </Text>
          )}
        </Stagger>
      </ScrollView>
    </SafeAreaView>
  );
}
