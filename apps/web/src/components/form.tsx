import type { ReactNode } from 'react';

export const input =
  'min-h-14 w-full rounded-md border border-line-strong bg-surface-2 px-4 text-body text-ink-900';
export const primary =
  'min-h-12 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary disabled:opacity-40';
export const secondary =
  'flex min-h-12 items-center justify-center gap-2 rounded-pill border border-line px-6 text-label font-semibold';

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
