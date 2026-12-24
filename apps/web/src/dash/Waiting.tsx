'use client';
import { useEffect, useRef } from 'react';
import { Loader } from '@/components/Loader';

/** Covers the page while something must not be interrupted. Escape doesn't close it. */
export function Waiting({ label }: { label: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[320px] max-w-[calc(100vw-40px)] rounded-lg border border-line bg-surface text-center text-ink-900 backdrop:bg-black/40"
    >
      <Loader label={label} className="px-6 py-10" />
    </dialog>
  );
}
