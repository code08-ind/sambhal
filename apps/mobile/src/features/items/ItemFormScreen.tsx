// Add item (Designs/Manual entry, FR-CAP-5) and Edit item (Designs/Edit item, FR-ITEM-1).
// Only the name is needed. Adding can also set the warranty (1 year, 2 years or a custom number of
// months) from the purchase date; editing lists the item's coverages instead.
// With a captured bill (Designs/Review Details, "Check details") the form starts from what was read
// on the bill, marks each read value (sparkle when sure, amber "Please check" when not), shows the
// bill at the top, and saves the bill with the new item.
import { track } from '@/lib/track';
import { doneTap } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import {
  type BillFields,
  type Bought,
  type Confidence,
  coverageEnd,
  coverageGroup,
  formatDate,
  isJunk,
  isRealName,
  groupIndian,
  isOnlineStore,
  localStamp,
  localToday,
  parseRupees,
  planReminders,
  suggestWarranty,
} from '@sambhal/shared';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataChanged, useToday } from '@/data/changes';
import { saveRow } from '@/sync/local';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import { type BillReading, SURE } from '@/features/capture/ai';
import { AiCard } from '@/features/capture/AiCard';
import { BillPreview } from '@/features/capture/BillPreview';
import { runCapture } from '@/features/capture/actions';
import { type CaptureDraft, saveNewItem, useCapture } from '@/features/capture/draft';
import { DuplicateSheet } from '@/features/capture/DuplicateSheet';
import { SimilarSheet } from '@/features/capture/SimilarSheet';
import { tellIfOverLimit } from '@/features/limits/FreeLimitSheet';
import { documentsFor, findDocumentBySha } from '@/features/capture/documents';
import type { BillMime } from '@/features/capture/native';
import { useSession } from '@/auth/session';
import { remindsUser } from '@/features/family/model';
import { useFamily } from '@/features/family/useFamily';
import { notificationsAllowed } from '@/notifications/native';
import { getReminderSettings } from '@/reminders/settings';
import { markForwarded } from '@/features/forwarding/model';
import {
  Button,
  Card,
  Checkbox,
  Chip,
  ChipRow,
  DateField,
  IconButton,
  SegmentedControl,
  Text,
  TextField,
  toast,
  useLarge,
  useUi,
} from '@/ui';
import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp, Sparkles } from '@/ui/icons';
import { useBringHere } from '@/features/backup/useBringHere';
import { PhotoField } from './ItemPhoto';
import { guessCategory } from './look';
import {
  categories,
  type Category,
  createItem,
  findSimilarItem,
  getItem,
  type ItemDetail,
  type ItemFields,
  saveCoverage,
  type SimilarItem,
  updateItem,
} from './model';
import { type NewPhoto, removeItemPhoto, saveItemPhoto, useItemPhoto } from './photo';
import { useWarrantyDefaults } from './warrantyDefaults';

type Warranty = 12 | 24 | 'custom' | null;

const rupeesText = (paise: number | null) =>
  paise === null
    ? ''
    : `${groupIndian(Math.floor(paise / 100))}${paise % 100 ? `.${String(paise % 100).padStart(2, '0')}` : ''}`;

function Section({ children }: { children: ReactNode }) {
  return <Card className="gap-4">{children}</Card>;
}

type HintKey = keyof BillFields | 'name' | 'model' | 'serial';
type Hints = Partial<Record<HintKey, Confidence>>;

/** Sparkle (read with confidence) or "Please check" (read, not sure) for a field filled from the bill */
function useBillHint(hints: Hints, byVoice: boolean) {
  const { t } = useUi();
  const { palette } = useTheme();
  return (key: HintKey) => {
    const confidence = hints[key];
    if (!confidence) return {};
    if (confidence === 'low') return { warn: t('review.pleaseCheck') };
    return {
      labelAccessory: (
        <View accessible accessibilityLabel={t(byVoice ? 'voice.fromVoice' : 'review.fromBill')}>
          <Sparkles size={18} color={palette.brand600} />
        </View>
      ),
    };
  };
}

