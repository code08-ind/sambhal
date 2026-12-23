// What do you own, step 3 of 4 (Designs/What do you own, FR-AUTH-4). The picks are saved on the
// profile and used later to suggest items and renewal reminders.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type OwnedType, ownedTypes } from '@sambhal/shared';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';
import {
  AirVent,
  BatteryCharging,
  Bike,
  Car,
  Check,
  Droplets,
  HeartPulse,
  Laptop,
  type LucideIcon,
  Package,
  Refrigerator,
  Smartphone,
  Tv,
  WashingMachine,
} from '@/ui/icons';
import { OnboardingHeader } from './OnboardingHeader';

const icons: Record<OwnedType, LucideIcon> = {
  fridge: Refrigerator,
  ac: AirVent,
  washing_machine: WashingMachine,
  tv: Tv,
  phone: Smartphone,
  laptop: Laptop,
  car: Car,
  bike: Bike,
  water_purifier: Droplets,
  inverter: BatteryCharging,
  health_insurance: HeartPulse,
  other: Package,
};

const COLUMNS = 3;
const rows = Array.from({ length: Math.ceil(ownedTypes.length / COLUMNS) }, (_, i) =>
  ownedTypes.slice(i * COLUMNS, i * COLUMNS + COLUMNS),
);

function Tile({
  type,
  selected,
  onPress,
}: {
  type: OwnedType;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useUi();
  const { name, palette } = useTheme();
  const Icon = icons[type];
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={t(`onboarding.own.${type}`)}
      onPress={onPress}
      className={`min-h-28 flex-1 items-center justify-center gap-2 rounded-lg border-2 bg-surface px-2 py-4 ${selected ? 'border-brand-600' : 'border-transparent'} active:opacity-90`}
    >
      <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface-2">
        <Icon
          size={24}
          color={name === 'dark' ? palette.brand600 : palette.brand700}
          strokeWidth={1.75}
        />
      </View>
      <Text variant="label" weight="600" className="text-center">
        {/* May be broken after the slash: "Bike/Scooter" is as wide as its tile */}
        {t(`onboarding.own.${type}`).replace('/', '/\u200b')}
      </Text>
      {selected ? (
        <View className="absolute right-2 top-2 h-6 w-6 items-center justify-center rounded-pill bg-brand-600">
          <Check size={14} color={palette.surface} strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}

export function OwnedTypesScreen() {
  const { t } = useUi();
  const saved = usePrefs((s) => s.ownedTypes);
  const [picked, setPicked] = useState<ReadonlySet<OwnedType>>(() => new Set(saved));
  const next = () => router.push('/onboarding/notifications');

  const toggle = (type: OwnedType) =>
    setPicked((p) => {
      const copy = new Set(p);
      if (copy.has(type)) copy.delete(type);
      else copy.add(type);
      return copy;
    });

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="px-4 pb-6">
        <OnboardingHeader step={3} onSkip={next} />
        <Text accessibilityRole="header" variant="display" className="mt-6">
          {t('onboarding.ownTitle')}
        </Text>
        <Text variant="body" tone="ink-600" className="mt-2">
          {t('onboarding.ownBody')}
        </Text>

        <View className="mt-6 gap-3">
          {rows.map((row) => (
            <View key={row.join()} className="flex-row gap-3">
              {row.map((type) => (
                <Tile
                  key={type}
                  type={type}
                  selected={picked.has(type)}
                  onPress={() => toggle(type)}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View className="px-4 pb-4 pt-3">
        {picked.size > 0 ? (
          <Text
            variant="body"
            tone="ink-600"
            accessibilityLiveRegion="polite"
            className="mb-2 text-center"
          >
            {t('onboarding.ownSelected', { count: picked.size })}
          </Text>
        ) : null}
        <Button
          label={t('onboarding.continue')}
          onPress={() => {
            usePrefs.getState().setOwnedTypes(ownedTypes.filter((o) => picked.has(o)));
            next();
          }}
          block
        />
      </View>
    </SafeAreaView>
  );
}
