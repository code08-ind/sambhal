// Please update (FR-SET-7): this version can't back up any more. Covers the app until updated;
// everything on the phone stays as it is.
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, toast, useUi } from '@/ui';
import { ShieldCheck } from '@/ui/icons';
import { currentVersion, openStore, useUpdate } from './update';

export function PleaseUpdateScreen() {
  const { t } = useUi();
  const { palette, vars } = useTheme();
  const release = useUpdate((s) => s.release);
  return (
    <View
      style={[vars, { position: 'absolute', inset: 0 }]}
      className="items-center justify-center gap-4 bg-canvas px-8"
      accessibilityViewIsModal
    >
      <View className="h-20 w-20 items-center justify-center rounded-pill bg-brand-50">
        <ShieldCheck size={40} color={palette.brand700} strokeWidth={1.75} />
      </View>
      <Text accessibilityRole="header" variant="title" className="text-center">
        {t('update.pleaseTitle')}
      </Text>
      <Text variant="body" tone="ink-600" className="text-center">
        {t('update.pleaseBody', { current: currentVersion() })}
      </Text>
      <Button
        label={t('update.now')}
        block
        onPress={async () => {
          if (!(await openStore(release))) toast({ message: t('update.cantOpen'), problem: true });
        }}
      />
      <Text variant="caption" tone="ink-600" className="text-center">
        {t('update.safe')}
      </Text>
    </View>
  );
}
