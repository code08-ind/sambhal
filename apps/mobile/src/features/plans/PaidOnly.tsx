// Shown in place of something that is only on a paid plan (AI, 01_PRD.md section 6): what it does, and
// the way to the plans
import { router } from 'expo-router';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, useUi } from '@/ui';
import { Sparkles } from '@/ui/icons';

export function PaidOnly({
  title,
  body,
  onLeave,
}: {
  title: string;
  body: string;
  /** In a sheet, which must close before the plans open */
  onLeave?: () => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  return (
    <Card className="gap-3">
      <View className="flex-row items-center gap-3">
        <Sparkles size={20} color={palette.brand600} />
        <Text variant="headline" className="flex-1">
          {title}
        </Text>
      </View>
      <Text variant="body" tone="ink-600">
        {body}
      </Text>
      <Button
        label={t('plans.see')}
        variant="tonal"
        size="M"
        onPress={() => {
          onLeave?.();
          router.push('/plans');
        }}
      />
    </Card>
  );
}
