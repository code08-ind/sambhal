// Service history of an item (Designs/Service history; FR-ITEM-6)
import { formatDate, formatMoney } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { documentLabel, openDocument } from '@/features/capture/documentText';
import { documentsFor } from '@/features/capture/documents';
import { useFamily } from '@/features/family/useFamily';
import { getItem } from '@/features/items/model';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, StatusChip, Text, useUi } from '@/ui';
import { ArrowLeft, FileText, Plus } from '@/ui/icons';
import { serviceFor, totalSpent } from './model';

export function ServiceHistoryScreen({ itemId }: { itemId: string }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const { canEdit } = useFamily();
  const { detail, records, docs } = useMemo(
    () => ({
      detail: getItem(db, itemId, today),
      records: serviceFor(db, itemId),
      docs: new Map(documentsFor(db, { kind: 'item', id: itemId }).map((d) => [d.id, d])),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [itemId, today, version],
  );
  const item = detail?.item;
  const editable = !!item && canEdit(item.vault_id);
  const open = (recordId?: string) =>
    router.push({
      pathname: '/items/[id]/service-record',
      params: recordId ? { id: itemId, recordId } : { id: itemId },
    });

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <View className="flex-1">
            <Text accessibilityRole="header" variant="headline">
              {t('service.title')}
            </Text>
            <Text variant="body" tone="ink-600">
              {item
                ? [item.name, item.model].filter(Boolean).join(' · ')
                : t('itemDetail.notFound')}
            </Text>
          </View>
        </View>

        {item && !records.length ? (
          <Card className="gap-2">
            <Text variant="title">{t('service.empty')}</Text>
            <Text variant="body" tone="ink-600">
              {t('service.emptyBody')}
            </Text>
          </Card>
        ) : null}

        {item
          ? records.map((r, i) => {
              const doc = r.document_id ? docs.get(r.document_id) : undefined;
              const date = formatDate(r.happened_on, language);
              const cost = r.cost_paise === null ? null : formatMoney(r.cost_paise);
              const body = (
                <>
                  <View className="flex-row items-center justify-between gap-3">
                    <Text variant="label" tone="ink-600">
                      {date}
                    </Text>
                    {r.under_warranty ? (
                      <StatusChip status="covered" label={t('service.underWarranty')} />
                    ) : null}
                  </View>
                  <View className="flex-row items-start justify-between gap-3">
                    <Text variant="bodyL" weight="600" className="flex-1">
                      {r.summary}
                    </Text>
                    {cost ? (
                      <Text variant="bodyL" weight="600" tabular>
                        {cost}
                      </Text>
                    ) : null}
                  </View>
                  {r.provider ? (
                    <Text variant="body" tone="ink-600">
                      {r.provider}
                    </Text>
                  ) : null}
                  {r.note ? <Text variant="body">{r.note}</Text> : null}
                </>
              );
              return (
                <View key={r.id} className="flex-row gap-3">
                  <View
                    className="w-5 items-center"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <View className={`h-6 w-0.5 ${i ? 'bg-line' : ''}`} />
                    <View className="h-5 w-5 items-center justify-center rounded-pill border-2 border-covered-dot">
                      <View className="h-2 w-2 rounded-pill bg-covered-dot" />
                    </View>
                    <View
                      className={`-mb-4 w-0.5 flex-1 ${i < records.length - 1 ? 'bg-line' : ''}`}
                    />
                  </View>
                  <Card className="flex-1 gap-2">
                    {editable ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={[
                          date,
                          r.summary,
                          cost,
                          r.provider,
                          r.under_warranty ? t('service.underWarranty') : null,
                          r.note,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        onPress={() => open(r.id)}
                        className="gap-2"
                      >
                        {body}
                      </Pressable>
                    ) : (
                      body
                    )}
                    {doc ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityHint={t('review.open')}
                        onPress={() => openDocument(doc, t)}
                        className="min-h-12 flex-row items-center gap-2 self-start rounded-pill border border-line bg-surface-2 px-4"
                      >
                        <FileText size={18} color={palette.ink600} />
                        <Text variant="label" weight="600">
                          {documentLabel(doc, t)}
                        </Text>
                      </Pressable>
                    ) : null}
                  </Card>
                </View>
              );
            })
          : null}

        {item && records.length ? (
          <Card className="flex-row items-center justify-between gap-3">
            <Text variant="body" tone="ink-600" className="flex-1">
              {t('service.total')}
            </Text>
            <Text variant="bodyL" weight="600" tabular>
              {formatMoney(totalSpent(records))}
            </Text>
          </Card>
        ) : null}
      </ScrollView>
      {editable ? (
        <View className="px-4 pb-2 pt-3">
          <Button
            label={t('service.add')}
            block
            icon={<Plus size={20} color={palette.onPrimary} />}
            onPress={() => open()}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
