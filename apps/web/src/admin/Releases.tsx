'use client';
import { useCallback, useEffect, useState } from 'react';
import { fill } from '@/text';
import { dayOf } from './numbers';
import { Ask, box, dark, Heading, Labelled, Problem, Refused, usePanel, Waiting } from './parts';

interface Release {
  platform: 'android' | 'ios';
  latest_version: string;
  min_supported_version: string;
  notes_en: string | null;
  notes_hi: string | null;
  store_url: string | null;
  released_at: string;
}

export function Releases() {
  const { t, db } = usePanel();
  const [rows, setRows] = useState<Release[] | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useCallback(async () => {
    const { data, error } = await db.from('app_releases').select('*');
    setFailed(!!error);
    if (!error) setRows(data as Release[]);
  }, [db]);
  useEffect(() => void Promise.resolve().then(read), [read]);
  return (
    <>
      <Heading title={t.views.releases} about={t.releases.about} />
      {!rows || failed ? <Waiting failed={failed} reload={read} /> : null}
      {rows ? (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {(['android', 'ios'] as const).map((p) => (
            <Form
              key={p}
              platform={p}
              was={rows.find((r) => r.platform === p) ?? null}
              onSaved={read}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

function Form({
  platform,
  was,
  onSaved,
}: {
  platform: 'android' | 'ios';
  was: Release | null;
  onSaved: () => Promise<void>;
}) {
  const { t, lang, call, say } = usePanel();
  const r = t.releases;
  const [v, setV] = useState({
    latest: was?.latest_version ?? '',
    oldest: was?.min_supported_version ?? '',
    notes_en: was?.notes_en ?? '',
    notes_hi: was?.notes_hi ?? '',
    store_url: was?.store_url ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // How many phones a new oldest version would stop, while they are asked about it
  const [stops, setStops] = useState<number | null>(null);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV({ ...v, [k]: e.target.value });
  const clean = { ...v, latest: v.latest.trim(), oldest: v.oldest.trim() };

  const id = (k: string) => `${platform}-${k}`;
  const save = async () => {
    await call('admin_release_save', { platform, ...clean });
    await onSaved();
    say(t.saved);
    // The button was off while saving, which drops the focus to the page
    setTimeout(() => document.getElementById(id('save'))?.focus());
  };
  const why = (e: unknown) =>
    e instanceof Refused && e.message === 'bad_version'
      ? r.badVersion
      : e instanceof Refused && e.message === 'bad_link'
        ? r.badLink
        : t.failed;
  const submit = async () => {
    setError(null);
    const three = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
    if (!three.test(clean.latest) || !three.test(clean.oldest)) return setError(r.badVersion);
    if (clean.store_url.trim() && !/^https:\/\//.test(clean.store_url.trim()))
      return setError(r.badLink);
    setBusy(true);
    try {
      if (clean.oldest !== was?.min_supported_version)
        setStops(await call<number>('admin_older_phones', { platform, version: clean.oldest }));
      else await save();
    } catch (e) {
      setError(why(e));
    }
    setBusy(false);
  };
  return (
    <form
      noValidate
      aria-labelledby={id('title')}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6"
    >
      <h2 id={id('title')} className="text-headline font-semibold">
        {r[platform]}
      </h2>
      <Labelled id={id('latest')} label={r.latest}>
        <input
          id={id('latest')}
          value={v.latest}
          onChange={set('latest')}
          maxLength={20}
          className={box}
        />
      </Labelled>
      <Labelled id={id('oldest')} label={r.oldest} hint={r.oldestHint}>
        <input
          id={id('oldest')}
          aria-describedby={`${id('oldest')}-hint`}
          value={v.oldest}
          onChange={set('oldest')}
          maxLength={20}
          className={box}
        />
      </Labelled>
      <Labelled id={id('en')} label={r.notesEn}>
        <textarea
          id={id('en')}
          rows={2}
          value={v.notes_en}
          onChange={set('notes_en')}
          className={box}
        />
      </Labelled>
      <Labelled id={id('hi')} label={r.notesHi}>
        <textarea
          id={id('hi')}
          lang="hi"
          rows={2}
          value={v.notes_hi}
          onChange={set('notes_hi')}
          className={box}
        />
      </Labelled>
      <Labelled id={id('store')} label={r.store}>
        <input
          id={id('store')}
          type="url"
          value={v.store_url}
          onChange={set('store_url')}
          className={box}
        />
      </Labelled>
      {error ? <Problem>{error}</Problem> : null}
      <div className="flex items-center justify-between gap-3">
        <span className="text-label text-ink-600">
          {was ? fill(r.released, { date: dayOf(was.released_at, lang) }) : r.nothing}
        </span>
        <button
          id={id('save')}
          type="submit"
          disabled={busy || !clean.latest || !clean.oldest}
          className={dark}
        >
          {t.save}
        </button>
      </div>
      {stops !== null ? (
        <Ask
          title={fill(r.ask, { version: clean.oldest })}
          body={fill(stops === 1 ? r.askBody.one : r.askBody.other, { count: String(stops) })}
          yes={t.save}
          onClose={() => setStops(null)}
          onYes={() =>
            save().catch((e: unknown) => {
              // A refusal the dialog can't explain goes under the form
              if (e instanceof Refused && e.message.startsWith('bad_')) setError(why(e));
              else throw e;
            })
          }
        />
      ) : null}
    </form>
  );
}
