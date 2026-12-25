'use client';
import { ArrowLeft, Copy, ImageIcon, Mail } from 'lucide-react';
import { ticketNumber } from '@sambhal/shared';
import { useState } from 'react';
import { fill } from '@/text';
import { dayOf, timeOf } from './numbers';
import {
  box,
  card,
  Chip,
  dark,
  Heading,
  Labelled,
  light,
  PAGE,
  Pager,
  Pills,
  plain,
  Problem,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

interface Message {
  id: string;
  kind: string;
  message: string;
  reply_email: string | null;
  app_version: string | null;
  platform: string | null;
  os_version: string | null;
  device_model: string | null;
  language: string | null;
  has_screenshot: boolean;
  created_at: string;
  done_at: string | null;
  note: string;
  total: number;
}
type Show = 'new' | 'problems' | 'ideas' | 'done';

function KindChip({ kind }: { kind: string }) {
  const { t } = usePanel();
  return kind === 'idea' ? (
    <Chip tone="green">{t.feedback.idea}</Chip>
  ) : (
    <Chip tone="red">{t.feedback.problem}</Chip>
  );
}

export function Feedback() {
  const { t, lang } = usePanel();
  const f = t.feedback;
  const [show, setShow] = useState<Show>('new');
  const [skip, setSkip] = useState(0);
  const { data, failed, reload } = useAsk<Message[]>('admin_feedback', { show, skip });
  // undefined: they haven't chosen, so the first one is open beside the list
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const chosen = data?.find((m) => m.id === openId);
  const open = chosen ?? (openId === undefined ? data?.[0] : undefined);
  const total = data?.[0]?.total ?? 0;
  const go = (n: number) => {
    setSkip(n);
    setOpenId(undefined);
  };
  return (
    <>
      <Heading title={t.views.feedback} />
      <Pills
        label={t.views.feedback}
        value={show}
        onChange={(v) => {
          setShow(v);
          go(0);
        }}
        options={(['new', 'problems', 'ideas', 'done'] as const).map((v) => [
          v,
          v === show && total ? `${f[v]} ${total}` : f[v],
        ])}
      />
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data?.length === 0 ? <p className="text-body text-ink-600">{f.empty}</p> : null}
      {data?.length ? (
        <div className="grid items-start gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
          {/* On a small screen, one or the other */}
          <div className={`flex-col gap-4 xl:flex ${chosen ? 'hidden' : 'flex'}`}>
            <ul className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-2">
              {data.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={m.id === open?.id}
                    onClick={() => setOpenId(m.id)}
                    className={`flex w-full flex-col gap-1 rounded-md p-3 text-left ${m.id === open?.id ? 'bg-covered-50' : ''}`}
                  >
                    <KindChip kind={m.kind} />
                    <span className="line-clamp-2 break-words text-body-l font-semibold">
                      {m.message}
                    </span>
                    <span className="text-label tabular-nums text-ink-600">
                      {dayOf(m.created_at, lang)}, {timeOf(m.created_at, lang)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {total > PAGE ? <Pager skip={skip} total={total} onSkip={go} /> : null}
          </div>
          <div className={`flex-col gap-2 xl:flex ${chosen ? 'flex' : 'hidden'}`}>
            <button
              type="button"
              onClick={() => setOpenId(undefined)}
              className={`${plain} flex items-center gap-2 self-start xl:hidden`}
            >
              <ArrowLeft size={16} aria-hidden />
              {t.views.feedback}
            </button>
            {open ? (
              <Detail
                key={open.id}
                m={open}
                onSaved={async () => {
                  await reload();
                }}
                onMoved={async () => {
                  setOpenId(undefined);
                  // The last one of a later page: that page is gone now
                  if (data.length === 1 && skip > 0) setSkip(skip - PAGE);
                  else await reload();
                }}
              />
            ) : (
              <p className={`${card} text-body text-ink-600`}>{f.pick}</p>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

function Detail({
  m,
  onSaved,
  onMoved,
}: {
  m: Message;
  onSaved: () => Promise<void>;
  onMoved: () => Promise<void>;
}) {
  const { t, lang, call, db, say } = usePanel();
  const f = t.feedback;
  const [note, setNote] = useState(m.note);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [picture, setPicture] = useState<string | 'none' | null>(null);
  const done = m.done_at !== null;

  const save = async (to: boolean) => {
    setBusy(true);
    setFailed(false);
    try {
      await call('admin_feedback_save', { id: m.id, done: to, note });
      say(t.saved);
      await (to === done ? onSaved() : onMoved());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  const facts = [
    ticketNumber(m.id),
    m.app_version ? fill(f.app, { version: m.app_version }) : null,
    [m.platform === 'ios' ? 'iOS' : m.platform === 'android' ? 'Android' : m.platform, m.os_version]
      .filter(Boolean)
      .join(' '),
    m.device_model,
    m.language === 'hi' ? f.hi : m.language === 'en' ? f.en : null,
  ].filter(Boolean);
  return (
    <article className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center gap-3">
        <KindChip kind={m.kind} />
        <span className="text-label tabular-nums text-ink-600">
          {dayOf(m.created_at, lang)}, {timeOf(m.created_at, lang)}
        </span>
      </div>
      <p className="max-w-prose whitespace-pre-wrap break-words text-body-l">{m.message}</p>
      {facts.length ? (
        <ul className="grid grid-cols-2 gap-3 rounded-md bg-surface-2 p-4 text-label">
          {facts.map((x) => (
            <li key={x} className="break-words">
              {x}
            </li>
          ))}
        </ul>
      ) : null}
      {m.has_screenshot && picture && picture !== 'none' ? (
        <a href={picture} target="_blank" rel="noreferrer" className="self-start">
          <img
            src={picture}
            alt={f.picture}
            onError={() => setPicture('none')}
            className="max-h-80 rounded-sm border border-line"
          />
        </a>
      ) : m.has_screenshot ? (
        <div className="flex flex-col items-start gap-2">
          {/* Asked for, not shown at once: it may have somebody's bill in it */}
          <button
            type="button"
            className={light}
            onClick={() => {
              void db.functions
                .invoke<{ url: string }>(`feedback-screenshot?id=${m.id}`, { method: 'GET' })
                .then((r) => setPicture(r.data?.url ?? 'none'))
                .catch(() => setPicture('none'));
            }}
          >
            <ImageIcon size={16} aria-hidden />
            {f.picture}
          </button>
          {picture === 'none' ? <Problem>{f.noPicture}</Problem> : null}
        </div>
      ) : null}
      {m.reply_email ? (
        <p className="flex flex-wrap items-center gap-2 text-label">
          <span className="text-ink-600">{f.replyTo}</span>
          <span className="break-all font-semibold">{m.reply_email}</span>
          <button
            type="button"
            aria-label={f.copy}
            onClick={() =>
              void navigator.clipboard
                .writeText(m.reply_email ?? '')
                .then(() => say(f.copied))
                .catch(() => say(t.failed))
            }
            className="flex h-11 w-11 items-center justify-center text-ink-600"
          >
            <Copy size={16} aria-hidden />
          </button>
        </p>
      ) : null}
      <Labelled id="note" label={f.note}>
        <textarea
          id="note"
          rows={2}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={box}
        />
      </Labelled>
      {failed ? <Problem>{t.failed}</Problem> : null}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} className={dark} onClick={() => void save(!done)}>
          {done ? f.reopen : f.markDone}
        </button>
        {note.trim() !== m.note ? (
          <button type="button" disabled={busy} className={light} onClick={() => void save(done)}>
            {f.saveNote}
          </button>
        ) : null}
        {m.reply_email ? (
          <a
            href={`mailto:${encodeURIComponent(m.reply_email)}?subject=${encodeURIComponent(`${f.subject} (${ticketNumber(m.id)})`)}`}
            className={light}
          >
            <Mail size={16} aria-hidden />
            {f.reply}
          </a>
        ) : null}
      </div>
    </article>
  );
}
