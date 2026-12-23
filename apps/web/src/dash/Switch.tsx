'use client';

export function Switch({
  label,
  on,
  disabled,
  onChange,
}: {
  label: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-11 shrink-0 items-center disabled:opacity-50"
    >
      <span
        className={`flex h-7 w-12 items-center rounded-pill p-0.5 transition-colors motion-reduce:transition-none ${on ? 'bg-brand-600' : 'bg-line-strong'}`}
      >
        <span
          className={`h-6 w-6 rounded-pill bg-white shadow-1 transition-transform motion-reduce:transition-none ${on ? 'translate-x-5' : ''}`}
        />
      </span>
    </button>
  );
}
