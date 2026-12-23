'use client';
import { type ReactNode, useEffect, useRef } from 'react';
import { primary, secondary } from '@/components/form';

/** A question on top of the page. The browser's own dialog keeps the keyboard inside. */
export function Confirm({
  title,
  body,
  yes,
  no,
  danger,
  busy,
  problem,
  onYes,
  onClose,
}: {
  title: string;
  body: ReactNode;
  /** Missing: there is nothing to say yes to, only something to read */
  yes?: string;
  no: string;
  danger?: boolean;
  busy: boolean;
  problem: string | null;
  onYes: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[440px] max-w-[calc(100vw-40px)] rounded-lg border border-line bg-surface p-6 text-ink-900 backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4">
        <h2 id="confirm-title" className="text-headline font-semibold [overflow-wrap:anywhere]">
          {title}
        </h2>
        <p className="text-body text-ink-600">{body}</p>
        {problem ? (
          <p role="alert" className="text-body text-expired-700">
            {problem}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={secondary} disabled={busy} onClick={onClose}>
            {no}
          </button>
          {yes ? (
            <button
              type="button"
              disabled={busy}
              onClick={onYes}
              className={
                danger
                  ? 'min-h-12 rounded-pill bg-expired-50 px-6 text-label font-semibold text-expired-700 disabled:opacity-50'
                  : primary
              }
            >
              {yes}
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
