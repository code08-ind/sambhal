'use client';
import { Check, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import { formatDate } from '@sambhal/shared';
import { type Centre, centreState, inIndia } from './numbers';
import {
  Ask,
  box,
  card,
  Chip,
  dark,
  Heading,
  Labelled,
  light,
  Pills,
  Problem,
  Refused,
  SearchBox,
  td,
  th,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

type Show = 'check' | 'checked' | 'all';

export function ServiceNumbers() {
  const { t, lang } = usePanel();
  const n = t.numbers;
  const { data, failed, reload } = useAsk<Centre[]>('admin_centres');
  const [show, setShow] = useState<Show>('check');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const today = inIndia(new Date())[0];

  const fresh = (c: Centre) => centreState(c, today) === 'fresh';
  const all = data ?? [];
  const checked = all.filter(fresh).length;
  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (c) =>
      (show === 'all' || fresh(c) === (show === 'checked')) &&
      [c.brand, c.city, c.name].some((x) => x?.toLowerCase().includes(q)),
  );
  const chosen = open === 'new' ? null : (all.find((c) => c.id === open) ?? null);
  return (
    <>
      <Heading title={t.views.numbers} about={n.about}>
        <button type="button" className={dark} onClick={() => setOpen('new')}>
          {n.add}
        </button>
      </Heading>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills
          label={t.views.numbers}
          value={show}
          onChange={setShow}
          options={[
            ['check', `${n.toCheck} ${all.length - checked}`],
            ['checked', `${n.checked} ${checked}`],
            ['all', `${n.all} ${all.length}`],
          ]}
        />
        <SearchBox label={n.search} value={query} onChange={setQuery} />
      </div>
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data ? (
        <div
          className={`grid items-start gap-4 ${open === 'new' || chosen ? 'xl:grid-cols-[minmax(0,1fr)_360px]' : ''}`}
        >
          <section className={`${card} relative order-2 overflow-x-auto xl:order-1`}>
            {rows.length ? (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    {[n.brand, n.place, n.phone, n.whatsapp, n.when].map((x, i) => (
                      <th key={i} className={`${th} ${i ? '' : 'pl-2'}`}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((c) => (
                    <tr key={c.id} className={c.id === open ? 'bg-covered-50' : ''}>
                      <td className="pl-2 pr-4">
                        <button
                          type="button"
                          aria-pressed={c.id === open}
                          onClick={() => setOpen(c.id)}
                          className="min-h-12 text-left text-body-l font-semibold"
                        >
                          {c.brand}
                        </button>
                      </td>
                      <td className={`${td} min-w-44`}>
                        {c.city ? [c.city, c.name].filter(Boolean).join(', ') : n.allIndia}
                      </td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>
                        {c.phone ?? n.none}
                      </td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>
                        {c.whatsapp ?? n.none}
                      </td>
                      <td className={td}>
                        <Checked c={c} today={today} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-body text-ink-600">{n.empty}</p>
            )}
          </section>
          {open === 'new' || chosen ? (
            <Edit
              key={open}
              c={chosen}
              onClose={() => setOpen(null)}
              onSaved={async (id) => {
                await reload();
                setOpen(id);
              }}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );

  function Checked({ c, today: d }: { c: Centre; today: string }) {
    const is = centreState(c, d);
    if (is === 'never' || !c.verified_at) return <Chip tone="amber">{n.notYet}</Chip>;
    return (
      <span className="flex flex-col items-start gap-1">
        <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums text-ink-600">
          {is === 'fresh' ? <Check size={14} className="text-covered-600" aria-hidden /> : null}
          {formatDate(c.verified_at, lang)}
        </span>
        {is === 'old' ? <Chip tone="amber">{n.checkAgain}</Chip> : null}
      </span>
    );
  }
}

function Edit({
  c,
  onClose,
  onSaved,
}: {
  c: Centre | null;
  onClose: () => void;
  onSaved: (id: number | null) => Promise<void>;
}) {
  const { t, call, say } = usePanel();
  const n = t.numbers;
  const [v, setV] = useState({
    brand: c?.brand ?? '',
    phone: c?.phone ?? '',
    whatsapp: c?.whatsapp ?? '',
    url: c?.url ?? '',
    city: c?.city ?? '',
    name: c?.name ?? '',
    address: c?.address ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const save = async (checked: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const id = await call<number>('admin_centre_save', {
        id: c?.id ?? null,
        ...v,
        whatsapp: v.whatsapp.replace(/\D/g, ''),
        checked,
      });
      say(t.saved);
      await onSaved(id);
    } catch (e) {
      const code = e instanceof Refused ? e.code : '';
      setError(code === '23505' ? n.double : /^(23514|22023)$/.test(code) ? n.bad : t.failed);
    }
    setBusy(false);
  };
  const field = (k: keyof typeof v, label: string, type = 'text', max = 300) => (
    <Labelled id={`centre-${k}`} label={label}>
      <input
        id={`centre-${k}`}
        type={type}
        maxLength={max}
        value={v[k]}
        onChange={(e) => setV({ ...v, [k]: e.target.value })}
        className={box}
      />
    </Labelled>
  );
  return (
    <form
      noValidate
      aria-labelledby="centre-title"
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      className="order-1 flex flex-col gap-4 rounded-lg border border-line bg-surface p-6 xl:order-2"
    >
      <h2 id="centre-title" className="break-words text-headline font-semibold">
        {c?.brand ?? n.add}
      </h2>
      {field('brand', n.brand, 'text', 80)}
      {field('phone', n.phone, 'tel', 20)}
      {field('whatsapp', n.whatsapp, 'tel', 20)}
      {field('url', n.web, 'url')}
      {/^https:\/\//.test(v.url) ? (
        <a
          href={v.url}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-2 self-start text-label font-semibold text-brand-700"
        >
          <ExternalLink size={16} aria-hidden />
          {n.open}
        </a>
      ) : null}
      {field('city', n.city, 'text', 80)}
      {v.city.trim() || v.name ? field('name', n.name, 'text', 120) : null}
      {v.city.trim() || v.address ? field('address', n.address) : null}
      <p className="rounded-md bg-surface-2 p-3 text-label text-ink-600">{n.tip}</p>
      {error ? <Problem>{error}</Problem> : null}
      <button type="button" disabled={busy} className={dark} onClick={() => void save(true)}>
        {n.checkedToday}
      </button>
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={`${light} flex-1`}>
          {t.save}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => (c ? setDeleting(true) : onClose())}
          className={`min-h-11 px-3 text-label font-semibold ${c ? 'text-expired-700' : 'text-ink-600'}`}
        >
          {c ? t.delete : t.cancel}
        </button>
      </div>
      {deleting && c ? (
        <Ask
          title={fill(n.deleteAsk, { brand: c.brand })}
          body={n.deleteBody}
          yes={t.delete}
          danger
          onClose={() => setDeleting(false)}
          onYes={async () => {
            await call('admin_centre_delete', { id: c.id });
            await onSaved(null);
          }}
        />
      ) : null}
    </form>
  );
}
