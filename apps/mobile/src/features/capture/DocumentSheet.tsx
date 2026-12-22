// What a file is (invoice, warranty card, manual...) and deleting it, from its row under Documents.
// No design of its own: chips as on Filters, and the question from "See the largest files".
import { useState } from 'react';
import { View } from 'react-native';
import { db } from '@/db/client';
import { deleteFile } from '@/features/backup/model';
import { BottomSheet, Button, Chip, ChipRow, Text, toast, useUi } from '@/ui';
import {
  type DocumentOwner,
  documentKinds,
  type DocumentRow,
  type ItemDocument,
  setDocumentKind,
} from './documents';

export function DocumentSheet({
  doc,
  owner,
  onClose,
}: {
  doc: ItemDocument;
  owner: DocumentOwner;
  onClose: () => void;
}) {
  const { t } = useUi();
  const [asking, setAsking] = useState(false);
  const kinds: readonly DocumentRow['kind'][] = documentKinds[owner.kind];

  if (asking) {
    return (
      <BottomSheet visible onClose={onClose} title={t('docs.deleteTitle')}>
        <View className="gap-4">
          <Text variant="body" tone="ink-600">
            {t('docs.deleteBody', { name: owner.name })}
          </Text>
          <Button
            label={t('common.delete')}
            variant="destructive"
            block
            onPress={() => {
              onClose();
              deleteFile(db, { doc });
              toast({ message: t('docs.deleted') });
            }}
          />
          <Button
            label={t('common.cancel')}
            variant="secondary"
            block
            onPress={() => setAsking(false)}
          />
        </View>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet visible onClose={onClose} title={t('docs.whatIsIt')}>
      <View className="gap-6">
        <ChipRow>
          {(kinds.includes(doc.kind) ? kinds : [doc.kind, ...kinds]).map((k) => (
            <Chip
              key={k}
              role="radio"
              label={t(`docs.kind.${k}`)}
              selected={doc.kind === k}
              onPress={() => {
                if (k !== doc.kind) setDocumentKind(db, doc.id, k);
                onClose();
              }}
            />
          ))}
        </ChipRow>
        <Button
          label={t('docs.delete')}
          variant="secondary"
          block
          onPress={() => setAsking(true)}
        />
      </View>
    </BottomSheet>
  );
}
