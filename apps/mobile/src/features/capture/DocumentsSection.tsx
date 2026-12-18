// Documents on Item Detail (Designs/Item Detail, Saved - LG): each bill, card or photo of the item,
// opened in the phone's viewer; and "Add a bill or photo" to add another (scan or upload).
import { useMemo } from 'react';
import { Pressable } from 'react-native';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, toast, useUi } from '@/ui';
import { FileText, Image as ImageIcon, Paperclip } from '@/ui/icons';
import { useAddSheet } from './actions';
import { type DocumentOwner, documentsFor } from './documents';
import { fileExists, openFile } from './native';

export function DocumentsSection({
  owner,
  readOnly,
}: {
  owner: DocumentOwner;
  /** A family viewer: no adding */
  readOnly?: boolean;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const docs = useMemo(() => documentsFor(db, owner), [owner.kind, owner.id, version]);

  if (readOnly && !docs.length) return null;
  return (
    <Card className="gap-3">
      <Text accessibilityRole="header" variant="headline">
        {t('docs.title')}
      </Text>
      {docs.map((d) => {
        const pdf = d.mime_type === 'application/pdf';
        const label = `${t(`docs.kind.${d.kind}`)} · ${pdf ? 'PDF' : d.mime_type.split('/')[1]?.toUpperCase()}${pdf ? ` · ${t('review.pages', { count: d.pages })}` : ''}`;
        const Icon = pdf ? FileText : ImageIcon;
        return (
          <Pressable
            key={d.id}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={t('review.open')}
            onPress={() => {
              if (d.localUri && fileExists(d.localUri)) void openFile(d.localUri);
              else toast({ message: t('docs.elsewhere') });
            }}
            className="min-h-14 flex-row items-center gap-3 rounded-md bg-surface-2 px-3"
          >
            <Icon size={22} color={palette.ink900} strokeWidth={1.75} />
            <Text variant="body" className="flex-1" numberOfLines={1}>
              {label}
            </Text>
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
