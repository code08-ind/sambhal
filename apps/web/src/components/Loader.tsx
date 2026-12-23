// Sambhal's waiting sign, as in the app (apps/mobile/src/ui/Loader.tsx): the bill mark with a ring
// turning round it
import css from './loader.module.css';

export function Loader({ label, className }: { label: string; className?: string }) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-4 ${className ?? 'py-16'}`}
    >
      <span className="relative flex h-14 w-14 items-center justify-center">
        <svg viewBox="0 0 64 64" fill="none" aria-hidden className={`${css.turn} absolute inset-0`}>
          <circle cx={32} cy={32} r={29} stroke="#2EA05A" strokeOpacity={0.2} strokeWidth={4} />
          <path
            d="M32 3a29 29 0 0 1 29 29"
            stroke="#2EA05A"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </svg>
        <svg width={22} height={28} viewBox="8 4 32 40" fill="none" aria-hidden>
          <path
            d="M12 10C12 8.343 13.343 7 15 7H28L36 15V31.5L23.5 40.5L12 31.5V10Z"
            className="fill-brand-700"
          />
          <path
            d="M17.5 24.5L22.5 29.5L31.5 19.5"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-surface"
          />
        </svg>
      </span>
      <span className="text-label text-ink-600">{label}</span>
    </div>
  );
}
