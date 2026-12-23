// New phone (Designs/New phone - Bringing back your bills): shown once, when someone logs in on a
// phone that doesn't have their bills yet.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, useUi } from '@/ui';
import { Check, Clock } from '@/ui/icons';
import { listFiles, safeItems, toDownload } from './model';
import { Bar, useBackupHold } from './parts';
import { useBackup } from './store';

function Illustration() {
  const { palette } = useTheme();
  const green = palette.brand600;
  const bill = (at: string) => (
    <G transform={at}>
      <Rect width={22} height={26} rx={4} fill={palette.surface} stroke={green} strokeWidth={2} />
      <Line x1={5} y1={8} x2={17} y2={8} stroke={green} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={5} y1={14} x2={14} y2={14} stroke={green} strokeWidth={1.8} strokeLinecap="round" />
    </G>
  );
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-36 w-36 items-center justify-center rounded-pill bg-brand-50"
    >
      <Svg width={96} height={96} viewBox="0 0 96 96" fill="none">
        <Rect
          x={30}
          y={20}
          width={36}
          height={58}
          rx={8}
          fill={palette.surface}
          stroke={green}
          strokeWidth={2.2}
        />
        <Line
          x1={43}
          y1={26}
          x2={53}
          y2={26}
          stroke={green}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Rect x={36} y={32} width={24} height={36} rx={3} fill={palette.brand50} />
        {bill('translate(10 14) rotate(-12)')}
        {bill('translate(64 12) rotate(12)')}
        <Path
          d="M48 43V56M48 56L43 51M48 56L53 51"
          stroke={green}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

export function RestoreScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  const keepAll = useBackup((s) => s.keepAll);
  const hold = useBackupHold();
  const { here, total, things } = useMemo(() => {
    const files = listFiles(db);
    const have = files.filter((f) => f.doc.upload_state === 'uploaded' && f.localUri).length;
    return {
      here: have,
      total: have + toDownload(files, keepAll).length,
      things: safeItems(db),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  }, [version, keepAll]);
  const done = here >= total;

  const body = `${t('backup.restoreThings', { count: things })} ${
    done
      ? t('backup.restoreDone')
      : hold
        ? t(hold === 'wifi' ? 'backup.restoreWifi' : 'backup.restoreOffline')
        : t('backup.restoreBills', { done: here, total })
  }`;
  const lines = [
    { label: t('backup.restoreLine1'), ready: true },
    { label: t('backup.restoreLine2'), ready: true },
    { label: t('backup.restoreLine3'), ready: done },
  ];

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow justify-center gap-6 px-4 py-6">
        <View className="items-center gap-4">
          <Illustration />
          <Text accessibilityRole="header" variant="display" className="text-center">
            {t(done ? 'backup.restoreTitleDone' : 'backup.restoreTitle')}
          </Text>
          <Text
            variant="body"
            tone="ink-600"
            tabular
            className="text-center"
            accessibilityLiveRegion="polite"
          >
            {body}
          </Text>
        </View>
        <Bar part={total ? here / total : 1} label={t('backup.restoreLine3')} on="bg-surface" />
        <Card className="gap-3">
          {lines.map(({ label, ready }) => (
            <View
              key={label}
              accessible
              accessibilityLabel={`${label}, ${t(ready ? 'backup.lineReady' : hold ? 'backup.lineWaiting' : 'backup.lineComing')}`}
              className="flex-row items-center gap-3"
            >
              <View
                className={`h-7 w-7 items-center justify-center rounded-pill ${ready ? 'bg-covered-50' : 'bg-brand-50'}`}
              >
                {ready ? (
                  <Check size={16} color={palette.covered600} />
                ) : hold ? (
                  <Clock size={16} color={palette.brand700} />
                ) : (
                  <ActivityIndicator size="small" color={palette.brand700} />
                )}
              </View>
              <Text variant="body" className="flex-1">
                {label}
              </Text>
            </View>
          ))}
        </Card>
        {done ? null : (
          <Text variant="caption" tone="ink-600" className="text-center">
            {t('backup.restoreNote')}
          </Text>
        )}
      </ScrollView>
      <View className="px-4 pb-2 pt-3">
        <Button label={t('backup.goHome')} block onPress={() => router.replace('/home')} />
      </View>
    </SafeAreaView>
  );
}
