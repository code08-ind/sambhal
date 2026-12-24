'use client';
// A banner over the page that says how something went. It goes by itself after 5 seconds, but never while
// somebody points at it or has the keyboard in it, and the cross closes it at once.
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

export const NOTICE_MS = 5000;

export function Notice({
  ok,
  title,
  children,
  close,
  onClose,
}: {
  ok: boolean;
  title: string;
  children?: ReactNode;
  /** What the cross is called */
  close: string;
  onClose: () => void;
}) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(onClose, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [held, onClose]);
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <div
      role={ok ? 'status' : 'alert'}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={`fixed inset-x-4 top-4 z-50 mx-auto flex max-w-[480px] items-start gap-3 rounded-lg border-2 bg-surface py-2 pl-4 pr-2 text-ink-900 shadow-2 ${ok ? 'border-covered-600' : 'border-expired-700'}`}
    >
      <Icon
        size={24}
        aria-hidden
        className={`mt-2.5 shrink-0 ${ok ? 'text-covered-600' : 'text-expired-700'}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2.5">
        <p className="text-body font-semibold">{title}</p>
        {children}
      </div>
      <button
        type="button"
        aria-label={close}
        onClick={onClose}
        className="flex size-11 shrink-0 items-center justify-center rounded-pill hover:bg-surface-2"
      >
        <X size={20} aria-hidden />
      </button>
    </div>
  );
}
