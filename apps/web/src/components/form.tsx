import type { ReactNode } from 'react';

export const input =
  'min-h-14 w-full rounded-md border border-line-strong bg-surface px-4 text-body text-ink-900 outline-none placeholder:text-ink-600 focus:border-brand-600 focus:ring-2 focus:ring-brand-600';
export const primary =
  'min-h-12 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary disabled:bg-line disabled:text-ink-600';
export const secondary =
  'flex min-h-12 items-center justify-center gap-2 rounded-pill border border-line-strong px-6 text-label font-semibold hover:bg-surface-2';

export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  /** Point the input at it with aria-describedby={`${id}-error`} */
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-label text-expired-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
