// Launch artwork (Designs/Launch, Design Code/launch): the soft household objects, the logo mark and
// the green background, drawn as vectors from the design's own SVG. They stand in until the
// commissioned illustrations arrive (06_DESIGN_DOC.md section 10); swap the object components then.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { brandGradient } from '@sambhal/tokens';
import { Text } from '@/ui';

const GREEN = brandGradient.start; // #23854A
const DEEP = brandGradient.end; // #0F6B3A

/** Full-screen background: 160° brand gradient, soft centre glow, fine dot grid */
export function LaunchBackground() {
  return (
    <Svg width="100%" height="100%" style={{ position: 'absolute' }}>
      <Defs>
        {/* 160°: from top, slightly left, to bottom, slightly right */}
        <LinearGradient id="bg" x1="0.33" y1="0" x2="0.67" y2="1">
          <Stop offset="0" stopColor={GREEN} />
          <Stop offset="1" stopColor={DEEP} />
        </LinearGradient>
        <RadialGradient id="glow" cx="50%" cy="43%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.06" />
          <Stop offset="0.38" stopColor="#FFFFFF" stopOpacity="0.02" />
          <Stop offset="0.68" stopColor={DEEP} stopOpacity="0" />
        </RadialGradient>
        <Pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <Circle cx="9" cy="9" r="1" fill="#FFFFFF" fillOpacity="0.11" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#bg)" />
      <Rect width="100%" height="100%" fill="url(#glow)" />
      <Rect width="100%" height="100%" fill="url(#dots)" />
    </Svg>
  );
}

/** The green receipt-and-check mark in its 88 dp white tile */
export function LogoTile() {
  return (
    <View
      className="h-[88px] w-[88px] items-center justify-center bg-white"
      style={{ borderRadius: 26, boxShadow: '0 20px 40px rgba(7, 46, 24, 0.28)' }}
    >
      <Svg width={48} height={48} viewBox="0 0 48 48" fill="none">
        <Defs>
          <LinearGradient id="mark" x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={GREEN} />
            <Stop offset="1" stopColor={DEEP} />
          </LinearGradient>
        </Defs>
        <Path
          d="M12 10C12 8.34315 13.3431 7 15 7H28L36 15V31.5L23.5 40.5L12 31.5V10Z"
          fill="url(#mark)"
          fillOpacity={0.12}
          stroke="url(#mark)"
          strokeWidth={2.8}
          strokeLinejoin="round"
        />
        <Path
          d="M28 7V15H36"
          stroke="url(#mark)"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M17.5 24.5L22.5 29.5L31.5 19.5"
          stroke="url(#mark)"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M39 7L40 9.5L42.5 10.5L40 11.5L39 14L38 11.5L35.5 10.5L38 9.5L39 7Z"
          fill={GREEN}
        />
      </Svg>
    </View>
  );
}

/** Small white "glass" label on an object: Covered, 723 days, Renews 16 Dec */
export function GlassChip({
  label,
  tone,
  dot,
  style,
}: {
  label: string;
  tone: 'brand' | 'expiring';
  dot?: boolean;
  style: object;
}) {
  return (
    <View
      className="absolute flex-row items-center gap-1.5 rounded-pill px-2.5 py-1"
      style={[
        {
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          boxShadow: '0 6px 16px rgba(7, 46, 24, 0.22)',
        },
        style,
      ]}
    >
      {dot ? <View className="h-1.5 w-1.5 rounded-pill bg-covered-dot" /> : null}
      <Text
        variant="label"
        weight="600"
        numberOfLines={1}
        style={{ color: tone === 'brand' ? DEEP : '#8A5300' }}
      >
        {label}
      </Text>
    </View>
  );
}

// The six objects, each sized as in the design ------------------------------------------------

