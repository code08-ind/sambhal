// Sambhal's mark, as on the app's icon (apps/mobile/assets/icon.svg)
import { brandGradient } from '@sambhal/tokens';

const DEEP = brandGradient.end;

/** The folded bill with a check: the app's icon (apps/mobile/assets/icon.svg) */
export function BillMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="8 4 32 40" fill="none" aria-hidden>
      <path
        d="M12 10C12 8.343 13.343 7 15 7H28L36 15V31.5L23.5 40.5L12 31.5V10Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <path
        d="M28 7V15H36Z"
        fill="#A9D8BB"
        stroke="#A9D8BB"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <path
        d="M17.5 24.5L22.5 29.5L31.5 19.5"
        stroke={DEEP}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