/** How many days before the end this phone will remind of a new warranty; none if it won't */
async function reminderDays(end: string, vaultId: string): Promise<number[]> {
  const userId = useSession.getState().session?.user.id ?? null;
  if (!remindsUser(db, userId)({ vault_id: vaultId, remind_user_ids: null })) return [];
  if (!(await notificationsAllowed())) return [];
  const settings = getReminderSettings(db, userId);
  return planReminders(
    end,
    settings.offsets[coverageGroup('warranty')],
    settings,
    localStamp(new Date()),
  )
    .map((p) => p.offset)
    .filter((o) => o > 0);
}

/** After saving: "Saved.", or the return-window nudge for online stores, or the warranty's end */
export async function savedToast(
  t: ReturnType<typeof useUi>['t'],
  language: ReturnType<typeof useUi>['language'],
  store: string,
  warrantyEnd: string | null,
  itemId: string,
  vaultId: string,
): Promise<void> {
  if (isOnlineStore(store)) {
    toast({
      message: t('toast.savedOnline', { store: store.trim() }),
      action: {
        label: t('toast.addReturn'),
        onPress: () =>
          router.push({
            pathname: '/items/[id]/coverage',
            params: { id: itemId, kind: 'return_window' },
          }),
      },
    });
  } else if (warrantyEnd) {
    const date = formatDate(warrantyEnd, language);
    const days = await reminderDays(warrantyEnd, vaultId);
    if (!days.length) return toast({ message: t('toast.savedCovered', { date }) });
    const last = days.at(-1)!;
    toast({
      message: t('toast.savedReminders', {
        count: days.length > 1 ? 2 : last,
        days:
          days.length > 1
            ? t('toast.listEnd', { list: days.slice(0, -1).join(', '), last })
            : String(last),
        date,
      }),
      action: { label: t('toast.change'), onPress: () => router.push('/settings/reminders') },
    });
  } else toast({ message: t('toast.saved') });
}

/** How many things the phone read on the bill were changed before saving (for the usage counts) */
const corrected = (
  { fields }: CaptureDraft,
  saved: Pick<
    ItemFields,
    'store_name' | 'purchase_date' | 'price_paise' | 'brand' | 'model' | 'serial_no'
  >,
) =>
  [
    [fields.store, saved.store_name],
    [fields.date, saved.purchase_date],
    [fields.price ?? fields.total, saved.price_paise],
    [fields.brand, saved.brand],
    [fields.model, saved.model],
    [fields.serial, saved.serial_no],
  ].filter(([read, kept]) => read && (read as { value: unknown }).value !== kept).length;

