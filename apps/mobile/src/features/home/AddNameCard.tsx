// Accounts from before the name was asked for are named after their email address: Home asks once more
import { eq } from 'drizzle-orm';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { YourNameSheet } from '@/features/settings/YourNameSheet';
import { useTheme } from '@/theme/ThemeProvider';
import { PressCard, Text, useUi } from '@/ui';
import { ChevronRight, UserRound } from '@/ui/icons';

export function AddNameCard() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const [open, setOpen] = useState(false);
  const version = useDataVersion((s) => s.version);
  // Only once the profile has come from the server: saving before that would make a new one, and put
  // the account's language, mode and reminder times back to the defaults
  const here = useMemo(
    () =>
      !!userId &&
      (db.select({ seq: profiles.server_seq }).from(profiles).where(eq(profiles.id, userId)).get()
        ?.seq ?? 0) > 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [userId, version],
  );
  if (!userId || !here) return null;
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
