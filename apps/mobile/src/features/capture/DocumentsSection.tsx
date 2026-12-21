// Documents on Item Detail (Designs/Item Detail, Saved - LG): each bill, card or photo of the item,
// opened in the phone's viewer, with where it is backed up (Item Detail - Document states); and "Add a bill or photo" to add another (scan or upload).
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { DocumentStatus, stateText, useBillStates } from '@/features/backup/DocumentStatus';
import { retryUpload } from '@/features/backup/engine';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, useUi } from '@/ui';
import { CircleAlert, FileText, Image as ImageIcon, Lock, Paperclip } from '@/ui/icons';
import { useAddSheet } from './actions';
import { type DocumentOwner, documentsFor } from './documents';
import { documentLabel, openDocument } from './documentText';

export function DocumentsSection({
  owner,
  readOnly,
  locked,
}: {
  owner: DocumentOwner;
  /** A family viewer: no adding */
  readOnly?: boolean;
  /** Extra private: each bill shows a lock (Stitch "Item Detail - Extra private") */
  locked?: boolean;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const docs = useMemo(() => documentsFor(db, owner), [owner.kind, owner.id, version]);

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
          <Pressable
            key={d.id}
            accessibilityRole="button"
            accessibilityLabel={state ? `${label}, ${stateText(state, t)}` : label}
            accessibilityHint={t('review.open')}
            onPress={() => openDocument(d, t)}
            className="min-h-14 flex-row items-center gap-3 rounded-md bg-surface-2 px-3"
          >
            <Icon size={22} color={palette.ink900} strokeWidth={1.75} />
            <Text variant="body" className="flex-1" numberOfLines={state ? 2 : 1}>
              {label}
            </Text>
            {state ? <DocumentStatus state={state} /> : null}
            {locked ? <Lock size={18} color={palette.ink600} /> : null}
          </Pressable>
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
    </Card>
  );
}
