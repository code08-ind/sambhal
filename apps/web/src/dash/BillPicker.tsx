// "Drop the bill here, or choose a file" (Designs/Web - Add item)
import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Lang } from '@/site';
import { fill, text } from '@/text';
import { ACCEPT, fileProblem, type FileProblem } from './files';

export function BillPicker({
  lang,
  file,
  onPick,
  busy = false,
}: {
  lang: Lang;
  file: File | null;
  onPick: (file: File | null) => void;
  /** One is being sent */
  busy?: boolean;
}) {
  const d = text[lang].dash;
  const pick = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const take = (f: File | undefined) => {
    if (!f || busy) return;
    const wrong = fileProblem(f);
    setProblem(wrong);
    if (!wrong) onPick(f);
  };
  const button =
    'min-h-11 shrink-0 rounded-pill border border-line bg-surface px-5 text-label font-semibold disabled:opacity-40';
  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault(); // or the browser opens the file
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files[0]);
        }}
        className={`flex flex-wrap items-center gap-4 rounded-md border-2 border-dashed p-4 ${over ? 'border-brand-600 bg-brand-50' : 'border-line-strong bg-surface-2'}`}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-brand-50 text-brand-700">
          <Upload size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p role="status" className="text-body font-semibold [overflow-wrap:anywhere]">
            {busy ? d.sendingFile : file ? fill(d.chosen, { name: file.name }) : d.addBill}
          </p>
          <p className="text-label text-ink-600">{d.addBillHint}</p>
        </div>
        {file ? (
          <button type="button" onClick={() => onPick(null)} className={button}>
            {d.removeFile}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => pick.current?.click()}
            className={button}
          >
            {d.chooseFile}
          </button>
        )}
        <input
          ref={pick}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = ''; // so the same file can be chosen again
          }}
        />
      </div>
      {problem ? (
        <p role="alert" className="pt-2 text-label text-expired-700">
          {d.fileErrors[problem]}
        </p>
      ) : null}
    </div>
  );
}
