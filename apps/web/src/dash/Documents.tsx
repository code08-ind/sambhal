// An item's papers, with a button to open the ones that are in the storage (Designs/Web - Items)
import type { SupabaseClient } from '@supabase/supabase-js';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { text } from '@/text';
import type { DocumentRow } from './data';
import { fileUrls } from './files';
import type { Ui } from './parts';

export function Documents({
  documents,
  db,
  ui: { t, lang },
}: {
  documents: DocumentRow[];
  /** Null until there is file storage */
  db: SupabaseClient | null;
  ui: Ui;
}) {
  const d = text[lang].dash;
  const [failed, setFailed] = useState(false);
  if (!documents.length) return null;

  async function open(id: string) {
    setFailed(false);
    // Opened at once, while the click still counts, or the browser blocks it as a pop-up
    const tab = window.open('', '_blank');
    const url = await fileUrls(db!, [id]).then(
      (u) => u[id],
      () => undefined,
    );
    if (!url) {
      tab?.close();
      setFailed(true);
    } else if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else window.location.assign(url);
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-semibold text-ink-600">{t('docs.title')}</h3>
      <ul className="flex flex-col gap-2">
        {documents.map((doc) => {
          const Icon = doc.mime_type === 'application/pdf' ? FileText : ImageIcon;
          const kind = t(`docs.kind.${doc.kind}`);
          return (
            <li
              key={doc.id}
              className="flex min-h-14 items-center gap-3 rounded-sm bg-surface-2 px-4 py-2 text-body"
            >
              <Icon size={18} aria-hidden className="shrink-0 text-ink-600" />
              <span className="min-w-0 flex-1">
                {kind}
                {db && doc.upload_state !== 'uploaded' ? (
                  <span className="block text-caption text-ink-600">{d.notHere}</span>
                ) : null}
              </span>
              {db && doc.upload_state === 'uploaded' ? (
                <button
                  type="button"
                  onClick={() => void open(doc.id)}
                  aria-label={`${d.openFile}: ${kind}`}
                  className="min-h-11 rounded-pill border border-line bg-surface px-4 text-label font-semibold"
                >
                  {d.openFile}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {failed ? (
        <p role="alert" className="text-label text-expired-700">
          {d.fileErrors.open}
        </p>
      ) : null}
      {db ? null : <p className="text-label text-ink-600">{d.files}</p>}
    </div>
  );
}
