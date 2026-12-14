// Help (Designs/Simple Mode - Help (no helper)): family help (coming with Family), Something broke,
// read reminders aloud, bigger text, common questions, write to support. Used from Settings now;
// Simple Mode's Help tab reuses it in the rest of step 6.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  type LucideIcon,
  UserPlus,
  Wrench,
} from '@/ui/icons';

function Big({
  icon: Icon,
  label,
  hint,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={onPress}
      className="min-h-20 flex-row items-center gap-4 rounded-lg bg-surface px-5 py-4"
    >
      <View className="h-14 w-14 items-center justify-center rounded-pill bg-surface-2">
        <Icon size={26} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <View className="flex-1">
        <Text variant="headline">{label}</Text>
        {hint ? (
          <Text variant="body" tone="ink-600">
            {hint}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={22} color={palette.ink600} />
    </Pressable>
  );
}

export function HelpScreen({ back = true }: { back?: boolean }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const qa = [
    ['qAdd', 'aAdd'],
    ['qWarranty', 'aWarranty'],
  ] as const;
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-28">
        <View className="flex-row items-center gap-4 pt-4">
          {back ? (
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => router.back()} />
          ) : null}
          <Text accessibilityRole="header" variant="display">
            {t('help.title')}
          </Text>
        </View>
        <Big
          icon={UserPlus}
          label={t('help.askFamily')}
          hint={t('help.askFamilyHint')}
          onPress={() => toast({ message: t('help.familySoon') })}
        />
        <Big icon={Wrench} label={t('help.broke')} onPress={() => router.push('/items')} />
        <Text variant="title" accessibilityRole="header" className="mt-2">
          {t('help.questions')}
        </Text>
        <Card className="py-1">
          {qa.map(([q, a]) => (
            <View key={q} className="border-b border-line">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open === q }}
                onPress={() => setOpen(open === q ? null : q)}
                className="min-h-14 flex-row items-center gap-3 py-3"
              >
                <Text variant="bodyL" className="flex-1">
                  {t(`help.${q}`)}
                </Text>
                <ChevronDown size={20} color={palette.ink600} />
              </Pressable>
              {open === q ? (
                <Text variant="body" tone="ink-600" className="pb-3">
                  {t(`help.${a}`)}
                </Text>
              ) : null}
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/settings/feedback')}
            className="min-h-14 flex-row items-center py-3"
          >
            <Text variant="bodyL" className="flex-1">
              {t('help.write')}
            </Text>
            <ChevronRight size={20} color={palette.ink600} />
          </Pressable>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