export function ItemFormScreen({ itemId, draft }: { itemId?: string; draft?: CaptureDraft }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  // Large text: one field to a row
  const large = useLarge();
  const pair = large ? 'gap-4' : 'flex-row gap-3';
  const half = large ? '' : 'flex-1';
  const today = useToday();
  const { personal, writable } = useFamily();
  const defaults = useWarrantyDefaults((s) => s.rows);
  const [toFamily, setToFamily] = useState(false);
  const editing = itemId !== undefined;
  const [existing] = useState<ItemDetail | null>(() =>
    itemId ? getItem(db, itemId, localToday()) : null,
  );
  const start = existing?.item;
  const bill = draft?.fields;
  const said = draft?.said;
  const byVoice = draft?.source === 'voice';
  /** The AI read what the phone couldn't */
  const [filled, setFilled] = useState(false);
  const [hints, setHints] = useState<Hints>(() =>
    Object.fromEntries(
      Object.entries({
        ...bill,
        ...(bill?.price ? { total: bill.price } : {}),
        ...(said?.name ? { name: said.name } : {}),
      }).map(([k, f]) => [k, f.confidence]),
    ),
  );
  const hint = useBillHint(hints, byVoice);
  const [showDuplicate, setShowDuplicate] = useState(!!draft?.duplicate);

  const [name, setName] = useState(start?.name ?? said?.name?.value ?? bill?.name?.value ?? '');
  const [category, setCategory] = useState<Category>(
    start?.category ?? guessCategory(name) ?? 'other',
  );
  const [categoryPicked, setCategoryPicked] = useState(editing);
  const [brand, setBrand] = useState(start?.brand ?? bill?.brand?.value ?? '');
  const [model, setModel] = useState(start?.model ?? bill?.model?.value ?? '');
  const [serial, setSerial] = useState(start?.serial_no ?? bill?.serial?.value ?? '');
  const [store, setStore] = useState(start?.store_name ?? bill?.store?.value ?? '');
  const [room, setRoom] = useState(start?.room ?? said?.room ?? '');
  const [purchaseDate, setPurchaseDate] = useState<string | null>(
    start?.purchase_date ?? bill?.date?.value ?? null,
  );
  const [deliveryDate, setDeliveryDate] = useState<string | null>(
    start?.delivery_date ?? said?.delivery ?? null,
  );
  const [price, setPrice] = useState(
    rupeesText(start?.price_paise ?? (bill?.price ?? bill?.total)?.value ?? null),
  );
  // Said, or promised on the bill itself
  const monthsRead = said?.months ?? bill?.months?.value;
  const [warrantyRead] = useState<Warranty>(
    monthsRead === 12 || monthsRead === 24 ? monthsRead : monthsRead ? 'custom' : null,
  );
  const [warranty, setWarranty] = useState<Warranty>(warrantyRead);
  const [customMonths, setCustomMonths] = useState(String(monthsRead ?? ''));
  const [more, setMore] = useState(true);
  const [errors, setErrors] = useState<{
    name?: string;
    date?: string;
    price?: string;
    months?: string;
    brand?: string;
    store?: string;
  }>({});

  // Undefined: as it was; null: taken away. Saved with the rest.
  const [photo, setPhoto] = useState<NewPhoto | null>();
  const savedPhoto = useItemPhoto(start?.cover_document_id ?? null);
  useBringHere(itemId ?? '');
  const photoUri = photo === undefined ? savedPhoto : (photo?.uri ?? null);
  const [gstin, setGstin] = useState(bill?.gstin?.value ?? null);

  const [similar, setSimilar] = useState<{ fields: ItemFields; match: SimilarItem } | null>(null);

  // Warranties on one part, read on the bill; saved with the item unless unticked
  const [parts, setParts] = useState<{ part: string; months: number; on: boolean }[]>(
    () => bill?.parts?.value.map((p) => ({ ...p, on: true })) ?? [],
  );
  // The other things on the bill: saved as items of their own when ticked
  const [others, setOthers] = useState<(Bought & { on: boolean })[]>(
    () => bill?.things?.value.slice(1).map((b) => ({ ...b, on: false })) ?? [],
  );

  // What the form holds now, for when the AI answers: it must not undo what the user typed meanwhile
  const [atStart] = useState({ name, brand, model, serial, store, purchaseDate, price });
  const latest = useRef(atStart);
  useEffect(() => {
    latest.current = { name, brand, model, serial, store, purchaseDate, price };
  });

  const aiRead = useRef(false);
  // A saved bill the AI can fill gaps from. Not an extra-private one: it never leaves the phone unlocked.
  const [savedBill] = useState(() => {
    if (!start || start.sealed) return null;
    const full = [start.brand, start.model, start.serial_no, start.store_name, start.purchase_date];
    if (full.every(Boolean) && start.price_paise !== null) return null;
    const doc = documentsFor(db, { kind: 'item', id: start.id }).find(
      (d) => d.kind === 'invoice' && d.localUri,
    );
    return doc ? { uri: doc.localUri!, mime: doc.mime_type as BillMime } : null;
  });

  function fillFrom(reading: BillReading) {
    aiRead.current = true;
    const thing = reading.items[0];
    setFilled(true);
    const found: Hints = {};
    const put = <K extends keyof typeof atStart>(
      field: K,
      key: HintKey,
      value: (typeof atStart)[K] | null | undefined,
      confidence: number | undefined,
      set: (v: (typeof atStart)[K]) => void,
    ) => {
      if (!value || latest.current[field] !== atStart[field]) return;
      if (editing && atStart[field]) return; // what was saved stays
      set(value);
      found[key] = (confidence ?? 0) >= SURE ? 'high' : 'low';
    };
    const total = thing?.price_paise
      ? { value: thing.price_paise, confidence: thing.confidence }
      : reading.total_paise;
    put('name', 'name', thing?.name, thing?.confidence, onName);
    put('brand', 'brand', thing?.brand, thing?.confidence, setBrand);
    put('model', 'model', thing?.model, thing?.confidence, setModel);
    put('serial', 'serial', thing?.serial_no, thing?.confidence, setSerial);
    const { store_name: shop, purchase_date: day } = reading;
    if (reading.store_gstin && !start?.store_gstin) setGstin(reading.store_gstin.value);
    put('store', 'store', shop?.value, shop?.confidence, setStore);
    put('purchaseDate', 'date', day?.value, day?.confidence, setPurchaseDate);
    put('price', 'total', total && rupeesText(total.value), total?.confidence, setPrice);
    setHints((h) => ({ ...h, ...found }));
    if (editing) return; // its coverages are listed below, to change there

    const whole = reading.warranty.find((w) => !w.part_name);
    if (whole) {
      setWarranty((now) =>
        now === warrantyRead
          ? whole.months === 12 || whole.months === 24
            ? whole.months
            : 'custom'
          : now,
      );
      setCustomMonths((now) => (!now || now === String(monthsRead) ? String(whole.months) : now));
    }
    const onParts = reading.warranty.flatMap((w) =>
      w.part_name ? [{ part: w.part_name, months: w.months, on: true }] : [],
    );
    if (onParts.length) setParts(onParts);
    if (reading.items.length)
      setOthers((now) =>
        now.some((o) => o.on)
          ? now
          : reading.items.slice(1).map((o) => ({
              name: o.name,
              paise: o.price_paise,
              model: o.model,
              brand: o.brand,
              serial: o.serial_no,
              on: false,
            })),
      );
  }

  const onName = (v: string) => {
    setName(v);
    if (!categoryPicked) setCategory(guessCategory(v) ?? 'other');
  };

  function save(anyway = false) {
    const next: typeof errors = {};
    // What was saved before these rules can still be edited
    if (!isRealName(name) && !(start && name === start.name)) next.name = t('itemForm.nameError');
    if (!purchaseDate && !(start && !start.purchase_date)) next.date = t('itemForm.dateError');
    const paise = price.trim() ? parseRupees(price) : null;
    if (price.trim() && paise === null) next.price = t('itemForm.priceError');
    const months: number | null = warranty === 'custom' ? Number(customMonths) : warranty;
    const monthsOk = months !== null && Number.isInteger(months) && months > 0 && months <= 600;
    if (warranty === 'custom' && !monthsOk) {
      next.months = t('itemForm.monthsError');
    }
    if (brand.trim() && isJunk(brand) && brand !== start?.brand) next.brand = t('common.notReal');
    if (store.trim() && isJunk(store) && store !== start?.store_name)
      next.store = t('common.notReal');
    setErrors(next);
    if (Object.keys(next).length) {
      if (next.brand || next.store || next.months) setMore(true);
      toast({ message: t('itemForm.checkMarked'), problem: true });
      return;
    }

    const extra = parts.filter((p) => p.on);
    const bought = purchaseDate ?? (months || extra.length ? today : null); // a warranty needs a start
    const fields = {
      name,
      category,
      room,
      brand,
      model,
      serial_no: serial,
      store_name: store,
      purchase_date: bought,
      delivery_date: deliveryDate,
      price_paise: paise,
    };
    if (editing && start) {
      updateItem(db, start.id, gstin ? { ...fields, store_gstin: gstin } : fields);
      if (photo) saveItemPhoto(db, start, photo);
      else if (photo === null) removeItemPhoto(db, start);
      doneTap();
      toast({ message: t('toast.saved') });
      goBack();
      return;
    }
    const vault = toFamily && writable ? writable.id : personal;
    if (!vault) return; // the profile and vault haven't synced yet; Save is disabled until they have
    if (draft?.sha && findDocumentBySha(db, vault, draft.sha)) {
      toast({ message: t('capture.alreadyKept') });
      return;
    }
    const match = anyway ? null : findSimilarItem(db, fields);
    if (match) return setSimilar({ fields, match });
    const warrantyEnd = months && bought ? coverageEnd(bought, months) : null;
    let id: string;
    if (draft) {
      id = saveNewItem(
        db,
        draft,
        vault,
        { ...fields, store_gstin: gstin },
        warrantyEnd && bought ? { starts_on: bought, ends_on: warrantyEnd } : null,
      );
      if (draft.forwardedId) markForwarded(draft.forwardedId, 'saved', id);
      useCapture.getState().set(null);
    } else {
      id = createItem(db, vault, fields);
      if (photo) saveItemPhoto(db, { id, vault_id: vault, cover_document_id: null }, photo);
      if (warrantyEnd && bought) {
        saveCoverage(
          db,
          { id, vault_id: vault },
          { kind: 'warranty', starts_on: bought, ends_on: warrantyEnd },
        );
      }
    }
    track('item_created', {
      source: draft?.source ?? 'manual',
      has_document: Boolean(draft?.fileUri),
      category,
    });
    if (draft?.fileUri)
      track('extraction_reviewed', {
        engine: aiRead.current ? 'ai' : 'device',
        fields_corrected_count: corrected(draft, fields),
      });
    for (const p of extra) {
      saveCoverage(
        db,
        { id, vault_id: vault },
        {
          kind: 'part_warranty',
          part_name: p.part,
          starts_on: bought!,
          ends_on: coverageEnd(bought!, p.months),
        },
      );
    }
    let last = id;
    for (const o of others.filter((x) => x.on)) {
      last = createItem(
        db,
        vault,
        {
          name: o.name,
          category: guessCategory(o.name) ?? 'other',
          brand: o.brand ?? null,
          model: o.model,
          serial_no: o.serial ?? null,
          store_name: store,
          store_gstin: gstin,
          purchase_date: bought,
          price_paise: o.paise,
        },
        undefined,
        draft?.source,
      );
      // The bill's file belongs to one item
      saveRow(db, 'items', { id: last, notes: t('review.otherNote', { name: name.trim() }) });
    }
    if (last !== id) dataChanged();
    doneTap();
    if (!tellIfOverLimit(last, t('freeLimit.title'))) {
      void savedToast(t, language, store, warrantyEnd, id, vault);
    }
    router.replace({ pathname: '/items/[id]', params: { id } });
  }

  // The usual warranty, when neither the user nor the bill has said one (FR-ITEM-4). Only offered:
  // filling it in by itself could promise cover that isn't there.
  const usual =
    editing || warranty !== null ? null : suggestWarranty(defaults, { category, brand, name });
  const lengthOf = (months: number) =>
    months % 12
      ? t('review.months', { count: months })
      : t('itemForm.years', { count: months / 12 });

  const vaultReady = editing || personal !== null;
  const title = editing
    ? t('itemForm.editTitle')
    : draft
      ? t('review.title')
      : t('itemForm.addTitle');
  const subtitle = byVoice
    ? t('voice.check')
    : draft
      ? draft.read === 'read' || filled
        ? t('review.readOk')
        : draft.read === 'nothing'
          ? t('review.readNothing')
          : t('review.readSkipped')
      : editing
        ? null
        : t('itemForm.addSubtitle');
  const discard = () => {
    useCapture.getState().set(null);
    goBack();
  };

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
              <Text accessibilityRole="header" variant="title">
                {title}
              </Text>
              {subtitle ? (
                <Text
                  variant="body"
                  tone={draft?.read === 'nothing' && !filled ? 'expired-700' : 'ink-600'}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          {draft && !byVoice ? (
            <BillPreview
              draft={filled && draft.read === 'nothing' ? { ...draft, read: 'read' } : draft}
              onRetake={() => {
                useCapture.getState().set(null);
                goBack();
                void runCapture(draft.source === 'scan' ? 'scan' : 'upload', t);
              }}
            />
          ) : null}
          {draft?.fileUri && !draft.duplicate ? (
            <AiCard file={{ uri: draft.fileUri, mime: draft.mime }} onRead={fillFrom} />
          ) : null}

          {savedBill ? <AiCard file={savedBill} saved onRead={fillFrom} /> : null}

          {draft ? null : (
            <PhotoField
              uri={photoUri}
              coming={photo === undefined && !savedPhoto && !!start?.cover_document_id}
              name={name}
              category={category}
              onChange={(p) => setPhoto(p)}
            />
          )}

          <Section>
            <View>
              <TextField
                label={
                  editing
                    ? t('itemForm.nameEdit')
                    : draft
                      ? t('review.itemName')
                      : t('itemForm.name')
                }
                required
                value={name}
                onChangeText={onName}
                placeholder={draft ? t('review.namePlaceholder') : t('itemForm.namePlaceholder')}
                error={errors.name}
                {...hint('name')}
                autoFocus={!editing && !draft}
                returnKeyType="done"
                maxLength={120}
              />
            </View>
            <View className="gap-2">
              <Text variant="label">{t('items.categoryLabel')}</Text>
              <ChipRow>
                {categories.map((c) => (
                  <Chip
                    key={c}
                    role="radio"
                    label={t(`items.category.${c}`)}
                    selected={category === c}
                    onPress={() => {
                      setCategory(c);
                      setCategoryPicked(true);
                    }}
                  />
                ))}
              </ChipRow>
            </View>
            <View className={pair}>
              <View className={half}>
                <DateField
                  {...hint('date')}
                  required
                  label={t('itemForm.purchaseDate')}
                  error={errors.date}
                  value={purchaseDate}
                  onChange={setPurchaseDate}
                  max={today}
                  placeholder={t('itemForm.pickDate')}
                />
              </View>
              <View className={half}>
                <TextField
                  label={t('itemForm.price')}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="decimal-pad"
                  error={errors.price}
                  placeholder="3,499"
                  {...hint('total')}
                />
              </View>
            </View>
          </Section>

          <Section>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: more }}
              onPress={() => setMore((m) => !m)}
              className="min-h-12 flex-row items-center justify-between"
            >
              <Text variant="title" className="flex-1">
                {t('itemForm.moreDetails')}
              </Text>
              {more ? (
                <ChevronUp size={22} color={palette.ink600} />
              ) : (
                <ChevronDown size={22} color={palette.ink600} />
              )}
            </Pressable>
            {more ? (
              <>
                <View className="gap-4">
                  <View>
                    <TextField
                      label={t('itemForm.brand')}
                      value={brand}
                      onChangeText={setBrand}
                      error={errors.brand}
                      maxLength={60}
                      {...hint('brand')}
                    />
                  </View>
                  <View>
                    <TextField
                      label={t('itemForm.store')}
                      value={store}
                      onChangeText={setStore}
                      error={errors.store}
                      maxLength={80}
                      {...hint('store')}
                    />
                  </View>
                </View>
                {editing || draft ? (
                  <View className={pair}>
                    <View className={half}>
                      <TextField
                        label={t('itemForm.model')}
                        value={model}
                        onChangeText={setModel}
                        autoCapitalize="characters"
                        {...hint('model')}
                      />
                    </View>
                    <View className={half}>
                      <TextField
                        label={t('itemForm.serial')}
                        value={serial}
                        onChangeText={setSerial}
                        autoCapitalize="characters"
                        {...hint('serial')}
                      />
                    </View>
                  </View>
                ) : null}
                {editing || said?.delivery ? (
                  <DateField
                    label={t('itemForm.deliveryDate')}
                    value={deliveryDate}
                    onChange={setDeliveryDate}
                    max={today}
                    placeholder={t('itemForm.pickDate')}
                  />
                ) : null}
                {editing ? null : (
                  <View className="gap-2">
                    <Text variant="label">{t('itemForm.warranty')}</Text>
                    <ChipRow>
                      {([12, 24] as const).map((m) => (
                        <Chip
                          key={m}
                          role="radio"
                          label={t('itemForm.years', { count: m / 12 })}
                          selected={warranty === m}
                          onPress={() => setWarranty(warranty === m ? null : m)}
                        />
                      ))}
                      <Chip
                        role="radio"
                        label={t('itemForm.custom')}
                        selected={warranty === 'custom'}
                        onPress={() => setWarranty(warranty === 'custom' ? null : 'custom')}
                      />
                    </ChipRow>
                    {bill?.months && warranty === warrantyRead ? (
                      <Text variant="caption" tone="ink-600">
                        {t('review.warrantyRead', { length: lengthOf(bill.months.value) })}
                      </Text>
                    ) : null}
                    {usual ? (
                      <View className="items-start gap-2 rounded-md bg-surface-2 p-4">
                        <Text variant="body" tone="ink-600">
                          {usual.brand
                            ? t('itemForm.suggestBrand', {
                                brand: usual.brand,
                                length: lengthOf(usual.months),
                              })
                            : t('itemForm.suggest', { length: lengthOf(usual.months) })}
                        </Text>
                        <Button
                          label={t('itemForm.useSuggested', { length: lengthOf(usual.months) })}
                          variant="tonal"
                          onPress={() => {
                            const { months } = usual;
                            setWarranty(months === 12 || months === 24 ? months : 'custom');
                            setCustomMonths(String(months));
                          }}
                        />
                      </View>
                    ) : null}
                    {warranty === 'custom' ? (
                      <TextField
                        label={t('itemForm.customMonths')}
                        value={customMonths}
                        onChangeText={setCustomMonths}
                        keyboardType="number-pad"
                        error={errors.months}
                        maxLength={3}
                      />
                    ) : null}
                    {parts.length ? (
                      <View>
                        <Text variant="label">{t('review.aiParts')}</Text>
                        {parts.map((p, i) => (
                          <Checkbox
                            key={i}
                            label={t('review.aiPart', {
                              part: p.part,
                              length: lengthOf(p.months),
                            })}
                            checked={p.on}
                            onChange={(on) =>
                              setParts(parts.map((x, n) => (n === i ? { ...x, on } : x)))
                            }
                          />
                        ))}
                      </View>
                    ) : null}
                    {warranty && !purchaseDate && start && !start.purchase_date ? (
                      <Text variant="caption" tone="ink-600">
                        {t('coverageForm.fromPurchase', { date: formatDate(today, language) })}
                      </Text>
                    ) : null}
                  </View>
                )}
                <TextField
                  label={t('itemForm.room')}
                  value={room}
                  onChangeText={setRoom}
                  maxLength={30}
                  placeholder={t('itemForm.roomPlaceholder')}
                />
              </>
            ) : null}
          </Section>

          {!editing && others.length ? (
            <Section>
              <View className="gap-1">
                <Text variant="title">{t('review.others', { count: others.length })}</Text>
                <Text variant="body" tone="ink-600">
                  {t('review.othersBody')}
                </Text>
              </View>
              <View>
                {others.map((o, i) => (
                  <Checkbox
                    key={i}
                    label={o.paise ? `${o.name}, ₹${rupeesText(o.paise)}` : o.name}
                    checked={o.on}
                    onChange={(on) => setOthers(others.map((x, n) => (n === i ? { ...x, on } : x)))}
                  />
                ))}
              </View>
            </Section>
          ) : null}
          {editing && existing ? (
            <Section>
              <Text variant="title">{t('itemForm.coverages')}</Text>
              {existing.coverages.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/items/[id]/coverage',
                      params: { id: existing.item.id, coverageId: c.id },
                    })
                  }
                  className="min-h-12 flex-row items-center justify-between gap-3"
                >
                  <View className="flex-1 py-1">
                    <Text variant="body">
                      {c.kind === 'part_warranty' && c.part_name
                        ? t('itemDetail.part', { part: c.part_name })
                        : t(`coverageKind.${c.kind}`)}
                    </Text>
                    <Text variant="caption" tone="ink-600" tabular>
                      {t('coverage.coveredUntil', { date: formatDate(c.ends_on, language) })}
                    </Text>
                  </View>
                  <ChevronRight size={20} color={palette.ink600} />
                </Pressable>
              ))}
              <Button
                label={`+ ${t('itemForm.addCoverage')}`}
                variant="tonal"
                onPress={() =>
                  router.push({
                    pathname: '/items/[id]/coverage',
                    params: { id: existing.item.id },
                  })
                }
              />
            </Section>
          ) : null}
          {!editing && writable ? (
            <Card className="gap-3">
              <Text variant="label">{t('family.vault')}</Text>
              <SegmentedControl<'me' | 'family'>
                label={t('family.vault')}
                value={toFamily ? 'family' : 'me'}
                onChange={(v) => setToFamily(v === 'family')}
                options={[
                  { value: 'me', label: t('family.me') },
                  { value: 'family', label: writable.name },
                ]}
              />
              <Text variant="body" tone="ink-600">
                {toFamily
                  ? t('family.allSee', { count: writable.members.length })
                  : t('family.personalHint')}
              </Text>
            </Card>
          ) : null}
        </ScrollView>

        <View className="flex-row gap-3 border-t border-line px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button
              label={t('common.cancel')}
              variant="secondary"
              block
              onPress={draft ? discard : () => goBack()}
            />
          </View>
          <View className="flex-1">
            <Button label={t('common.save')} block onPress={() => save()} disabled={!vaultReady} />
          </View>
        </View>
      </KeyboardAvoidingView>
      {similar ? (
        <SimilarSheet
          fields={similar.fields}
          similar={similar.match}
          onClose={() => setSimilar(null)}
          onSave={() => {
            setSimilar(null);
            save(true);
          }}
          onOpen={() => {
            const { id } = similar.match.item;
            setSimilar(null);
            // The new bill is thrown away: it is the one already saved
            if (draft?.forwardedId) markForwarded(draft.forwardedId, 'saved', id);
            useCapture.getState().set(null);
            router.replace({ pathname: '/items/[id]', params: { id } });
          }}
          onDiscard={() => {
            setSimilar(null);
            if (draft?.forwardedId) markForwarded(draft.forwardedId, 'discarded');
            discard();
          }}
        />
      ) : null}
      {draft?.duplicate && showDuplicate ? (
        <DuplicateSheet
          duplicate={draft.duplicate}
          onOpen={() => {
            const id = draft.duplicate?.itemId;
            setShowDuplicate(false);
            if (draft.forwardedId) markForwarded(draft.forwardedId, 'saved', id);
            useCapture.getState().set(null);
            if (id) router.replace({ pathname: '/items/[id]', params: { id } });
          }}
          onDiscard={() => {
            setShowDuplicate(false);
            if (draft.forwardedId) markForwarded(draft.forwardedId, 'discarded');
            discard();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