export function Fridge() {
  return (
    <Svg width={124} height={156} viewBox="0 0 124 156" fill="none">
      <Defs>
        <LinearGradient
          id="fridgeBody"
          x1="12"
          y1="8"
          x2="108"
          y2="148"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.65" stopColor="#F1F3F0" />
          <Stop offset="1" stopColor="#DDE2DC" />
        </LinearGradient>
        <LinearGradient
          id="fridgeSide"
          x1="88"
          y1="12"
          x2="112"
          y2="144"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#E4E8E3" />
          <Stop offset="1" stopColor="#C8D0C8" />
        </LinearGradient>
      </Defs>
      <Rect x="20" y="10" width="90" height="138" rx="22" fill="url(#fridgeSide)" />
      <Rect
        x="12"
        y="8"
        width="88"
        height="136"
        rx="22"
        fill="url(#fridgeBody)"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth={2}
      />
      <Path d="M16 58H96" stroke="#D5DBD4" strokeWidth={2.5} strokeLinecap="round" />
      <Rect x="80" y="24" width="6" height="22" rx="3" fill="#BFC9BF" />
      <Rect x="80" y="72" width="6" height="38" rx="3" fill="#BFC9BF" />
      <Rect x="20" y="16" width="12" height="32" rx="6" fill="white" opacity={0.75} />
    </Svg>
  );
}

