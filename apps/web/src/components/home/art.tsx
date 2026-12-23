// The household objects of the app's launch screen (apps/mobile/src/features/launch/LaunchArt.tsx), for the
// browser. Change both together, when the commissioned illustrations arrive.
import { useId } from 'react';
import { brandGradient } from '@sambhal/tokens';

const GREEN = brandGradient.start;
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

export function Fridge() {
  const id = useId();
  return (
    <svg viewBox="0 0 124 156" width={124} height={156} className="h-auto w-full" fill="none">
      <defs>
        <linearGradient
          id={`fridgeBody${id}`}
          x1="12"
          y1="8"
          x2="108"
          y2="148"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.65" stopColor="#F1F3F0" />
          <stop offset="1" stopColor="#DDE2DC" />
        </linearGradient>
        <linearGradient
          id={`fridgeSide${id}`}
          x1="88"
          y1="12"
          x2="112"
          y2="144"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#E4E8E3" />
          <stop offset="1" stopColor="#C8D0C8" />
        </linearGradient>
      </defs>
      <rect x="20" y="10" width="90" height="138" rx="22" fill={`url(#fridgeSide${id})`} />
      <rect
        x="12"
        y="8"
        width="88"
        height="136"
        rx="22"
        fill={`url(#fridgeBody${id})`}
        stroke="rgba(255,255,255,0.9)"
        strokeWidth={2}
      />
      <path d="M16 58H96" stroke="#D5DBD4" strokeWidth={2.5} strokeLinecap="round" />
      <rect x="80" y="24" width="6" height="22" rx="3" fill="#BFC9BF" />
      <rect x="80" y="72" width="6" height="38" rx="3" fill="#BFC9BF" />
      <rect x="20" y="16" width="12" height="32" rx="6" fill="white" opacity={0.75} />
    </svg>
  );
}

