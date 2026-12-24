// Light, dark, high contrast, or as the phone has it, each drawn small (Designs/Theme)
import { type ThemeName, themes } from '@sambhal/tokens';
import { Pressable, View } from 'react-native';
import type { ThemeChoice } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui';
import { Check } from '@/ui/icons';

function Little({ name, half }: { name: ThemeName; half?: boolean }) {
  const p = themes[name];
  return (
    <View
      className={half ? 'flex-1 gap-1.5 p-2' : 'gap-1.5 p-2'}
      style={{ backgroundColor: p.canvas, height: 72 }}
    >
      <View style={{ height: 6, width: '55%', borderRadius: 3, backgroundColor: p.ink900 }} />
      <View
        className="flex-1 justify-between rounded-sm p-1.5"
        style={{
          backgroundColor: p.surface,
          borderWidth: name === 'highContrast' ? 1 : 0,
          borderColor: p.ink900,
        }}
      >
        <View style={{ height: 5, width: '70%', borderRadius: 3, backgroundColor: p.ink600 }} />
        <View style={{ height: 8, width: '45%', borderRadius: 4, backgroundColor: p.brand600 }} />
      </View>
    </View>
  );
}

const rows = [
  ['system', 'light'],
  ['dark', 'highContrast'],
] as const;

export function ThemePicker({
  value,
  onChange,
  names,
}: {
  value: ThemeChoice;
  onChange: (v: ThemeChoice) => void;
  names: Record<ThemeChoice, string>;
}) {
  const { palette } = useTheme();
  return (
    <View className="gap-3" accessibilityRole="radiogroup">
      {rows.map((row) => (
        <View key={row[0]} className="flex-row gap-3">
          {row.map((v) => {
            const on = value === v;
            return (
              <Pressable
                key={v}
                accessibilityRole="radio"
                accessibilityLabel={names[v]}
                accessibilityState={{ checked: on }}
                onPress={() => onChange(v)}
                className={`flex-1 overflow-hidden rounded-lg border-2 ${on ? 'border-brand-600' : 'border-line'} active:opacity-90`}
              >
                {v === 'system' ? (
                  <View className="flex-row">
                    <Little name="light" half />
                    <Little name="dark" half />
                  </View>
                ) : (
                  <Little name={v} />
                )}
                <View className="min-h-11 flex-row items-center justify-between gap-1 px-3 py-2">
                  <Text variant="label" weight="600" className="flex-1">
                    {names[v]}
                  </Text>
                  {on ? <Check size={16} color={palette.brand700} strokeWidth={2.5} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
