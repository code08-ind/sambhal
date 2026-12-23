// "See the largest files" (Designs/Storage full): the bills that take the most of this person's
// storage, with a way to delete one. Not a design of its own; it follows the Backup screen's lists.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { goBack } from '@/lib/nav';
import { syncNow } from '@/sync/runner';
import { BottomSheet, Button, Card, IconButton, Text, useUi } from '@/ui';
import { ArrowLeft, Trash2 } from '@/ui/icons';
import { FileIcon, fileTitle } from './BackupScreen';
import { runBackup } from './engine';
import { deleteFile, type FileRow, formatBytes, listFiles, ownVaults } from './model';

const SHOWN = 50;

export function LargestFilesScreen() {
  const { t } = useUi();
  const userId = useSession((s) => s.session?.user.id ?? '');
  const version = useDataVersion((s) => s.version);
  const [asking, setAsking] = useState<FileRow | null>(null);
  const files = useMemo(() => {
    const mine = ownVaults(db, userId);
    return listFiles(db)
      .filter((f) => f.doc.upload_state === 'uploaded' && mine.has(f.doc.vault_id))
      .sort((a, b) => b.doc.bytes - a.doc.bytes)
      .slice(0, SHOWN);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  }, [version, userId]);

  async function remove(f: FileRow) {
    setAsking(null);
    deleteFile(db, f);
    await syncNow(); // the room is free once the server knows
    void runBackup(false).catch(() => undefined);
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1">
            {t('backup.largestTitle')}
          </Text>
        </View>
        <Text variant="body" tone="ink-600" className={files.length ? '' : 'mt-16 text-center'}>
          {t(files.length ? 'backup.largestHint' : 'backup.largestEmpty')}
        </Text>
        {files.length ? (
          <Card className="py-1">
            {files.map((f, n) => {
              const title = fileTitle(f, t);
              const size = formatBytes(f.doc.bytes);
              const to = f.doc.item_id
                ? (`/items/${f.doc.item_id}` as const)
                : (`/renewals/${f.doc.renewal_id!}` as const);
              return (
                <View
                  key={f.doc.id}
                  className={`flex-row items-center gap-2 ${n < files.length - 1 ? 'border-b border-line' : ''}`}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${title}, ${size}`}
                    onPress={() => router.push(to)}
                    className="min-h-14 flex-1 flex-row items-center gap-3 py-2"
                  >
                    <FileIcon file={f} />
                    <View className="flex-1 gap-0.5">
                      <Text variant="body" numberOfLines={2}>
                        {title}
                      </Text>
                      <Text variant="caption" tone="ink-600" tabular>
                        {size}
                      </Text>
                    </View>
                  </Pressable>
                  <IconButton
                    icon={Trash2}
                    label={t('backup.deleteLabel', { name: title })}
                    onPress={() => setAsking(f)}
                  />
                </View>
              );
            })}
          </Card>
        ) : null}
      </ScrollView>
      <BottomSheet
        visible={asking !== null}
        onClose={() => setAsking(null)}
        title={t('backup.deleteTitle')}
      >
        <View className="gap-4">
          <Text variant="body" tone="ink-600">
            {asking ? t('backup.deleteBody', { name: fileTitle(asking, t) }) : ''}
          </Text>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button
                label={t('common.cancel')}
                variant="secondary"
                block
                onPress={() => setAsking(null)}
              />
            </View>
            <View className="flex-1">
              <Button
                label={t('backup.delete')}
                variant="destructive"
                block
                onPress={() => asking && void remove(asking)}
              />
            </View>
          </View>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
