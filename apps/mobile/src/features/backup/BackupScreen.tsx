// Settings > Backup (Designs/Settings - Backup): what is safe, the storage, when bills go up, and
// what is still waiting. Shown only when the server has file storage.
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { dataChanged, useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { goBack } from '@/lib/nav';
import { syncNow, useSyncStatus } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, GradientCard, IconButton, SwitchRow, Text, toast, useUi } from '@/ui';
import { ArrowLeft, CloudCheck, FileText, Image as ImageIcon } from '@/ui/icons';
import { runBackup } from './engine';
import { type FileRow, formatBytes, hasFailed, listFiles, safeItems } from './model';
import { Bar, Ring, useBackupHold } from './parts';
import { useBackup } from './store';

const SHOWN = 20;

/** "last checked 2 minutes ago" */
function checked(at: string | null, now: number, t: TFunction): string {
  if (!at) return t('backup.notChecked');
  const minutes = Math.max(0, Math.round((now - new Date(at).getTime()) / 60_000));
  return minutes < 1
    ? t('backup.checkedNow')
    : minutes < 60
      ? t('backup.checkedMinutes', { count: minutes })
      : t('backup.checkedHours', { count: Math.round(minutes / 60) });
}

export function FileIcon({ file }: { file: FileRow }) {
  const { palette } = useTheme();
  const Icon = file.doc.mime_type === 'application/pdf' ? FileText : ImageIcon;
  return (
    <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
      <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
    </View>
  );
}

/** "Invoice · Havells Room Heater" */
export const fileTitle = (f: FileRow, t: TFunction) =>
  [t(`docs.kind.${f.doc.kind}`), f.owner].filter(Boolean).join(' · ');

export function BackupScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id);
  const version = useDataVersion((s) => s.version);
  const { status, wifiOnly, keepAll, progress, full, running, set } = useBackup();
  const syncedAt = useSyncStatus((s) => s.lastSyncedAt);
  const hold = useBackupHold();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const { files, waiting, things } = useMemo(() => {
    const all = listFiles(db);
    return {
      files: all,
      waiting: all.filter((f) => f.doc.upload_state !== 'uploaded'),
      things: safeItems(db),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  }, [version, userId]);

  const used = status?.used ?? 0;
  const limit = status?.limit ?? 0;
  const safe = files.length - waiting.length;

  async function backUpNow() {
    setBusy(true);
    await syncNow();
    await runBackup(true).catch(() => undefined);
    dataChanged();
    setBusy(false);
    const left = listFiles(db).filter((f) => f.doc.upload_state !== 'uploaded' && f.localUri);
    const { full: noRoom } = useBackup.getState();
    toast({
      message: t(!left.length ? 'backup.allDone' : noRoom ? 'backup.noRoom' : 'backup.someLeft'),
    });
  }

  const why = (f: FileRow) =>
    progress[f.doc.id] !== undefined
      ? `${Math.round(progress[f.doc.id]! * 100)}%`
      : t(
          `backup.state.${
            !f.localUri
              ? 'elsewhere'
              : hasFailed(f)
                ? 'failed'
                : (hold ?? (full ? 'full' : 'waiting'))
          }`,
        );

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="display" className="flex-1">
            {t('backup.title')}
          </Text>
        </View>

        <GradientCard>
          <View className="flex-row items-start gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-pill bg-white/15">
              <CloudCheck size={22} color="#FFFFFF" strokeWidth={1.75} />
            </View>
            <View className="flex-1 gap-1">
              <Text variant="bodyL" weight="600" tabular style={{ color: '#FFFFFF' }}>
                {files.length
                  ? t('backup.bills', { done: safe, count: files.length })
                  : t('backup.noBills')}
              </Text>
              <Text variant="body" tabular style={{ color: '#FFFFFF' }}>
                {`${t('backup.things', { count: things })} · ${checked(syncedAt, now, t)}`}
              </Text>
            </View>
          </View>
        </GradientCard>

        <Card className="gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <Text accessibilityRole="header" variant="headline">
              {t('backup.storage')}
            </Text>
            <Text variant="body" tone="ink-600" tabular>
              {t('backup.used', { used: formatBytes(used), limit: formatBytes(limit) })}
            </Text>
          </View>
          <Bar
            part={limit ? used / limit : 0}
            full={full?.mine || (!!limit && used >= limit)}
            label={t('backup.used', { used: formatBytes(used), limit: formatBytes(limit) })}
          />
          <Text variant="body" tone="ink-600">
            {t('backup.smaller')}
          </Text>
          {used > 0 ? (
            <Button
              label={t('backup.largest')}
              variant="secondary"
              size="M"
              onPress={() => router.push('/settings/backup-files')}
            />
          ) : null}
        </Card>

        <Card className="py-1">
          <SwitchRow
            label={t('backup.wifiOnly')}
            hint={t('backup.wifiOnlyHint')}
            value={wifiOnly}
            divider
            onChange={(on) => {
              set({ wifiOnly: on });
              if (!on) void runBackup().catch(() => undefined);
            }}
          />
          <SwitchRow
            label={t('backup.keepAll')}
            hint={t(keepAll ? 'backup.keepAllOn' : 'backup.keepAllOff')}
            value={keepAll}
            onChange={(on) => {
              set({ keepAll: on });
              if (on) void runBackup().catch(() => undefined);
            }}
          />
        </Card>

        {waiting.length ? (
          <Card className="gap-1">
            <Text accessibilityRole="header" variant="headline">
              {t('backup.waiting')}
            </Text>
            {waiting.slice(0, SHOWN).map((f, n, all) => (
              <View
                key={f.doc.id}
                accessible
                accessibilityLabel={`${fileTitle(f, t)}, ${why(f)}`}
                className={`flex-row items-center gap-3 py-3 ${n < Math.min(all.length, SHOWN) - 1 ? 'border-b border-line' : ''}`}
              >
                <FileIcon file={f} />
                <View className="flex-1 gap-0.5">
                  <Text variant="body" numberOfLines={2}>
                    {fileTitle(f, t)}
                  </Text>
                  <Text
                    variant="caption"
                    tone={f.localUri && hasFailed(f) ? 'expired-700' : 'ink-600'}
                    tabular
                  >
                    {why(f)}
                  </Text>
                </View>
                {progress[f.doc.id] !== undefined ? <Ring part={progress[f.doc.id]!} /> : null}
              </View>
            ))}
            {waiting.length > SHOWN ? (
              <Text variant="body" tone="ink-600" className="pt-2">
                {t('backup.more', { count: waiting.length - SHOWN })}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <Button
          label={t('backup.now')}
          variant="tonal"
          block
          loading={busy || running}
          disabled={hold === 'offline'}
          icon={<CloudCheck size={20} color={palette.brand700} />}
          onPress={() => void backUpNow()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
