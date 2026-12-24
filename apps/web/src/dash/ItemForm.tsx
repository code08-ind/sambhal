// Add or edit an item by typing, with its bill (Designs/Web - Add item; FR-WEB-3). Until there is file
// storage (R2) the form says to add the bill in the app.
import {
  categories,
  coverageEnd,
  coverageNow,
  coverageTitle,
  formatDate,
  formatMoney,
  guessCategory,
  type ItemCategory,
  isJunk,
  isRealName,
  parseRupees,
  similarItem,
  suggestWarranty,
  type WarrantyDefault,
} from '@sambhal/shared';
import { Bell } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Field, input, primary, secondary } from '@/components/form';
import { fill, text } from '@/text';
import type { Change, Item, SaveProblem, Vault } from './data';
import { DRAFT } from './keys';
import { BillPicker } from './BillPicker';
import { Bars, ItemIcon, StatusChip, type Ui } from './parts';

/** What is typed but not saved, kept in this tab so changing the language or reloading doesn't lose it */

type Warranty = 12 | 24 | 'custom' | null;
const FIELDS = [
  'name',
  'category',
  'room',
  'brand',
  'model',
  'serial_no',
  'store_name',
  'purchase_date',
  'delivery_date',
  'price_paise',
] as const;

const plain = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? '' : formatMoney(paise).replace('₹', '');

interface Draft {
  item: string | null;
  v: Record<string, string>;
  picked: ItemCategory | null;
  vaultId: string;
  warranty: Warranty;
}

/** The kept draft, if it is for this item (null: a new one) */
function readDraft(item: string | null): Draft | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null;
    return d?.item === item ? d : null;
  } catch {
    return null;
  }
}

