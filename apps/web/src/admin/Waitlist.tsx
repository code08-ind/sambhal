'use client';
import { groupIndian } from '@sambhal/shared';
import { Download, Info } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import { csv, dayOf, inIndia } from './numbers';
import {
  Ask,
  card,
  dark,
  Heading,
  PAGE,
  Pager,
  Problem,
  td,
  th,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

interface Person {
  email: string;
  language: string;
  created_at: string;
  total: number;
}

export function Waitlist() {
  const { t, lang, call } = usePanel();
  const w = t.waitlist;
  const [skip, setSkip] = useState(0);
  const { data, failed, reload } = useAsk<Person[]>('admin_waitlist', { skip });
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const total = data?.[0]?.total ?? 0;
  const language = (l: string) => (l === 'hi' ? t.feedback.hi : t.feedback.en);

  const download = async () => {
    setBusy(true);
    setWrong(false);
    try {
      const all = await call<Omit<Person, 'total'>[]>('admin_waitlist_download');
      const rows = all.map((p) => [p.email, p.language, inIndia(p.created_at)[0]]);
      // The mark at the start tells Excel it is UTF-8
      const file = new Blob([`\uFEFF${csv([['email', 'language', 'joined'], ...rows])}`], {
        type: 'text/csv',
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = `waitlist-${inIndia(new Date())[0]}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch {
      setWrong(true);
    }
    setBusy(false);
  };
  return (
    <>
      <Heading
        title={t.views.waitlist}
        about={
          data
            ? fill(total === 1 ? w.count.one : w.count.other, { count: groupIndian(total) })
            : undefined
        }
      >
        <button
          type="button"
          className={dark}
          disabled={busy || !total}
          onClick={() => void download()}
        >
          <Download size={16} aria-hidden />
          {w.download}
        </button>
      </Heading>
      {wrong ? <Problem>{t.failed}</Problem> : null}
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data ? (
        <section className={`${card} relative flex flex-col gap-4 overflow-x-auto`}>
          {data.length ? (
            <table className="w-full sm:min-w-[560px]">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>{w.email}</th>
                  <th className={`${th} max-sm:hidden`}>{w.language}</th>
                  <th className={th}>{w.joined}</th>
                  <th className={th}>
                    <span className="sr-only">{w.remove}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((p) => (
                  <tr key={p.email}>
                    <td className={`${td} break-all`}>{p.email}</td>
                    <td className={`${td} max-sm:hidden`}>{language(p.language)}</td>
                    <td className={`${td} whitespace-nowrap tabular-nums text-ink-600`}>
                      {dayOf(p.created_at, lang)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        aria-label={`${w.remove}: ${p.email}`}
                        onClick={() => setRemoving(p.email)}
                        className="min-h-11 text-label font-semibold text-ink-600"
                      >
                        {w.remove}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-body text-ink-600">{w.empty}</p>
          )}
          {total > PAGE ? <Pager skip={skip} total={total} onSkip={setSkip} /> : null}
        </section>
      ) : null}
      <p className="flex items-start gap-3 rounded-lg border border-line p-5 text-body text-ink-600">
        <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
        {w.info}
      </p>
      {removing ? (
        <Ask
          title={fill(w.removeAsk, { email: removing })}
          body={w.removeBody}
          yes={w.remove}
          danger
          onClose={() => setRemoving(null)}
          onYes={async () => {
            await call('admin_waitlist_remove', { email: removing });
            if (data?.length === 1 && skip > 0) setSkip(skip - PAGE);
            else await reload();
          }}
        />
      ) : null}
    </>
  );
}
