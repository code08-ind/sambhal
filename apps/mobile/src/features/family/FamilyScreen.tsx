// Family - No vault (Designs/Family - No vault; Design Doc 6.8): what a family vault gives. Family
// features ship in the beta; until then a "Coming soon" note stands where the two buttons go.
import { View } from 'react-native';
import { TabScreen } from '@/features/shell/TabScreen';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, Text, useUi } from '@/ui';
import { Bell, HandHeart, HeartHandshake, Lock, User, Users } from '@/ui/icons';

export function FamilyScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const points = [
    [Bell, 'pointReminders'],
    [HandHeart, 'pointParents'],
    [Lock, 'pointPrivate'],
  ] as const;
  return (
    <TabScreen title={t('family.title')}>
      <View className="gap-4">
        <Card className="gap-3">
          <View
            className="flex-row"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View className="h-14 w-14 items-center justify-center rounded-pill bg-brand-50">
              <User size={24} color={palette.brand600} />
            </View>
            <View className="-ml-2 h-14 w-14 items-center justify-center rounded-pill border-2 border-surface bg-expiring-50">
              <HeartHandshake size={24} color={palette.expiring700} />
            </View>
            <View className="-ml-2 h-14 w-14 items-center justify-center rounded-pill border-2 border-surface bg-covered-50">
              <Users size={24} color={palette.covered600} />
            </View>
          </View>
          <Text variant="title">{t('family.noVaultTitle')}</Text>
          <Text variant="body" tone="ink-600">
            {t('family.noVaultBody')}
          </Text>
        </Card>
        <Card className="py-1">
          {points.map(([Icon, key], i) => (
            <View
              key={key}
              className={`flex-row items-center gap-4 py-3 ${i < points.length - 1 ? 'border-b border-line' : ''}`}
            >
              <View className="h-10 w-10 items-center justify-center rounded-pill bg-surface-2">
                <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
              </View>
              <Text variant="body" className="flex-1">
                {t(`family.${key}`)}
              </Text>
            </View>
          ))}
        </Card>
        <View className="gap-1 rounded-lg border border-line bg-surface-2 p-5">
          <Text variant="headline">{t('family.soonTitle')}</Text>
          <Text variant="body" tone="ink-600">
            {t('family.soonBody')}
          </Text>
        </View>
      </View>
    </TabScreen>
  );
}