export function ItemForm({
  item,
  items,
  vaults,
  defaults,
  onSave,
  onDone,
  onCancel,
  onOpen,
  withFiles,
  ui,
}: {
  /** Null to add a new one */
  item: Item | null;
  items: Item[];
  /** The ones this person can add to */
  vaults: Vault[];
  defaults: WarrantyDefault[];
  onSave: (changes: Change[]) => Promise<SaveProblem | null>;
  /** With the bill chosen for it, to be sent now that the item is saved */
  onDone: (id: string, bill: File | null, vaultId: string) => void;
  onCancel: () => void;
  onOpen: (id: string) => void;
  /** Can bills be uploaded? */
  withFiles: boolean;
  ui: Ui;
}) {
  const { t, lang, today } = ui;
  const d = text[lang].dash;
  // Made once, so pressing Save again after a lost answer doesn't add a second copy
  const [ids] = useState(() => ({
    item: item?.id ?? crypto.randomUUID(),
    coverage: crypto.randomUUID(),
  }));
  // What the form started from: the list behind it may refresh meanwhile
  const [start] = useState(item);
  const [kept] = useState(() => readDraft(item?.id ?? null));
  const [v, setV] = useState({
    name: start?.name ?? '',
    room: start?.room ?? '',
    brand: start?.brand ?? '',
    model: start?.model ?? '',
    serial_no: start?.serial_no ?? '',
    store_name: start?.store_name ?? '',
    purchase_date: start?.purchase_date ?? '',
    delivery_date: start?.delivery_date ?? '',
    price: plain(start?.price_paise),
    months: '',
    ...kept?.v,
  });
  const [picked, setPicked] = useState<ItemCategory | null>(
    kept?.picked ?? start?.category ?? null,
  );
  const category = picked ?? guessCategory(v.name) ?? 'other';
  const [vaultId, setVaultId] = useState(
    start?.vault_id ?? vaults.find((x) => x.id === kept?.vaultId)?.id ?? vaults[0]?.id ?? '',
  );
  const [warranty, setWarranty] = useState<Warranty>(kept?.warranty ?? null);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof v, string>>>({});
  const [similar, setSimilar] = useState<Item | null>(null);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const [bill, setBill] = useState<File | null>(null);

  useEffect(() => {
    window.sessionStorage.setItem(
      DRAFT,
      JSON.stringify({ item: start?.id ?? null, v, picked, vaultId, warranty } satisfies Draft),
    );
  }, [start, v, picked, vaultId, warranty]);
  // Leaving the form inside the dashboard (saved, cancelled, Back) drops it; leaving the page doesn't
  useEffect(() => () => window.sessionStorage.removeItem(DRAFT), []);

  const canSetWarranty = !start?.coverages.length;
  const typedMonths = /^\d{1,3}$/.test(v.months.trim()) ? Number(v.months) : 0;
  const months = warranty === 'custom' ? typedMonths : (warranty ?? 0);
  const monthsOk = months > 0 && months <= 600;
  // A date the app once took (it has no oldest) must not stop other changes to the thing
  const okDate = (s: string) =>
    !s ||
    s === start?.purchase_date ||
    s === start?.delivery_date ||
    (s >= '1900-01-01' && s <= today);
  const bought = v.purchase_date || (warranty ? today : ''); // a warranty needs a start
  const ends = warranty && monthsOk && okDate(bought) ? coverageEnd(bought, months) : null;
  const paise = v.price.trim() ? parseRupees(v.price) : null;

  // Offered, never filled in by itself (FR-ITEM-4)
  const usual =
    canSetWarranty && warranty === null
      ? suggestWarranty(defaults, { category, brand: v.brand, name: v.name })
      : null;
  const usualLength = usual
    ? usual.months % 12
      ? t('review.months', { count: usual.months })
      : t('itemForm.years', { count: usual.months / 12 })
    : '';

  const put = (change: Partial<typeof v>) => {
    setV({ ...v, ...change });
    setSimilar(null); // the question was about the old values
  };

  async function save(e: FormEvent, anyway = false) {
    e.preventDefault();
    if (busy) return;
    const wrong: typeof errors = {};
    // The same rules as in the app; what was saved before them can still be edited
    if (!isRealName(v.name) && !(start && v.name === start.name))
      wrong.name = t('itemForm.nameError');
    if (!v.purchase_date && !(start && !start.purchase_date))
      wrong.purchase_date = t('itemForm.dateError');
    if (v.brand.trim() && isJunk(v.brand) && v.brand !== start?.brand)
      wrong.brand = t('common.notReal');
    if (v.store_name.trim() && isJunk(v.store_name) && v.store_name !== start?.store_name)
      wrong.store_name = t('common.notReal');
    if (v.price.trim() && paise === null) wrong.price = t('itemForm.priceError');
    if (!okDate(v.purchase_date)) wrong.purchase_date = d.dateError;
    if (!okDate(v.delivery_date)) wrong.delivery_date = d.dateError;
    if (warranty === 'custom' && !monthsOk) wrong.months = t('itemForm.monthsError');
    setErrors(wrong);
    setProblem(null);
    const first = Object.keys(wrong)[0];
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    const tidy = (s: string) => s.trim() || null;
    const fields = {
      name: v.name.trim(),
      category,
      room: tidy(v.room),
      brand: tidy(v.brand),
      model: tidy(v.model),
      serial_no: tidy(v.serial_no),
      store_name: tidy(v.store_name),
      purchase_date: bought || null,
      delivery_date: v.delivery_date || null,
      price_paise: paise,
    };
    const match = start || anyway ? null : similarItem(items, fields);
    // Not the one a half-finished save just made
    if (match && match.item.id !== ids.item) return setSimilar(match.item);

    const changes: Change[] = [];
    if (start) {
      const changed = FIELDS.filter((k) => fields[k] !== start[k]);
      if (changed.length) {
        changes.push({
          table: 'items',
          row: { id: ids.item, ...Object.fromEntries(changed.map((k) => [k, fields[k]])) },
        });
      }
    } else {
      changes.push({
        table: 'items',
        row: { id: ids.item, vault_id: vaultId, source: 'manual', status: 'active', ...fields },
      });
    }
    if (ends) {
      changes.push({
        table: 'coverages',
        row: {
          id: ids.coverage,
          vault_id: vaultId,
          item_id: ids.item,
          kind: 'warranty',
          starts_on: bought,
          ends_on: ends,
        },
      });
    }
    if (changes.length) {
      setBusy(true);
      const failed = await onSave(changes).catch((): SaveProblem => 'failed');
      setBusy(false);
      if (failed) return setProblem(failed);
    }
    onDone(ids.item, bill, vaultId);
  }

  const box = (key: keyof typeof v, label: string, more: Record<string, unknown> = {}) => (
    <Field id={`f-${key}`} label={label} error={errors[key]}>
      <input
        id={`f-${key}`}
        maxLength={200}
        value={v[key]}
        onChange={(e) => put({ [key]: e.target.value })}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `f-${key}-error` : undefined}
        className={input}
        {...more}
      />
    </Field>
  );
  const pair = (a: ReactNode, b: ReactNode) => (
    <div className="grid gap-5 sm:grid-cols-2">
      {a}
      {b}
    </div>
  );
  const choose = (m: Exclude<Warranty, null>, label: string) => (
    <button
      key={m}
      type="button"
      aria-pressed={warranty === m}
      onClick={() => setWarranty(warranty === m ? null : m)}
      className={`min-h-11 rounded-pill px-5 text-label font-semibold ${warranty === m ? 'bg-primary text-on-primary' : 'border border-line bg-surface-2'}`}
    >
      {label}
    </button>
  );
  const preview = ends
    ? {
        ...coverageNow({ kind: 'warranty', starts_on: bought, ends_on: ends }, today),
        id: '',
        item_id: '',
        part_name: null,
      }
    : (start?.lead ?? null);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <form
        onSubmit={(e) => void save(e)}
        noValidate
        className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-6"
      >
        {start ? null : withFiles ? (
          <BillPicker lang={lang} file={bill} onPick={setBill} />
        ) : (
          <p className="rounded-md bg-surface-2 p-4 text-label text-ink-600">{d.billInApp}</p>
        )}
        {box('name', `${t('itemForm.name')} *`, {
          maxLength: 120,
          required: true,
          placeholder: t('itemForm.namePlaceholder'),
        })}
        {pair(
          <Field id="f-category" label={t('items.categoryLabel')}>
            <select
              id="f-category"
              value={category}
              onChange={(e) => setPicked(e.target.value as ItemCategory)}
              className={input}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {t(`items.category.${c}`)}
                </option>
              ))}
            </select>
          </Field>,
          box('room', t('itemForm.room'), { placeholder: t('itemForm.roomPlaceholder') }),
        )}
        {pair(box('brand', t('itemForm.brand')), box('store_name', t('itemForm.store')))}
        {pair(box('model', t('itemForm.model')), box('serial_no', t('itemForm.serial')))}
        {pair(
          box(
            'purchase_date',
            `${t('itemForm.purchaseDate')}${start && !start.purchase_date ? '' : ' *'}`,
            { type: 'date', max: today },
          ),
          box('delivery_date', t('itemForm.deliveryDate'), { type: 'date', max: today }),
        )}
        {pair(
          box('price', t('itemForm.price'), { inputMode: 'decimal', placeholder: '3,499' }),
          !start && vaults.length > 1 ? (
            <Field id="f-vault" label={t('family.vault')}>
              <select
                id="f-vault"
                value={vaultId}
                onChange={(e) => setVaultId(e.target.value)}
                className={input}
              >
                {vaults.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.kind === 'family' ? x.name : t('family.me')}
                  </option>
                ))}
              </select>
            </Field>
          ) : null,
        )}

        {canSetWarranty ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="pb-2 text-label font-semibold">{t('itemForm.warranty')}</legend>
            <div className="flex flex-wrap gap-2">
              {choose(12, t('itemForm.years', { count: 1 }))}
              {choose(24, t('itemForm.years', { count: 2 }))}
              {choose('custom', t('itemForm.custom'))}
            </div>
            {usual ? (
              <div className="flex flex-col items-start gap-1 rounded-md bg-surface-2 px-4 py-3 text-label text-ink-600">
                {usual.brand
                  ? t('itemForm.suggestBrand', { brand: usual.brand, length: usualLength })
                  : t('itemForm.suggest', { length: usualLength })}
                <button
                  type="button"
                  onClick={() => {
                    const { months: m } = usual;
                    setWarranty(m === 12 || m === 24 ? m : 'custom');
                    put({ months: String(m) });
                  }}
                  className="min-h-11 font-semibold text-brand-700 underline"
                >
                  {t('itemForm.useSuggested', { length: usualLength })}
                </button>
              </div>
            ) : null}
            {warranty === 'custom'
              ? box('months', t('itemForm.customMonths'), { inputMode: 'numeric', maxLength: 3 })
              : null}
            <p role="status" className="text-label font-semibold text-covered-600">
              {ends ? t('coverage.coveredUntil', { date: formatDate(ends, lang) }) : null}
            </p>
            {warranty && !v.purchase_date ? (
              <p className="text-label text-ink-600">
                {fill(d.boughtToday, { date: formatDate(today, lang) })}
              </p>
            ) : null}
          </fieldset>
        ) : (
          <div className="flex flex-col gap-1 rounded-md bg-surface-2 p-4">
            <h2 className="text-label font-semibold">{t('itemForm.coverages')}</h2>
            <ul className="text-body">
              {start?.coverages.map((c) => (
                <li key={c.id}>
                  {coverageTitle(c, t)} · {formatDate(c.ends_on, lang)}
                </li>
              ))}
            </ul>
            <p className="text-label text-ink-600">{d.coveragesInApp}</p>
          </div>
        )}

        {similar ? (
          <div role="alert" className="flex flex-col gap-3 rounded-md bg-expiring-50 p-4">
            <p className="text-body text-expiring-700">{fill(d.similar, { name: similar.name })}</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpen(similar.id)}
                className="min-h-11 text-label font-semibold underline"
              >
                {d.openSaved}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => void save(e, true)}
                className="min-h-11 text-label font-semibold underline"
              >
                {d.saveAnyway}
              </button>
            </div>
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-body text-expired-700">
            {d.saveErrors[problem]}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5">
          <button type="button" onClick={onCancel} className={secondary}>
            {t('common.cancel')}
          </button>
          <button type="submit" disabled={busy || !vaultId} className={primary}>
            {start ? d.saveChanges : d.save}
          </button>
        </div>
      </form>

      <aside className="flex flex-col gap-4">
        <div className="hidden flex-col gap-4 rounded-lg border border-line bg-surface p-5 xl:flex">
          <h2 className="text-caption font-semibold text-ink-600">{d.preview}</h2>
          <div className="flex items-center gap-3">
            <ItemIcon name={v.name} category={category} />
            <div className="min-w-0">
              <p className="font-semibold [overflow-wrap:anywhere]">{v.name.trim() || '…'}</p>
              <p className="text-caption text-ink-600">
                {[v.store_name.trim(), bought && okDate(bought) ? formatDate(bought, lang) : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
          {preview ? <Bars coverage={preview} count={10} ui={ui} /> : null}
          <div className="flex items-center justify-between gap-3">
            <StatusChip lead={preview} t={t} />
            <span className="text-label font-semibold">
              {paise === null ? null : formatMoney(paise)}
            </span>
          </div>
        </div>
        <div className="flex gap-3 rounded-lg bg-brand-50 p-5">
          <Bell size={20} aria-hidden className="mt-0.5 shrink-0 text-brand-700" />
          <div>
            <h2 className="text-body font-semibold">{d.remindersTitle}</h2>
            <p className="text-label text-ink-600">{d.remindersBody}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
