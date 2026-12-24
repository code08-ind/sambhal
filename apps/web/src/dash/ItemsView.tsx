// The items table with search and filters (Designs/Web - Items; FR-WEB-2)
import {
  applyFilters,
  categories,
  formatDate,
  inactiveLabel,
  type ItemFilters,
  noFilters,
  roomsInUse,
} from '@sambhal/shared';
import { useState } from 'react';
import { fill, text } from '@/text';
import { type Item, matches } from './data';
import { Bars, ItemIcon, StatusChip, type Ui } from './parts';

function Pick({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** The first one means "no filter" */
  options: [string, string][];
}) {
  const on = value !== options[0]![0];
  return (
    <label
      className={`flex min-h-11 max-w-full items-center gap-1 rounded-pill border bg-surface pl-4 pr-0.5 text-label ${on ? 'border-brand-600' : 'border-line'}`}
    >
      <span className="font-semibold">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 min-w-0 rounded-pill bg-surface pr-2 text-ink-600"
      >
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Table({
  items,
  openId,
  onOpen,
  hasFamily,
  caption,
  ui,
}: {
  items: Item[];
  openId: string | null;
  onOpen: (id: string) => void;
  hasFamily: boolean;
  caption: string;
  ui: Ui;
}) {
  const { t, lang } = ui;
  const d = text[lang].dash;
  // Its own column, or under the name on a phone
  const status = (i: (typeof items)[number]) =>
    i.inactive ? (
      <span className="text-caption font-semibold text-ink-600">{inactiveLabel(i, t)}</span>
    ) : (
      <StatusChip lead={i.lead} t={t} />
    );
  // With an item open there is less room: fewer columns until the window is very wide
  const wide = openId ? 'hidden 2xl:table-cell' : 'hidden lg:table-cell';
  const medium = openId ? 'hidden xl:table-cell' : 'hidden md:table-cell';
  const store = openId ? wide : medium;
  const th = 'px-4 py-3 text-left text-caption font-semibold text-ink-600';
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-1 dark:shadow-none">
      <table className="w-full border-collapse text-body">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th className={th}>{d.item}</th>
            <th className={`${th} ${store}`}>{t('itemDetail.store')}</th>
            <th className={`${th} ${wide}`}>{t('itemDetail.bought')}</th>
            <th className={`${th} ${medium}`}>{d.coverage}</th>
            <th className={`${th} hidden sm:table-cell`}>{t('items.status')}</th>
            {hasFamily ? <th className={`${th} ${wide}`}>{t('family.vault')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            // The button in the first cell is the way in for keyboards; the row is a bigger target
            <tr
              key={i.id}
              onClick={() => onOpen(i.id)}
              className={`cursor-pointer border-t border-line ${i.id === openId ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
            >
              <td className="px-4 py-2">
                <div className="flex items-center gap-3">
                  <ItemIcon name={i.name} category={i.category} />
                  <button
                    type="button"
                    aria-current={i.id === openId ? 'true' : undefined}
                    className="min-h-11 break-words text-left font-semibold [overflow-wrap:anywhere]"
                  >
                    {i.name}
                  </button>
                </div>
                <div className="pb-1 pl-[52px] sm:hidden">{status(i)}</div>
              </td>
              <td className={`min-w-32 px-4 py-2 [overflow-wrap:anywhere] ${store}`}>
                {i.store_name ?? '–'}
              </td>
              <td className={`whitespace-nowrap px-4 py-2 text-ink-600 ${wide}`}>
                {i.purchase_date ? formatDate(i.purchase_date, lang) : '–'}
              </td>
              <td className={`px-4 py-2 ${medium}`}>
                {i.lead ? <Bars coverage={i.lead} count={10} ui={ui} /> : '–'}
              </td>
              <td className="hidden px-4 py-2 sm:table-cell">{status(i)}</td>
              {hasFamily ? (
                <td className={`px-4 py-2 text-ink-600 ${wide}`}>
                  {t(i.shared ? 'family.title' : 'family.me')}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ItemsView({
  items,
  query,
  openId,
  onOpen,
  hasFamily,
  ui,
}: {
  items: Item[];
  query: string;
  openId: string | null;
  onOpen: (id: string) => void;
  hasFamily: boolean;
  ui: Ui;
}) {
  const { t, lang } = ui;
  const d = text[lang].dash;
  const [f, setF] = useState<ItemFilters>(noFilters);
  const set = (change: Partial<ItemFilters>) => setF({ ...f, ...change });
  const q = query.trim();
  const found = applyFilters(q ? items.filter((i) => matches(i, q)) : items, f);
  const active = found.filter((i) => !i.inactive);
  const inactive = found.filter((i) => i.inactive);
  const rooms = roomsInUse(items);
  const everything: [string, string] = ['all', t('items.all')];
  const table = { openId, onOpen, hasFamily, ui };

  if (!items.length) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-8 text-center">
        <h2 className="text-headline font-semibold">{d.nothingYet}</h2>
        <p className="text-body text-ink-600">{d.nothingYetBody}</p>
      </div>
    );
  }
  return (
    <>
      <div className="flex items-center gap-2 max-sm:-mx-5 max-sm:overflow-x-auto max-sm:px-5 sm:flex-wrap max-sm:[&>*]:shrink-0">
        <Pick
          label={t('items.status')}
          value={f.status}
          onChange={(v) => set({ status: v as ItemFilters['status'] })}
          options={[
            everything,
            ...(['covered', 'expiring', 'expired'] as const).map((s): [string, string] => [
              s,
              t(`status.${s}`),
            ]),
          ]}
        />
        <Pick
          label={t('items.categoryLabel')}
          value={f.categories[0] ?? 'all'}
          onChange={(v) =>
            set({ categories: v === 'all' ? [] : [v as ItemFilters['categories'][number]] })
          }
          options={[
            everything,
            ...categories.map((c): [string, string] => [c, t(`items.category.${c}`)]),
          ]}
        />
        {rooms.length ? (
          <Pick
            label={t('items.room')}
            // A room can be called anything, "all" too
            value={f.rooms[0] ? `r:${f.rooms[0]}` : 'all'}
            onChange={(v) => set({ rooms: v === 'all' ? [] : [v.slice(2)] })}
            options={[everything, ...rooms.map((r): [string, string] => [`r:${r}`, r])]}
          />
        ) : null}
        {hasFamily ? (
          <Pick
            label={t('family.vault')}
            value={f.vault}
            onChange={(v) => set({ vault: v as ItemFilters['vault'] })}
            options={[
              ['both', t('items.all')],
              ['me', t('family.me')],
              ['family', t('family.title')],
            ]}
          />
        ) : null}
        <Pick
          label={t('items.sortBy')}
          value={f.sort}
          onChange={(v) => set({ sort: v as ItemFilters['sort'] })}
          options={[
            ['expiry', t('items.sortExpiry')],
            ['recent', t('items.sortRecent')],
            ['price', t('items.sortPrice')],
          ]}
        />
        <p role="status" className="ml-auto text-label text-ink-600">
          {active.length === 1 ? d.countOne : fill(d.count, { n: String(active.length) })}
        </p>
      </div>
      {active.length ? (
        <Table items={active} caption={t('items.title')} {...table} />
      ) : !inactive.length ? (
        <p className="rounded-lg border border-line bg-surface p-8 text-center text-body text-ink-600">
          {d.noMatch}
        </p>
      ) : null}
      {inactive.length ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-label font-semibold text-ink-600">
            {fill(d.inactive, { n: String(inactive.length) })}
          </summary>
          <Table items={inactive} caption={t('items.inactiveSection')} {...table} />
        </details>
      ) : null}
    </>
  );
}
