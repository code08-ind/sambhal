'use client';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import {
  Ask,
  box,
  card,
  dark,
  Heading,
  light,
  plain,
  Problem,
  Refused,
  SearchBox,
  td,
  th,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

interface Warranty {
  id: number;
  category: string;
  brand: string | null;
  part_name: string | null;
  months: number;
  source_note: string | null;
}

export function Warranties() {
  const { t, call } = usePanel();
  const w = t.warranties;
  const { data, failed, reload } = useAsk<Warranty[]>('admin_warranties');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Warranty | null>(null);
  const kind = (c: string) => w.kinds[c as keyof typeof w.kinds] ?? c;
  const q = query.trim().toLowerCase();
  const rows = (data ?? []).filter((r) =>
    [kind(r.category), r.brand, r.part_name].some((x) => x?.toLowerCase().includes(q)),
  );
  const close = () => setEditing(null);
  const saved = async () => {
    await reload();
    close();
  };
  return (
    <>
      <Heading title={t.views.warranties} about={w.about}>
        <button type="button" className={dark} onClick={() => setEditing('new')}>
          {w.add}
        </button>
      </Heading>
      <SearchBox label={w.search} value={query} onChange={setQuery} />
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data ? (
        <section className={`${card} relative overflow-x-auto`}>
          <table className="w-full sm:min-w-[720px]">
            <thead>
              <tr className="border-b border-line">
                {[w.kind, w.brand, w.part, w.months, w.source].map((x) => (
                  <th key={x} className={`${th} ${x === w.source ? 'max-sm:hidden' : ''}`}>
                    {x}
                  </th>
                ))}
                <th className={th}>
                  <span className="sr-only">{w.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {editing === 'new' ? <EditRow r={null} onClose={close} onSaved={saved} /> : null}
              {rows.map((r) =>
                r.id === editing ? (
                  <EditRow
                    key={r.id}
                    r={r}
                    onClose={close}
                    onSaved={saved}
                    onDelete={() => setDeleting(r)}
                  />
                ) : (
                  <tr key={r.id}>
                    <td className={td}>{kind(r.category)}</td>
                    <td className={td}>{r.brand ?? w.any}</td>
                    <td className={td}>{r.part_name ?? w.whole}</td>
                    <td className={`${td} tabular-nums`}>{r.months}</td>
                    <td className={`${td} break-words text-ink-600 max-sm:hidden`}>
                      {r.source_note}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        aria-label={`${w.edit}: ${[kind(r.category), r.brand, r.part_name].filter(Boolean).join(', ')}`}
                        onClick={() => setEditing(r.id)}
                        className="inline-flex h-11 w-11 items-center justify-center text-ink-600"
                      >
                        <Pencil size={16} aria-hidden />
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {rows.length === 0 && editing !== 'new' ? (
            <p className="pt-4 text-body text-ink-600">{w.empty}</p>
          ) : null}
        </section>
      ) : null}
      {deleting ? (
        <Ask
          title={w.deleteAsk}
          body={w.deleteBody}
          yes={t.delete}
          danger
          onClose={() => setDeleting(null)}
          onYes={async () => {
            await call('admin_warranty_delete', { id: deleting.id });
            await saved();
          }}
        />
      ) : null}
    </>
  );
}

function EditRow({
  r,
  onClose,
  onSaved,
  onDelete,
}: {
  r: Warranty | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDelete?: () => void;
}) {
  const { t, call, say } = usePanel();
  const w = t.warranties;
  const [v, setV] = useState({
    category: r?.category ?? 'appliance',
    brand: r?.brand ?? '',
    part_name: r?.part_name ?? '',
    months: String(r?.months ?? 12),
    source_note: r?.source_note ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const months = Number(v.months);
    if (!Number.isInteger(months) || months < 1 || months > 240) return setError(w.bad);
    setBusy(true);
    setError(null);
    try {
      await call('admin_warranty_save', { id: r?.id ?? null, ...v, months });
      say(t.saved);
      await onSaved();
    } catch (e) {
      const code = e instanceof Refused ? e.code : '';
      setError(code === '23505' ? w.double : code === '23514' ? w.bad : t.failed);
      setBusy(false);
    }
  };
  const cell = (k: 'brand' | 'part_name' | 'months' | 'source_note', label: string, hint = '') => (
    <label className="flex flex-col gap-1">
      <span className="text-caption text-ink-600">{label}</span>
      <input
        aria-label={label}
        placeholder={hint}
        inputMode={k === 'months' ? 'numeric' : undefined}
        maxLength={k === 'months' ? 3 : 200}
        value={v[k]}
        onChange={(e) => setV({ ...v, [k]: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !busy) void save();
          if (e.key === 'Escape') onClose();
        }}
        className={`${box} ${'w-full min-w-0'}`}
      />
    </label>
  );
  return (
    <>
      <tr>
        <td colSpan={6} className="py-3">
          <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr_80px_1.6fr]">
            <label className="flex flex-col gap-1">
              <span className="text-caption text-ink-600">{w.kind}</span>
              <select
                aria-label={w.kind}
                autoFocus
                value={v.category}
                onChange={(e) => setV({ ...v, category: e.target.value })}
                className={`${box} w-full min-w-0`}
              >
                {Object.entries(w.kinds).map(([k, words]) => (
                  <option key={k} value={k}>
                    {words}
                  </option>
                ))}
              </select>
            </label>
            {cell('brand', w.brand, w.any)}
            {cell('part_name', w.part, w.whole)}
            {cell('months', w.months)}
            {cell('source_note', w.source)}
          </div>
        </td>
      </tr>
      <tr className="!border-t-0">
        <td colSpan={6} className="pb-3">
          <div className="flex flex-wrap items-center justify-end gap-3">
            {error ? <Problem>{error}</Problem> : null}
            {onDelete ? (
              <button
                type="button"
                disabled={busy}
                onClick={onDelete}
                className={`${light} text-expired-700`}
              >
                {t.delete}
              </button>
            ) : null}
            <button type="button" className={plain} onClick={onClose}>
              {t.cancel}
            </button>
            <button type="button" disabled={busy} className={dark} onClick={() => void save()}>
              {t.save}
            </button>
          </div>
        </td>
      </tr>
    </>
  );
}
