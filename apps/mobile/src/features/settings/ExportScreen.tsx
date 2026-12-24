// Export my data (Designs/Export data; FR-SHR-1): a PDF, a spreadsheet, or everything with the bills.
import { goBack } from '@/lib/nav';
import { localToday } from '@sambhal/shared';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import { useFamily } from '@/features/family/useFamily';
import { Button, Card, IconButton, SwitchRow, Text, toast, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { bringHere } from '@/features/backup/engine';
import { backupFiles } from './exportBackup';
import { myDetails } from './myDetails';
import { buildCsv, buildPdfHtml } from './exportData';
import { shareCsv, sharePdfHtml, shareZip } from './exportNative';

type Format = 'pdf' | 'csv' | 'zip';

export function ExportScreen() {
  const { t, language } = useUi();
  const [format, setFormat] = useState<Format>('pdf');
  const [archived, setArchived] = useState(false);
  const { family } = useFamily();
  const [withFamily, setWithFamily] = useState(true);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const today = localToday();
      const options = {
        includeArchived: archived,
        withoutVault: withFamily ? null : (family?.id ?? null),
      };
      const name = `${t('exportData.fileName')} ${today}`;
      if (format === 'zip') {
        const away = backupFiles(db, options, t).filter((f) => !f.uri);
        for (let i = 0; i < away.length; i += 50)
          await bringHere(away.slice(i, i + 50).map((f) => f.id));
        const files = backupFiles(db, options, t);
        const here = files.flatMap(({ path, uri }) => (uri ? [{ path, uri }] : []));
        await shareZip(buildCsv(db, today, options), here, name);
        const missing = files.length - here.length;
        if (missing) toast({ message: t('exportData.missing', { count: missing }), problem: true });
      } else if (format === 'csv') await shareCsv(buildCsv(db, today, options), name);
      else
        await sharePdfHtml(buildPdfHtml(db, today, options, t, language, myDetails().name), name);
    } catch {
      toast({ message: t('exportData.failed'), problem: true });
    } finally {
      setBusy(false);
    }
  };

  const option = (f: Format, title: string, hint: string) => {
    const on = format === f;
    return (
      <Pressable
        key={f}
        accessibilityRole="radio"
        accessibilityLabel={`${title}. ${hint}`}
        accessibilityState={{ checked: on }}
        onPress={() => setFormat(f)}
        className={`flex-row items-center gap-4 rounded-lg bg-surface p-4 ${on ? 'border-2 border-ink-900' : 'border border-line'}`}
      >
        <View className="flex-1 gap-1">
          <Text variant="headline">{title}</Text>
          <Text variant="body" tone="ink-600">
            {hint}
          </Text>
        </View>
        <View
          className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-brand-600' : 'border-line-strong'}`}
        >
          {on ? <View className="h-3 w-3 rounded-pill bg-brand-600" /> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
            {t('exportData.title')}
          </Text>
          <View className="w-12" />
        </View>
        <Text variant="body" tone="ink-600">
          {t('exportData.intro')}
        </Text>
        <View accessibilityRole="radiogroup" className="gap-3">
          {option('pdf', t('exportData.pdf'), t('exportData.pdfHint'))}
          {option('csv', t('exportData.csv'), t('exportData.csvHint'))}
          {option('zip', t('exportData.zip'), t('exportData.zipHint'))}
        </View>
        <Card>
          <SwitchRow
            label={t('exportData.archived')}
            value={archived}
            onChange={setArchived}
            divider={family !== null}
          />
          {family ? (
            <SwitchRow label={t('exportData.family')} value={withFamily} onChange={setWithFamily} />
          ) : null}
        </Card>
      </ScrollView>
      <View className="px-4 pb-2 pt-3">
        <Button label={t('exportData.export')} block loading={busy} onPress={() => void run()} />
      </View>
    </SafeAreaView>
  );
}
