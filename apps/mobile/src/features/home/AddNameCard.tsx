// Accounts from before the name was asked for are named after their email address: Home asks once more
import { useState } from 'react';
import { View } from 'react-native';
import { useSession } from '@/auth/session';
import { YourNameSheet } from '@/features/settings/YourNameSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { PressCard, Text, useUi } from '@/ui';
import { ChevronRight, UserRound } from '@/ui/icons';

export function AddNameCard() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const [open, setOpen] = useState(false);
  if (!userId) return null;
  return (
    <>
      <PressCard
        accessibilityRole="button"
        accessibilityLabel={t('home.addName')}
        onPress={() => setOpen(true)}
        className="flex-row items-center gap-3 rounded-lg bg-brand-50 p-4"
      >
        <UserRound size={22} color={palette.brand700} />
        <View className="flex-1">
          <Text variant="headline">{t('home.addName')}</Text>
          <Text variant="label" tone="ink-600">
            {t('home.addNameHint')}
          </Text>
        </View>
        <ChevronRight size={20} color={palette.ink600} />
      </PressCard>
      {open ? <YourNameSheet userId={userId} start="" onClose={() => setOpen(false)} /> : null}
    </>
  );
}
