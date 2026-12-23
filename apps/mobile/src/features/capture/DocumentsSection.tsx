// Documents on Item Detail (Designs/Item Detail, Saved - LG): each bill, card or photo of the item,
// opened in the phone's viewer, with where it is backed up (Item Detail - Document states); "Add a
// bill or photo" to add another (scan or upload); and a sheet to say what a file is or delete it.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { DocumentStatus, stateText, useBillStates } from '@/features/backup/DocumentStatus';
import { retryUpload } from '@/features/backup/engine';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, useUi } from '@/ui';
import { CircleAlert, Ellipsis, FileText, Image as ImageIcon, Lock, Paperclip } from '@/ui/icons';
import { useAddSheet } from './actions';
import { DocumentSheet } from './DocumentSheet';
import { type DocumentOwner, documentsFor, type ItemDocument } from './documents';
import { documentLabel, openDocument } from './documentText';

export function DocumentsSection({
  owner,
  readOnly,
  locked,
  coverId,
}: {
  owner: DocumentOwner;
  /** The item's photo: shown at the top of the screen, so not here again */
  coverId?: string | null;
  /** A family viewer: no adding */
  readOnly?: boolean;
  /** Extra private: each bill shows a lock (Stitch "Item Detail - Extra private") */
  locked?: boolean;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const all = useMemo(() => documentsFor(db, owner), [owner.kind, owner.id, version]);
  const docs = all.filter((d) => d.id !== coverId);
  const [editing, setEditing] = useState<ItemDocument | null>(null);

  const stateOf = useBillStates();

  if (readOnly && !docs.length) return null;
  return (
    <Card className="gap-3">
      <Text accessibilityRole="header" variant="headline">
        {t('docs.title')}
      </Text>
      {docs.map((d) => {
        const label = documentLabel(d, t);
        const state = stateOf?.(d);
        const Icon = d.mime_type === 'application/pdf' ? FileText : ImageIcon;
        if (state?.is === 'failed')
          return (
            <View
              key={d.id}
              className="min-h-14 flex-row items-center gap-3 rounded-md bg-expired-50 px-3 py-2"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${stateText(state, t)}`}
                accessibilityHint={t('review.open')}
                onPress={() => openDocument(d, t)}
                className="min-h-12 flex-1 flex-row items-center gap-3"
              >
                <CircleAlert size={22} color={palette.expired700} strokeWidth={1.75} />
                <View className="flex-1">
                  <Text variant="body" numberOfLines={2}>
                    {label}
                  </Text>
                  <Text variant="caption" tone="expired-700">
                    {stateText(state, t)}
                  </Text>
                </View>
              </Pressable>
              <Button
                label={t('backup.tryAgain')}
                variant="ghost"
                size="S"
                onPress={() => void retryUpload(d.id).catch(() => undefined)}
              />
            </View>
          );
        return (
          <View key={d.id} className="flex-row items-center rounded-md bg-surface-2 pl-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={state ? `${label}, ${stateText(state, t)}` : label}
              accessibilityHint={t('review.open')}
              onPress={() => openDocument(d, t)}
              className={`min-h-14 flex-1 flex-row items-center gap-3 ${readOnly ? 'pr-3' : ''}`}
            >
              <Icon size={22} color={palette.ink900} strokeWidth={1.75} />
              <View className="min-w-0 flex-1 gap-0.5 py-2">
                <Text variant="body" numberOfLines={2}>
                  {label}
                </Text>
                {state && state.is !== 'safe' ? <DocumentStatus state={state} /> : null}
              </View>
              {state?.is === 'safe' ? <DocumentStatus state={state} /> : null}
              {locked ? <Lock size={18} color={palette.ink600} /> : null}
            </Pressable>
            {readOnly ? null : (
              <IconButton
                icon={Ellipsis}
                variant="plain"
                label={t('docs.edit', { name: label })}
                onPress={() => setEditing(d)}
              />
            )}
          </View>
        );
      })}
      {readOnly ? null : (
        <Button
          label={owner.kind === 'renewal' ? t('renewalForm.attach') : t('docs.add')}
          variant="tonal"
          icon={<Paperclip size={18} color={palette.brand700} />}
          onPress={() => useAddSheet.getState().show(owner)}
        />
      )}
      {editing ? (
        <DocumentSheet doc={editing} owner={owner} onClose={() => setEditing(null)} />
      ) : null}
    </Card>
  );
}
