import makeQr from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** A QR code, always black on white: many scanners can't read it the other way round (dark theme) */
export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { path, modules } = useMemo(() => {
    const qr = makeQr(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { path: d, modules: n };
  }, [value]);
  const mid = modules / 2;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} className="bg-white p-4">
      <Svg width={size} height={size} viewBox={`0 0 ${modules} ${modules}`}>
        <Path d={path} fill="#000000" />
        {/* The mark covers under 5% of the code; its own correction makes up for 15% */}
        <Rect x={mid - 3.5} y={mid - 3.5} width={7} height={7} rx={1.5} fill="#FFFFFF" />
        <Rect x={mid - 2.8} y={mid - 2.8} width={5.6} height={5.6} rx={1.3} fill="#0F6B3A" />
        <Path
          d={`M${mid - 1.4} ${mid + 0.1}l1 1l1.9 -2.1`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={0.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