export function Invoice() {
  const id = useId();
  return (
    <svg viewBox="0 0 104 122" width={104} height={122} className="h-auto w-full" fill="none">
      <defs>
        <linearGradient
          id={`inv${id}`}
          x1="12"
          y1="8"
          x2="92"
          y2="112"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E7ECE7" />
        </linearGradient>
      </defs>
      <path
        d="M16 14C16 9.58172 19.5817 6 24 6H80C84.4183 6 88 9.58172 88 14V108L78 102L68 108L58 102L48 108L38 102L28 108L16 102V14Z"
        fill={`url(#inv${id})`}
        stroke="white"
        strokeWidth={2}
      />
      <rect x="28" y="24" width="38" height="6" rx="3" fill="#CFD7CF" />
      <rect x="28" y="36" width="48" height="5" rx="2.5" fill="#DEE4DE" />
      <rect x="28" y="47" width="30" height="5" rx="2.5" fill="#DEE4DE" />
      <circle cx="66" cy="76" r="16" fill="#E3F5E8" stroke={GREEN} strokeWidth={2.5} />
      <path
        d="M59.5 76L64 80.5L73 71"
        stroke={DEEP}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PhoneAndKey() {
  const id = useId();
  return (
    <svg viewBox="0 0 132 150" width={132} height={150} className="h-auto w-full" fill="none">
      <defs>
        <linearGradient
          id={`phoneBody${id}`}
          x1="36"
          y1="10"
          x2="108"
          y2="128"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#2B3036" />
          <stop offset="1" stopColor="#14171A" />
        </linearGradient>
        <linearGradient
          id={`phoneScreen${id}`}
          x1="44"
          y1="18"
          x2="100"
          y2="116"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#EBF7EF" />
          <stop offset="1" stopColor="#C9E9D5" />
        </linearGradient>
      </defs>
      <rect
        x="38"
        y="8"
        width="68"
        height="118"
        rx="18"
        fill={`url(#phoneBody${id})`}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth={2}
      />
      <rect x="44" y="16" width="56" height="102" rx="13" fill={`url(#phoneScreen${id})`} />
      <rect x="60" y="20" width="24" height="5" rx="2.5" fill="#1C2024" />
      <rect x="52" y="36" width="40" height="18" rx="6" fill="white" opacity={0.9} />
      <circle cx="62" cy="45" r="4" fill={GREEN} />
      <rect x="70" y="42" width="16" height="5" rx="2.5" fill="#B5D6C0" />
      <g transform="translate(4, 62) rotate(-18)">
        <rect
          x="6"
          y="24"
          width="38"
          height="52"
          rx="14"
          fill="#F7F8F6"
          stroke="#FFFFFF"
          strokeWidth={2}
        />
        <circle cx="25" cy="42" r="7" fill={GREEN} opacity={0.2} />
        <rect x="19" y="54" width="12" height="5" rx="2.5" fill="#C4CCC4" />
        <rect x="20" y="4" width="10" height="22" rx="3" fill="#D5DBD5" />
      </g>
    </svg>
  );
}

export function WasherAndTv() {
  const id = useId();
  return (
    <svg viewBox="0 0 142 148" width={142} height={148} className="h-auto w-full" fill="none">
      <defs>
        <linearGradient
          id={`washer${id}`}
          x1="8"
          y1="24"
          x2="96"
          y2="140"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DFE4DF" />
        </linearGradient>
        <linearGradient
          id={`tv${id}`}
          x1="56"
          y1="8"
          x2="132"
          y2="68"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#272C32" />
          <stop offset="1" stopColor="#111417" />
        </linearGradient>
      </defs>
      <g transform="translate(46, 0) rotate(8)">
        <rect
          x="4"
          y="6"
          width="84"
          height="58"
          rx="10"
          fill={`url(#tv${id})`}
          stroke="rgba(255,255,255,0.4)"
          strokeWidth={2}
        />
        <rect x="10" y="12" width="72" height="44" rx="6" fill="#1F5E3B" />
        <path d="M36 64L30 74H62L56 64" fill="#D5DBD5" />
      </g>
      <rect
        x="8"
        y="34"
        width="90"
        height="104"
        rx="18"
        fill={`url(#washer${id})`}
        stroke="white"
        strokeWidth={2}
      />
      <rect x="18" y="44" width="26" height="8" rx="4" fill="#CFD7CF" />
      <circle cx="78" cy="48" r="5" fill={GREEN} />
      <circle cx="53" cy="92" r="26" fill="#DCE4DD" stroke="#FFFFFF" strokeWidth={3} />
      <circle cx="53" cy="92" r="18" fill="#A9D4BA" />
      <path
        d="M40 88C45 84 61 98 66 92"
        stroke="white"
        strokeWidth={3}
        strokeLinecap="round"
        opacity={0.7}
      />
    </svg>
  );
}

export function ReceiptAndCalendar() {
  return (
    <svg viewBox="0 0 112 118" width={112} height={118} className="h-auto w-full" fill="none">
      <rect
        x="8"
        y="24"
        width="60"
        height="76"
        rx="12"
        fill="#FFFFFF"
        stroke="#EEF2EE"
        strokeWidth={2}
      />
      <rect x="18" y="38" width="32" height="5" rx="2.5" fill="#CBD3CB" />
      <rect x="18" y="49" width="40" height="5" rx="2.5" fill="#DCE2DC" />
      <rect x="18" y="60" width="26" height="5" rx="2.5" fill="#DCE2DC" />
      <g transform="translate(46, 12) rotate(12)">
        <rect
          x="4"
          y="8"
          width="54"
          height="54"
          rx="14"
          fill="#FFFFFF"
          stroke="#E4EAE4"
          strokeWidth={2}
        />
        <rect x="4" y="8" width="54" height="16" rx="8" fill={GREEN} />
        <circle cx="44" cy="40" r="6" fill="#E5483B" />
        <rect x="14" y="36" width="18" height="6" rx="3" fill="#CBD3CB" />
      </g>
    </svg>
  );
}

export function ScooterAndShield() {
  return (
    <svg viewBox="0 0 136 142" width={136} height={142} className="h-auto w-full" fill="none">
      <g transform="translate(8, 28)">
        <circle cx="28" cy="82" r="16" fill="#212529" />
        <circle cx="28" cy="82" r="7" fill="#D5DBD5" />
        <circle cx="96" cy="82" r="16" fill="#212529" />
        <circle cx="96" cy="82" r="7" fill="#D5DBD5" />
        <path d="M22 68C22 52 38 44 56 44H86C94 44 102 52 104 66H34L22 68Z" fill="#FFFFFF" />
        <path
          d="M84 44L78 16H94"
          stroke="#FFFFFF"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="95" cy="18" r="6" fill="#FFF1DA" />
        <rect x="34" y="38" width="28" height="9" rx="4.5" fill="#2D3339" />
      </g>
      <g transform="translate(4, 0) rotate(10)">
        <path
          d="M28 6L48 13V28C48 40 39 49 28 53C17 49 8 40 8 28V13L28 6Z"
          fill="#FFFFFF"
          stroke="#E4EAE4"
          strokeWidth={2}
        />
        <path
          d="M20 28L25.5 33.5L36 22.5"
          stroke={GREEN}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
