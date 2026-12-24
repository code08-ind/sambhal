// One item: its coverages, details and documents (the right side of Designs/Web - Items; FR-WEB-2)
import { coverageTitle, formatDate, formatMoney, inactiveLabel, timeLeft } from '@sambhal/shared';
import { Pencil, Wrench, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { secondary } from '@/components/form';
import { text } from '@/text';
import type { Item } from './data';
import { BillPicker } from './BillPicker';
import { Documents } from './Documents';
import { type FileProblem, useFileUrls } from './files';
import { Bars, StatusChip, type Ui } from './parts';

export function ItemPanel({
  item,
  ui,
  onClose,
  onEdit,
  onClaim,
  db,
  sending,
  onSend,
}: {
  item: Item;
  ui: Ui;
  onClose: () => void;
  onEdit: () => void;
  onClaim: () => void;
  /** Null until there is file storage */
  db: SupabaseClient | null;
  /** How sending a bill for this item goes */
  sending: 'busy' | FileProblem | null;
  onSend: (file: File) => void;
}) {
  const { t, lang } = ui;
  const d = text[lang].dash;
  const cover = item.documents.find(
    (x) => x.id === item.cover_document_id && x.upload_state === 'uploaded',
  );
  const photo = useFileUrls(db, cover ? [cover.id] : [])[cover?.id ?? ''];
  const ended = (c: { ends_on: string; status: string }) =>
    t(c.status === 'expired' ? 'itemDetail.endedOn' : 'coverage.coveredUntil', {
      date: formatDate(c.ends_on, lang),
    });
  const others = item.coverages.filter((c) => c !== item.lead);
  const facts = [
    [t('itemForm.brand'), item.brand],
    [t('itemForm.model'), item.model],
    [t('itemForm.serial'), item.serial_no],
    [t('itemForm.store'), item.store_name],
    [t('itemForm.purchaseDate'), item.purchase_date && formatDate(item.purchase_date, lang)],
    [t('itemForm.deliveryDate'), item.delivery_date && formatDate(item.delivery_date, lang)],
    [t('itemDetail.price'), item.price_paise === null ? null : formatMoney(item.price_paise)],
    [t('itemForm.room'), item.room],
    [t('items.categoryLabel'), t(`items.category.${item.category}`)],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <section
      aria-labelledby="item-title"
      className="flex flex-col gap-5 p-6"
      onKeyDown={(e) => {
        // Not when it closes a question on top of the panel
        if (e.key === 'Escape' && !(e.target as Element).closest('dialog,[role=dialog]')) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id="item-title"
          tabIndex={-1}
          className="text-[28px] font-semibold leading-tight outline-none [overflow-wrap:anywhere]"
        >
          {item.name}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={d.close}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-surface-2"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <div>
        {item.inactive ? (
          <span className="text-label font-semibold text-ink-600">{inactiveLabel(item, t)}</span>
        ) : (
          <StatusChip lead={item.lead} t={t} />
        )}
      </div>

      {photo ? (
        <img src={photo} alt="" className="h-48 w-full rounded-md bg-surface-2 object-cover" />
      ) : null}

      {item.lead ? (
        <div className="flex flex-col gap-3 rounded-md bg-surface-2 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-body font-semibold">{coverageTitle(item.lead, t)}</h3>
            {item.lead.status === 'expired' ? null : (
              <p className="text-headline font-semibold tabular-nums">
                {item.lead.daysLeft} {t('itemDetail.days', { count: item.lead.daysLeft })}
              </p>
            )}
          </div>
          <Bars coverage={item.lead} count={20} ui={ui} />
          <p className="text-label text-ink-600">{ended(item.lead)}</p>
        </div>
      ) : (
        <p className="rounded-md bg-surface-2 p-4 text-body">{t('itemDetail.noCoverageTitle')}</p>
      )}
      {others.map((c) => (
        <div key={c.id} className="flex flex-col gap-1 rounded-md bg-surface-2 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-body font-semibold">{coverageTitle(c, t)}</h3>
            <p className="shrink-0 text-label font-semibold">
              {c.status === 'expired' ? t('status.expired') : timeLeft(c.daysLeft, t)}
            </p>
          </div>
          <p className="text-label text-ink-600">{ended(c)}</p>
        </div>
      ))}

      <dl className="flex flex-col">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line py-2 text-body">
            <dt className="shrink-0 text-ink-600">{k}</dt>
            <dd className="text-right [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>

      {item.services.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-label font-semibold text-ink-600">{t('service.title')}</h3>
          <ul className="flex flex-col gap-2">
            {item.services.map((s) => (
              <li key={s.id} className="flex flex-col gap-1 rounded-sm bg-surface-2 px-4 py-3">
                <div className="flex justify-between gap-3 text-body font-semibold">
                  <span className="[overflow-wrap:anywhere]">{s.summary}</span>
                  {s.cost_paise === null ? null : <span>{formatMoney(s.cost_paise)}</span>}
                </div>
                <p className="text-label text-ink-600 [overflow-wrap:anywhere]">
                  {[
                    formatDate(s.happened_on, lang),
                    s.provider,
                    s.under_warranty ? t('service.underWarranty') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {s.note ? <p className="text-label [overflow-wrap:anywhere]">{s.note}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Documents documents={item.documents.filter((x) => x !== cover)} db={db} ui={ui} />
      {db && item.canEdit ? (
        <BillPicker
          lang={lang}
          file={null}
          onPick={(f) => f && onSend(f)}
          busy={sending === 'busy'}
        />
      ) : null}
      {sending && sending !== 'busy' ? (
        <p role="alert" className="text-body text-expired-700">
          {d.fileErrors[sending]}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onClaim}
          className="flex min-h-12 items-center justify-center gap-2 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary"
        >
          <Wrench size={18} aria-hidden />
          {d.claimKit}
        </button>
        {item.canEdit ? (
          <button type="button" onClick={onEdit} className={secondary}>
            <Pencil size={18} aria-hidden />
            {d.edit}
          </button>
        ) : (
          <p className="text-label text-ink-600">{d.viewOnly}</p>
        )}
      </div>
    </section>
  );
}
