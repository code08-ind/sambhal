// Add or edit a service record (Designs/Add service record; FR-ITEM-6). The receipt is kept when the
// record is saved, with the item's documents.
import {
  coverageTitle,
  formatDate,
  formatMoney,
  isRealName,
  localToday,
  parseRupees,
} from '@sambhal/shared';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useAddSheet } from '@/features/capture/actions';
import { documentLabel } from '@/features/capture/documentText';
import { documentsFor, findDocumentBySha } from '@/features/capture/documents';
import { attachToItem, type CaptureDraft } from '@/features/capture/draft';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { getItem } from '@/features/items/model';
import { doneTap } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import {
  Button,
  Card,
  DateField,
  IconButton,
  SwitchRow,
  Text,
  TextField,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, ChevronRight, Paperclip, Trash2 } from '@/ui/icons';
import { coverageOn, deleteService, saveService, serviceFor } from './model';

export function ServiceFormScreen({ itemId, recordId }: { itemId: string; recordId?: string }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const [detail] = useState(() => getItem(db, itemId, localToday()));
  const [existing] = useState(() => serviceFor(db, itemId).find((r) => r.id === recordId));
  const [kept] = useState(() =>
    documentsFor(db, { kind: 'item', id: itemId }).find((d) => d.id === existing?.document_id),
  );

  const [date, setDate] = useState<string | null>(existing?.happened_on ?? today);
  const [what, setWhat] = useState(existing?.summary ?? '');
  const [cost, setCost] = useState(
    existing?.cost_paise != null ? formatMoney(existing.cost_paise).replace('₹', '') : '',
  );
  const [by, setBy] = useState(existing?.provider ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [covered, setCovered] = useState(existing?.under_warranty ?? false);
  const [file, setFile] = useState<CaptureDraft | null>(null);
  const [errors, setErrors] = useState<{ date?: string; what?: string; cost?: string }>({});
  const [deleting, setDeleting] = useState(false);

  const item = detail?.item;
  if (!item || (recordId && !existing)) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text variant="bodyL" className="mt-8">
          {t(item ? 'service.notFound' : 'itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }
  const running = date ? coverageOn(detail.coverages, date) : null;

  /** The picked file's document: a new one, or the one already kept if it is the same file */
  function documentId(): string | null {
    if (!file) return existing?.document_id ?? null;
    const same = findDocumentBySha(db, item!.vault_id, file.sha);
    return same
      ? same.doc.id
      : attachToItem(db, file, item!.vault_id, item!.id, undefined, 'other');
  }

  const attach = () =>
    useAddSheet
      .getState()
      .show({ kind: 'item', id: item.id, name: item.name }, (picked: CaptureDraft) => {
        // The same file on another item (or a renewal) stays there
        if (picked.duplicate && picked.duplicate.itemId !== item.id) {
          toast({ message: t('capture.alreadyKept') });
        } else setFile(picked);
      });

  function save() {
    const next: typeof errors = {};
    const paise = cost.trim() ? parseRupees(cost) : null;
    if (!date || date > today) next.date = t('service.dateError');
    if (!isRealName(what) && !(what.trim() && what === existing?.summary))
      next.what = t('service.whatError');
    if (cost.trim() && paise === null) next.cost = t('itemForm.priceError');
    setErrors(next);
    if (Object.keys(next).length || !date) {
      toast({ message: t('itemForm.checkMarked'), problem: true });
      return;
    }
    doneTap();
    saveService(
      db,
      item!,
      {
        happened_on: date,
        summary: what,
        cost_paise: paise,
        provider: by,
        note,
        under_warranty: covered,
        document_id: documentId(),
      },
      existing?.id,
    );
    toast({ message: t('toast.saved') });
    goBack();
  }

  const attached = file ? file.name : kept ? documentLabel(kept, t) : null;
  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center gap-4 pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
            <View className="flex-1">
              <Text accessibilityRole="header" variant="headline">
                {t(existing ? 'service.edit' : 'service.add')}
              </Text>
              <Text variant="body" tone="ink-600">
                {item.name}
              </Text>
            </View>
          </View>

          <Card className="gap-4">
            <View className="gap-2">
              <DateField
                label={t('service.date')}
                value={date}
                onChange={setDate}
                max={today}
                min={item.purchase_date ?? undefined}
                placeholder={t('itemForm.pickDate')}
              />
              {errors.date ? (
                <Text variant="caption" tone="expired-700" accessibilityRole="alert">
                  {errors.date}
                </Text>
              ) : null}
            </View>
            <TextField
              label={t('service.what')}
              value={what}
              onChangeText={setWhat}
              placeholder={t('service.whatPlaceholder')}
              error={errors.what}
              maxLength={200}
            />
            <TextField
              label={t('service.cost')}
              value={cost}
              onChangeText={setCost}
              keyboardType="decimal-pad"
              error={errors.cost}
            />
            <TextField label={t('service.by')} value={by} onChangeText={setBy} maxLength={120} />
            <TextField
              label={t('service.note')}
              value={note}
              onChangeText={setNote}
              maxLength={2000}
              multiline
            />
          </Card>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              t('service.attach'),
              attached && t('service.attached', { name: attached }),
            ]
              .filter(Boolean)
              .join('. ')}
            onPress={attach}
          >
            <Card className="flex-row items-center gap-4">
              <View className="h-10 w-10 items-center justify-center rounded-pill bg-surface-2">
                <Paperclip size={20} color={palette.ink900} />
              </View>
              <View className="flex-1">
                <Text variant="bodyL" weight="600">
                  {t('service.attach')}
                </Text>
                {attached ? (
                  <Text variant="body" tone="brand-700" numberOfLines={1}>
                    {t('service.attached', { name: attached })}
                  </Text>
                ) : null}
              </View>
              <ChevronRight size={20} color={palette.ink600} />
            </Card>
          </Pressable>

          <Card>
            <SwitchRow
              label={t('service.underWarranty')}
              hint={
                running
                  ? t('service.coveredBy', {
                      kind: coverageTitle(running, t),
                      date: formatDate(running.ends_on, language),
                    })
                  : t('service.notCovered')
              }
              value={covered}
              onChange={setCovered}
            />
          </Card>

          {existing ? (
            <Button
              label={t('service.delete')}
              variant="destructive"
              block
              onPress={() => setDeleting(true)}
            />
          ) : null}
        </ScrollView>

        <View className="flex-row gap-3 border-t border-line px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button label={t('common.cancel')} variant="secondary" block onPress={() => goBack()} />
          </View>
          <View className="flex-1">
            <Button label={t('common.save')} block onPress={save} />
          </View>
        </View>
      </KeyboardAvoidingView>
      {deleting && existing ? (
        <ConfirmDialog
          icon={Trash2}
          title={t('service.delete')}
          body={t('service.deleteConfirm')}
          action={t('common.delete')}
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            setDeleting(false);
            deleteService(db, existing.id);
            goBack();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
