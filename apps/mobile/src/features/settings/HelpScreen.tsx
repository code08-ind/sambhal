// Help (Designs/Simple Mode - Help (no helper)): family help (FR-FAM-5), Something broke,
// read reminders aloud, bigger text, common questions, write to support. The Help tab in Simple
// Mode, where it also leads to everything without its own button (Design Doc 6.10, "More"); opened
// from Settings in Standard Mode.
import { goBack } from '@/lib/nav';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import { agenda, needsAttention } from '@/features/home/agenda';
import { attentionSub, attentionTitle } from '@/features/home/entryText';
import { BigButton } from '@/features/simple/BigButton';
import { useHelperPhone } from '@/features/family/helperPhone';
import { firstName } from '@/features/family/model';
import { useFamily } from '@/features/family/useFamily';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Phone,
  Square,
  UserPlus,
  Volume2,
  Wrench,
} from '@/ui/icons';

/** Reads the coming reminders in the app's language; tap again to stop */
function ReadAloud() {
  const { t, language } = useUi();
  const today = useToday();
  const [reading, setReading] = useState(false);
  useEffect(() => () => void Speech.stop(), []);

  function toggle() {
    if (reading) {
      void Speech.stop();
      setReading(false);
      return;
    }
    const list = needsAttention(agenda(db, today));
    const done = () => setReading(false);
    const text = list.length
      ? `${t('help.readIntro', { count: list.length })} ${list
          .map((e) =>
            // A return window's title doesn't say which thing
            [attentionTitle(e, t), e.kind === 'return' ? attentionSub(e, t) : null]
              .filter(Boolean)
              .join(', ')
              .replaceAll(' · ', ', '),
          )
          .join('. ')}`
      : t('help.nothingToRead');
    setReading(true);
    Speech.speak(text.slice(0, Speech.maxSpeechInputLength), {
      language: language === 'hi' ? 'hi-IN' : 'en-IN',
      rate: 0.9,
      onDone: done,
      onStopped: done,
      onError: () => {
        done();
        toast({ message: t('help.cannotRead'), problem: true });
      },
    });
  }

  return (
    <BigButton
      icon={reading ? Square : Volume2}
      label={reading ? t('help.stop') : t('help.readAloud')}
      chevron={!reading}
      onPress={toggle}
    />
  );
}

function Line({ label, onPress, last }: { label: string; onPress: () => void; last?: boolean }) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-3 py-3 ${last ? '' : 'border-b border-line'}`}
    >
      <Text variant="bodyL" className="flex-1">
        {label}
      </Text>
      <ChevronRight size={20} color={palette.ink600} />
    </Pressable>
  );
}

export function HelpScreen({ tab = false }: { tab?: boolean }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const { textBoost, setTextBoost } = usePrefs();
  const [open, setOpen] = useState<string | null>(null);
  // The family member who looks after this person's settings
  const { family } = useFamily();
  const helper = family?.me.helper ? firstName(family.me.helper.name) : null;
  const phone = useHelperPhone(family, family?.me);
  const cantOpen = () => toast({ message: t('claim.cantOpen'), problem: true });
  const qa = [
    ['qAdd', 'aAdd'],
    ['qWarranty', 'aWarranty'],
  ] as const;

  function bigger() {
    const next = textBoost === 2 ? 0 : ((textBoost + 1) as 1 | 2);
    setTextBoost(next);
    toast({ message: next ? t('help.biggerDone') : t('help.biggerReset') });
  }

  return (
    <SafeAreaView edges={tab ? ['top'] : undefined} className="flex-1">
      <ScrollView contentContainerClassName="gap-3 px-4 pb-32">
        <View className="flex-row items-center gap-4 pb-2 pt-4">
          {tab ? null : (
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          )}
          <Text accessibilityRole="header" variant="display" className="flex-1">
            {t('help.title')}
          </Text>
        </View>
        <BigButton
          brand
          chevron
          icon={phone ? Phone : UserPlus}
          label={
            helper
              ? t(phone ? 'family.callHelper' : 'family.askHelper', { name: helper })
              : t('help.askFamily')
          }
          hint={t(
            phone
              ? 'family.callHelperHint'
              : helper
                ? 'family.askHelperHint'
                : 'help.askFamilyHint',
          )}
          onPress={() => {
            if (phone) void Linking.openURL(`tel:${phone}`).catch(cantOpen);
            else if (helper)
              void Share.share({ message: t('family.askHelperText', { name: helper }) }).catch(
                cantOpen,
              );
            else router.navigate('/family');
          }}
        />
        <BigButton
          chevron
          icon={Wrench}
          label={t('help.broke')}
          onPress={() => router.push('/broke')}
        />
        <ReadAloud />
        <BigButton
          chevron
          glyph={t('help.biggerGlyph')}
          label={textBoost === 2 ? t('help.normalSize') : t('help.bigger')}
          onPress={bigger}
        />
        <Text variant="title" accessibilityRole="header" className="mt-4">
          {t('help.questions')}
        </Text>
        <Card className="py-1">
          {qa.map(([q, a]) => (
            <View key={q} className="border-b border-line">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open === q }}
                onPress={() => setOpen(open === q ? null : q)}
                className="min-h-14 flex-row items-center gap-3 py-3"
              >
                <Text variant="bodyL" className="flex-1">
                  {t(`help.${q}`)}
                </Text>
                {open === q ? (
                  <ChevronUp size={20} color={palette.ink600} />
                ) : (
                  <ChevronDown size={20} color={palette.ink600} />
                )}
              </Pressable>
              {open === q ? (
                <Text variant="body" tone="ink-600" className="pb-3">
                  {t(`help.${a}`)}
                </Text>
              ) : null}
            </View>
          ))}
          <Line last label={t('help.write')} onPress={() => router.push('/settings/feedback')} />
        </Card>
        {tab ? (
          <>
            <Text variant="title" accessibilityRole="header" className="mt-4">
              {t('help.moreTitle')}
            </Text>
            <Card className="py-1">
              <Line label={t('home.renewals')} onPress={() => router.push('/renewals')} />
              <Line label={t('tabs.calendar')} onPress={() => router.navigate('/calendar')} />
              <Line label={t('home.search')} onPress={() => router.push('/search')} />
              <Line last label={t('settings.title')} onPress={() => router.push('/settings')} />
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
