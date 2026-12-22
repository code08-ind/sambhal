// After a brand refuses a claim (Designs/Claim - Refused): what can be done, in order
import { brandContext, formatDate } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { openUrl } from '@/features/claims/native';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft, ExternalLink, FileText, type LucideIcon, Phone, ShieldAlert } from '@/ui/icons';
import { caseOf } from './letter';

/** National Consumer Helpline, and the consumer commissions' filing site (checked 20 December 2026) */
const HELPLINE = 'tel:1915';
const COMMISSION = 'https://e-jagriti.gov.in';

export function RefusedScreen({ claimId }: { claimId: string }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const c = useMemo(() => caseOf(db, claimId), [claimId, version]);
  const open = async (url: string) => {
    if (!(await openUrl(url))) toast({ message: t('claim.cantOpen'), problem: true });
  };
  const draft = () => router.push({ pathname: '/claims/[id]/complaint', params: { id: claimId } });

  const header = (
    <View className="flex-row items-center gap-4 pt-4">
      <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      <View className="flex-1">
        <Text accessibilityRole="header" variant="title">
          {t('complaint.refusedTitle')}
        </Text>
        {c ? (
          <Text variant="body" tone="ink-600" numberOfLines={2}>
            {c.name}
          </Text>
        ) : null}
      </View>
    </View>
  );
  if (!c) {
    return (
      <SafeAreaView className="flex-1 px-5">
        {header}
        <Text variant="bodyL" className="mt-8">
          {t('complaint.notRefused')}
        </Text>
      </SafeAreaView>
    );
  }
  const steps: { icon: LucideIcon; title: string; body: string; go: () => void }[] = [
    {
      icon: FileText,
      title: t('complaint.step1', brandContext(c.brand)),
      body: t('complaint.step1Body'),
      go: draft,
    },
    {
      icon: Phone,
      title: t('complaint.step2'),
      body: t('complaint.step2Body'),
      go: () => void open(HELPLINE),
    },
    {
      icon: ExternalLink,
      title: t('complaint.step3'),
      body: t('complaint.step3Body'),
      go: () => void open(COMMISSION),
    },
  ];
  const details = [
    c.ticket && t('complaint.ticket', { no: c.ticket }),
    c.reason && t('complaint.reason', { reason: c.reason }),
  ].filter(Boolean);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-6">
        {header}
        <View className="flex-row items-start gap-3 rounded-lg bg-expired-50 p-5">
          <ShieldAlert size={24} color={palette.expired700} strokeWidth={1.75} />
          <View className="flex-1 gap-1">
            <Text variant="bodyL" weight="600" tone="expired-700">
              {t('complaint.refusedOn', {
                ...brandContext(c.brand),
                date: formatDate(c.refusedOn, language),
              })}
            </Text>
            {details.length ? (
              <Text variant="body" tone="expired-700">
                {details.join(' · ')}
              </Text>
            ) : null}
          </View>
        </View>
        <Card className="gap-1">
          <Text accessibilityRole="header" variant="headline" className="pb-1">
            {t('complaint.whatNow')}
          </Text>
          {steps.map(({ icon: Icon, title, body, go }, n) => (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityLabel={`${n + 1}. ${title}. ${body}`}
              onPress={go}
              className={`min-h-16 flex-row items-start gap-4 py-3 ${n ? 'border-t border-line' : ''}`}
            >
              <Text variant="headline" tone="brand-700" tabular>
                {String(n + 1)}
              </Text>
              <View className="flex-1 gap-0.5">
                <Text variant="body" weight="600">
                  {title}
                </Text>
                <Text variant="body" tone="ink-600">
                  {body}
                </Text>
              </View>
              <Icon size={20} color={palette.ink600} strokeWidth={1.75} />
            </Pressable>
          ))}
        </Card>
        <Text variant="caption" tone="ink-600">
          {t('complaint.notAdvice')}
        </Text>
      </ScrollView>
      <View className="gap-2 px-5 pb-2 pt-3">
        <Button label={t('complaint.draft')} block onPress={draft} />
        <Button label={t('freeLimit.notNow')} variant="ghost" block onPress={() => goBack()} />
      </View>
    </SafeAreaView>
  );
}
