// Resale handover PDF (Designs/Resale handover; FR-SHR-2). A bill can't be blanked out reliably, so
// while anything is to be hidden no file is attached: its details are written out instead.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { documentLabel } from '@/features/capture/documentText';
import { useBringHere } from '@/features/backup/useBringHere';
import { documentsFor } from '@/features/capture/documents';
import { openFile } from '@/features/capture/native';
import { buildKitPdf, savePdf, sharePdf } from '@/features/claims/native';
import { getItem, setItemStatus } from '@/features/items/model';
import { serviceFor } from '@/features/service/model';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import {
  Button,
  Card,
  Checkbox,
  IconButton,
  StatusChip,
  SwitchRow,
  Text,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, Download, EyeOff, FileText, Share2, ShieldCheck } from '@/ui/icons';
import { handoverHtml, handoverOf } from './handover';

function Fact({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <View className="min-w-32 flex-1 gap-1 rounded-md bg-surface-2 p-3">
      <Text variant="caption" tone="ink-600">
        {label}
      </Text>
      <Text variant="body" weight="600" tabular>
        {value}
      </Text>
      {sub ? (
        <Text variant="caption" tone="ink-600">
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** What the PDF is made for */
type Use = 'look' | 'save' | 'share';

export function HandoverScreen({ itemId }: { itemId: string }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  useBringHere(itemId);
  const { detail, records, docs } = useMemo(
    () => ({
      detail: getItem(db, itemId, today),
      records: serviceFor(db, itemId),
      // The PDF can't take WebP, and a bill no phone has backed up isn't here
      docs: documentsFor(db, { kind: 'item', id: itemId }).filter((d) => d.localUri),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [itemId, today, version],
  );
  const [hideName, setHideName] = useState(true);
  const [hidePrice, setHidePrice] = useState(false);
  const [withService, setWithService] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<Use | null>(null);
  const [failed, setFailed] = useState(false);
  const [shared, setShared] = useState(false);

  const back = <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />;
  if (!detail) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">{back}</View>
        <Text variant="bodyL" className="mt-8">
          {t('itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }
  const { item } = detail;
  const h = handoverOf(detail, records, { hideName, hidePrice, withService }, today, t, language);
  const canAttach = !hideName && !hidePrice;

  async function make(use: Use) {
    if (busy) return;
    setBusy(use);
    setFailed(false);
    try {
      const files = canAttach ? docs.filter((d) => picked.includes(d.id)) : [];
      const { uri, skipped } = await buildKitPdf(
        handoverHtml(h, hideName, t, today, language),
        files.map((d) => ({ uri: d.localUri!, mime: d.mime_type })),
        t('handover.fileName', { name: item.name }),
      );
      if (skipped) toast({ message: t('claim.kitSkipped', { count: skipped }), problem: true });
      if (use === 'look') return await openFile(uri);
      if (use === 'share') await sharePdf(uri, t('handover.title'));
      else if (await savePdf(uri, t('handover.fileName', { name: item.name })))
        toast({ message: t('handover.saved') });
      else return;
      setShared(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-4 pt-4">
          {back}
          <Text accessibilityRole="header" variant="headline" className="flex-1">
            {t('handover.title')}
          </Text>
        </View>

        <Card className="gap-4">
          <View className="gap-2">
            <Text variant="caption" tone="ink-600">
              {t('handover.summary')}
            </Text>
            <Text variant="title">
              {[h.name, h.model && t('claim.modelLine', { model: h.model })]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {h.warranty?.left ? (
              <View className="self-start">
                <StatusChip status="covered" label={h.warranty.left} />
              </View>
            ) : null}
          </View>
          <View className="flex-row flex-wrap gap-3">
            {h.bought || h.store ? (
              <Fact
                label={t('handover.bought')}
                value={h.bought ?? h.store!}
                sub={h.bought ? h.store : null}
              />
            ) : null}
            <Fact
              label={t('handover.warrantyUntil')}
              value={h.warranty?.until ?? t('handover.none')}
              sub={h.warranty && t(h.warranty.left ? 'handover.active' : 'handover.ended')}
            />
            {h.price ? <Fact label={t('handover.price')} value={h.price} /> : null}
            {h.serial ? <Fact label={t('claim.serial')} value={h.serial} /> : null}
            {h.others.map((o, i) => (
              <Fact key={i} label={t('handover.alsoCovered')} value={o.title} sub={o.until} />
            ))}
          </View>
          {h.services.length ? (
            <View className="gap-2 border-t border-line pt-4">
              <Text variant="label" weight="600">
                {t('service.title')}
              </Text>
              {h.services.map((s, i) => (
                <View key={i}>
                  <Text variant="body">{s.summary}</Text>
                  <Text variant="caption" tone="ink-600">
                    {[s.date, s.detail, s.cost].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {hideName ? (
            <View className="flex-row items-center gap-2 rounded-md bg-surface-2 p-3">
              <EyeOff size={18} color={palette.ink600} />
              <Text variant="caption" tone="ink-600" className="flex-1">
                {t('handover.nameHidden')}
              </Text>
            </View>
          ) : null}
          <View className="flex-row items-center gap-2 border-t border-line pt-4">
            <ShieldCheck size={18} color={palette.brand700} />
            <Text variant="caption" tone="ink-600" className="flex-1">
              {t('handover.made')}
            </Text>
          </View>
          {/* The real pages, in the phone's own PDF viewer */}
          <Button
            label={t('handover.preview')}
            variant="tonal"
            block
            disabled={!!busy}
            loading={busy === 'look'}
            icon={<FileText size={20} color={palette.brand700} />}
            onPress={() => void make('look')}
          />
        </Card>

        <Card className="py-1">
          <SwitchRow
            label={t('handover.hideName')}
            value={hideName}
            onChange={setHideName}
            divider
          />
          <SwitchRow
            label={t('handover.hidePrice')}
            value={hidePrice}
            onChange={setHidePrice}
            divider={records.length > 0}
          />
          {records.length ? (
            <SwitchRow
              label={t('handover.service')}
              hint={withService ? t('handover.serviceHint') : undefined}
              value={withService}
              onChange={setWithService}
            />
          ) : null}
        </Card>

        {docs.length ? (
          <Card className="gap-3">
            <Text variant="headline">{t('handover.files')}</Text>
            <Text variant="body" tone="ink-600">
              {t(canAttach ? 'handover.filesHint' : 'handover.filesOut')}
            </Text>
            {canAttach
              ? docs.map((d) => (
                  <Checkbox
                    key={d.id}
                    label={documentLabel(d, t)}
                    checked={picked.includes(d.id)}
                    onChange={(on) =>
                      setPicked(on ? [...picked, d.id] : picked.filter((x) => x !== d.id))
                    }
                  />
                ))
              : null}
          </Card>
        ) : null}

        {shared && item.status === 'active' ? (
          <Card className="gap-3" accessibilityLiveRegion="polite">
            <Text variant="headline">{t('handover.sold')}</Text>
            <Text variant="body" tone="ink-600">
              {t('itemActions.remindersStop')}
            </Text>
            <Button
              label={t('itemActions.markSold')}
              variant="tonal"
              block
              onPress={() => {
                setItemStatus(db, item.id, 'sold');
                router.replace({ pathname: '/items/[id]', params: { id: item.id } });
              }}
            />
          </Card>
        ) : null}
        {failed ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {t('handover.failed')}
          </Text>
        ) : null}
      </ScrollView>
      <View className="flex-row flex-wrap gap-3 px-4 pb-2 pt-3">
        <View className="min-w-36 flex-1">
          <Button
            label={t('handover.download')}
            variant="secondary"
            block
            disabled={!!busy}
            loading={busy === 'save'}
            icon={<Download size={20} color={palette.ink900} />}
            onPress={() => void make('save')}
          />
        </View>
        <View className="min-w-36 flex-1">
          <Button
            label={t('claim.sharePdf')}
            block
            disabled={!!busy}
            loading={busy === 'share'}
            icon={<Share2 size={20} color={palette.onPrimary} />}
            onPress={() => void make('share')}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
