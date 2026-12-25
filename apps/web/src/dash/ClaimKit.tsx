// The claim kit on a computer (FR-WEB-4): the item's facts and a message to the brand. The browser
// makes the PDF ("Save as PDF" in its print window), which gets Hindi right without a PDF library.
import {
  brandOf,
  claimCoverageOf,
  claimMessage,
  coverageTitle,
  kitPaper,
  localToday,
  makerOf,
  paperInside,
  warrantyLeft,
} from '@sambhal/shared';
import { Check, Copy, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Field, input, secondary } from '@/components/form';
import type { Lang } from '@/site';
import { text } from '@/text';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Item, kitsUsedUp } from './data';
import { planStatus } from './plan';
import { Documents } from './Documents';
import { useFileUrls } from './files';
import type { Ui } from './parts';
import { type PageWords, translator } from './words';

export function ClaimKit({
  item,
  customer,
  words,
  db,
  account,
  onPlans,
  ui,
}: {
  item: Item;
  /** Who signs it */
  customer: { name: string | null; phone: string | null; email: string | null };
  words: PageWords['claim'];
  /** Null until there is file storage */
  db: SupabaseClient | null;
  /** Whose plan decides whether there are kits left */
  account: { db: SupabaseClient; userId: string };
  onPlans: () => void;
  ui: Ui;
}) {
  const { t, lang } = ui;
  const d = text[lang].dash;
  const [over, setOver] = useState(false);
  useEffect(() => {
    let here = true;
    // Not known, for example offline: the kit stays open
    void Promise.all([planStatus(account.db), kitsUsedUp(account.db, account.userId)]).then(
      ([now, used]) => here && setOver(now?.plan === 'free' && used),
    );
    return () => {
      here = false;
    };
  }, [account.db, account.userId]);
  const [fault, setFault] = useState('');
  const [language, setLanguage] = useState<Lang>(lang); // what the brand reads
  const [copied, setCopied] = useState(false);
  // Photos of papers are printed with the kit; a browser can't put a PDF inside another, so those are
  // offered to open and send along
  const papers = item.documents.filter(
    (x) => x.id !== item.cover_document_id && x.upload_state === 'uploaded',
  );
  const pictures = papers.filter((x) => x.mime_type !== 'application/pdf');
  const urls = useFileUrls(
    db,
    pictures.map((x) => x.id),
  );
  const [left, setLeft] = useState<string[]>([]);
  const say = useMemo(() => translator(words[language], language), [words, language]);
  const { coverage, live } = claimCoverageOf(item.coverages);
  const facts = {
    brand: brandOf(item),
    name: item.name,
    model: item.model,
    serial: item.serial_no,
    boughtOn: item.purchase_date,
    store: item.store_name,
    coveredUntil: live && coverage ? coverage.ends_on : null,
    fault,
  };
  const message = claimMessage(facts, language, say);

  const today = localToday();
  const paper = kitPaper(
    facts,
    {
      customer,
      maker: makerOf(item),
      pricePaise: item.price_paise,
      warranty:
        live && coverage
          ? {
              kind: coverageTitle(coverage, say),
              from: coverage.starts_on,
              left: warrantyLeft(coverage, today, say, true),
            }
          : null,
      attached: papers.filter((x) => !left.includes(x.id)).map((x) => say(`docs.kind.${x.kind}`)),
      reference: `${today.slice(2).replaceAll('-', '')}-${item.id.slice(-4).toUpperCase()}`,
      today,
    },
    message,
    language,
    say,
  );

  function print() {
    // Browsers name the PDF after the page's title
    const title = document.title;
    document.title = `${paper.title} - ${item.name}`;
    window.addEventListener('afterprint', () => (document.title = title), { once: true });
    window.print();
  }

  if (over)
    return (
      <div className="flex max-w-xl flex-col items-start gap-4 rounded-lg border border-line bg-surface p-6">
        <p className="text-body">{d.kitsOver}</p>
        <button type="button" onClick={onPlans} className={secondary}>
          {d.seePlans}
        </button>
      </div>
    );
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2 print:block">
      <div className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-6 print:hidden">
        {live ? null : (
          <p className="rounded-md bg-expiring-50 p-4 text-body text-expiring-700">
            {d.notCovered}
          </p>
        )}
        <Field id="fault" label={t('claim.describe')}>
          <textarea
            id="fault"
            rows={3}
            maxLength={500}
            value={fault}
            onChange={(e) => {
              setFault(e.target.value);
              setCopied(false);
            }}
            placeholder={t('claim.describeHint')}
            className={`${input} py-3`}
          />
        </Field>
        <Field id="message-language" label={t('claim.messageLang')}>
          <select
            id="message-language"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value as Lang);
              setCopied(false);
            }}
            className={input}
          >
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
          </select>
        </Field>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={print}
            className="flex min-h-12 items-center gap-2 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary"
          >
            <Printer size={18} aria-hidden />
            {d.print}
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(message).then(
                () => setCopied(true),
                () => undefined, // not allowed: the message can still be selected by hand
              );
            }}
            className={secondary}
          >
            {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
            <span aria-live="polite">{copied ? t('claim.copied') : d.copyMessage}</span>
          </button>
        </div>
        <p className="text-label text-ink-600">{db ? d.printHintFiles : d.printHint}</p>
        {db && pictures.length ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-label font-semibold">{t('claim.docsToSend')}</legend>
            {pictures.map((x) => (
              <label key={x.id} className="flex min-h-11 items-center gap-3 text-body">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={!left.includes(x.id)}
                  onChange={(e) =>
                    setLeft(e.target.checked ? left.filter((i) => i !== x.id) : [...left, x.id])
                  }
                />
                {t(`docs.kind.${x.kind}`)}
              </label>
            ))}
          </fieldset>
        ) : null}
        {db ? (
          <Documents documents={papers.filter((x) => !pictures.includes(x))} db={db} ui={ui} />
        ) : null}
      </div>

      <article
        lang={language}
        className="flex flex-col gap-5 rounded-lg border border-line bg-white print:border-0"
      >
        {/* The app's own document. Everything typed in it is escaped by kitPaper. */}
        <div
          className="overflow-x-auto [overflow-wrap:anywhere]"
          dangerouslySetInnerHTML={{ __html: paperInside(paper, say) }}
        />
        {pictures
          .filter((x) => urls[x.id] && !left.includes(x.id))
          .map((x) => (
            <img
              key={x.id}
              src={urls[x.id]}
              alt={say(`docs.kind.${x.kind}`)}
              className="mx-auto max-h-[1000px] max-w-full print:break-before-page"
            />
          ))}
      </article>
    </div>
  );
}