export function Invoice() {
  return (
    <Svg width={104} height={122} viewBox="0 0 104 122" fill="none">
      <Defs>
        <LinearGradient id="inv" x1="12" y1="8" x2="92" y2="112" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#E7ECE7" />
        </LinearGradient>
      </Defs>
      <Path
        d="M16 14C16 9.58172 19.5817 6 24 6H80C84.4183 6 88 9.58172 88 14V108L78 102L68 108L58 102L48 108L38 102L28 108L16 102V14Z"
        fill="url(#inv)"
        stroke="white"
        strokeWidth={2}
      />
      <Rect x="28" y="24" width="38" height="6" rx="3" fill="#CFD7CF" />
      <Rect x="28" y="36" width="48" height="5" rx="2.5" fill="#DEE4DE" />
      <Rect x="28" y="47" width="30" height="5" rx="2.5" fill="#DEE4DE" />
      <Circle cx="66" cy="76" r="16" fill="#E3F5E8" stroke={GREEN} strokeWidth={2.5} />
      <Path
        d="M59.5 76L64 80.5L73 71"
        stroke={DEEP}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PhoneAndKey() {
  return (
    <Svg width={132} height={150} viewBox="0 0 132 150" fill="none">
      <Defs>
        <LinearGradient
          id="phoneBody"
          x1="36"
          y1="10"
          x2="108"
          y2="128"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#2B3036" />
          <Stop offset="1" stopColor="#14171A" />
        </LinearGradient>
        <LinearGradient
          id="phoneScreen"
          x1="44"
          y1="18"
          x2="100"
          y2="116"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#EBF7EF" />
          <Stop offset="1" stopColor="#C9E9D5" />
        </LinearGradient>
      </Defs>
      <Rect
        x="38"
        y="8"
        width="68"
        height="118"
        rx="18"
        fill="url(#phoneBody)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth={2}
      />
      <Rect x="44" y="16" width="56" height="102" rx="13" fill="url(#phoneScreen)" />
      <Rect x="60" y="20" width="24" height="5" rx="2.5" fill="#1C2024" />
      <Rect x="52" y="36" width="40" height="18" rx="6" fill="white" opacity={0.9} />
      <Circle cx="62" cy="45" r="4" fill={GREEN} />
      <Rect x="70" y="42" width="16" height="5" rx="2.5" fill="#B5D6C0" />
      <G transform="translate(4, 62) rotate(-18)">
        <Rect
          x="6"
          y="24"
          width="38"
          height="52"
          rx="14"
          fill="#F7F8F6"
          stroke="#FFFFFF"
          strokeWidth={2}
        />
        <Circle cx="25" cy="42" r="7" fill={GREEN} opacity={0.2} />
        <Rect x="19" y="54" width="12" height="5" rx="2.5" fill="#C4CCC4" />
        <Rect x="20" y="4" width="10" height="22" rx="3" fill="#D5DBD5" />
      </G>
    </Svg>
  );
}

export function WasherAndTv() {
  return (
    <Svg width={142} height={148} viewBox="0 0 142 148" fill="none">
      <Defs>
        <LinearGradient id="washer" x1="8" y1="24" x2="96" y2="140" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#DFE4DF" />
        </LinearGradient>
        <LinearGradient id="tv" x1="56" y1="8" x2="132" y2="68" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#272C32" />
          <Stop offset="1" stopColor="#111417" />
        </LinearGradient>
      </Defs>
      <G transform="translate(46, 0) rotate(8)">
        <Rect
          x="4"
          y="6"
          width="84"
          height="58"
          rx="10"
          fill="url(#tv)"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth={2}
        />
        <Rect x="10" y="12" width="72" height="44" rx="6" fill="#1F5E3B" />
        <Path d="M36 64L30 74H62L56 64" fill="#D5DBD5" />
      </G>
      <Rect
        x="8"
        y="34"
        width="90"
        height="104"
        rx="18"
        fill="url(#washer)"
        stroke="white"
        strokeWidth={2}
      />
      <Rect x="18" y="44" width="26" height="8" rx="4" fill="#CFD7CF" />
      <Circle cx="78" cy="48" r="5" fill={GREEN} />
      <Circle cx="53" cy="92" r="26" fill="#DCE4DD" stroke="#FFFFFF" strokeWidth={3} />
      <Circle cx="53" cy="92" r="18" fill="#A9D4BA" />
      <Path
        d="M40 88C45 84 61 98 66 92"
        stroke="white"
        strokeWidth={3}
        strokeLinecap="round"
        opacity={0.7}
      />
    </Svg>
  );
}

export function ReceiptAndCalendar() {
  return (
    <Svg width={112} height={118} viewBox="0 0 112 118" fill="none">
      <Rect
        x="8"
        y="24"
        width="60"
        height="76"
        rx="12"
        fill="#FFFFFF"
        stroke="#EEF2EE"
        strokeWidth={2}
      />
      <Rect x="18" y="38" width="32" height="5" rx="2.5" fill="#CBD3CB" />
      <Rect x="18" y="49" width="40" height="5" rx="2.5" fill="#DCE2DC" />
      <Rect x="18" y="60" width="26" height="5" rx="2.5" fill="#DCE2DC" />
      <G transform="translate(46, 12) rotate(12)">
        <Rect
          x="4"
          y="8"
          width="54"
          height="54"
          rx="14"
          fill="#FFFFFF"
          stroke="#E4EAE4"
          strokeWidth={2}
        />
        <Rect x="4" y="8" width="54" height="16" rx="8" fill={GREEN} />
        <Circle cx="44" cy="40" r="6" fill="#E5483B" />
        <Rect x="14" y="36" width="18" height="6" rx="3" fill="#CBD3CB" />
      </G>
    </Svg>
  );
}

export function ScooterAndShield() {
  return (
    <Svg width={136} height={142} viewBox="0 0 136 142" fill="none">
      <G transform="translate(8, 28)">
        <Circle cx="28" cy="82" r="16" fill="#212529" />
        <Circle cx="28" cy="82" r="7" fill="#D5DBD5" />
        <Circle cx="96" cy="82" r="16" fill="#212529" />
        <Circle cx="96" cy="82" r="7" fill="#D5DBD5" />
        <Path d="M22 68C22 52 38 44 56 44H86C94 44 102 52 104 66H34L22 68Z" fill="#FFFFFF" />
        <Path
          d="M84 44L78 16H94"
          stroke="#FFFFFF"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="95" cy="18" r="6" fill="#FFF1DA" />
        <Rect x="34" y="38" width="28" height="9" rx="4.5" fill="#2D3339" />
      </G>
      <G transform="translate(4, 0) rotate(10)">
        <Path
          d="M28 6L48 13V28C48 40 39 49 28 53C17 49 8 40 8 28V13L28 6Z"
          fill="#FFFFFF"
          stroke="#E4EAE4"
          strokeWidth={2}
        />
        <Path
          d="M20 28L25.5 33.5L36 22.5"
          stroke={GREEN}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  );
}

export type ArtPiece = () => ReactNode;
