// Home before anything is saved (Designs/Home - Empty): the hero at 0, a drawn bill, and three ways
// to start. "Forward" offers WhatsApp and email (FR-CAP-6, 10), each once it is available.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAddSheet } from '@/features/capture/actions';
import { loadForwardingStatus, useForwarding } from '@/features/forwarding/model';
import { useTheme } from '@/theme/ThemeProvider';
import { PressCard, GradientCard, Text, useUi, Stagger } from '@/ui';
import {
  CalendarPlus,
  Camera,
  ChevronRight,
  type LucideIcon,
  Mail,
  MessageCircle,
} from '@/ui/icons';

function BillArt() {
  const { palette } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-24 w-24 items-center justify-center self-center rounded-xl bg-brand-50"
    >
      <Svg width={60} height={68} viewBox="0 0 84 96">
        <Path
          d="M2 8a6 6 0 0 1 6-6h54a6 6 0 0 1 6 6v82l-8-5-8 5-9-5-8 5-9-5-8 5-8-5-8 5z"
          fill={palette.surface}
          stroke={palette.coveredDot}
          strokeOpacity={0.45}
          strokeWidth={2}
        />
        <Rect x={12} y={12} width={46} height={14} rx={4} fill={palette.covered50} />
        <Circle cx={20} cy={19} r={3} fill={palette.covered600} />
        <Rect x={27} y={17} width={20} height={4} rx={2} fill={palette.covered600} />
        <Rect x={12} y={35} width={46} height={4} rx={2} fill={palette.line} />
        <Rect x={12} y={45} width={32} height={4} rx={2} fill={palette.line} />
        <Path d="M12 57h46" stroke={palette.line} strokeWidth={1.5} strokeDasharray="3 3" />
        <Rect x={12} y={65} width={30} height={6} rx={3} fill={palette.covered600} />
        <Circle cx={68} cy={76} r={13} fill={palette.surface} />
        <Circle cx={68} cy={76} r={11} fill={palette.covered600} />
        <Path
          d="M63 76l4 4 7-7"
          stroke={palette.surface}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

function Start({
  icon: Icon,
  title,
  hint,
  main,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  main?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      className="flex-row items-center gap-4 rounded-lg bg-surface p-4"
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-pill ${main ? 'bg-brand-50' : 'bg-surface-2'}`}
      >
        <Icon size={22} color={main ? palette.brand600 : palette.ink900} strokeWidth={1.75} />
      </View>
      <View className="flex-1">
        <Text variant="headline">{title}</Text>
        <Text variant="body" tone="ink-600">
          {hint}
        </Text>
      </View>
      <ChevronRight size={20} color={palette.ink600} />
    </PressCard>
  );
}

export function EmptyHome() {
  const { t } = useUi();
  const whatsapp = useForwarding((s) => s.status?.available === true);
  const email = useForwarding((s) => (s.status?.email?.available ? s.status.email : null));
  // Asked for here: the row must not wait until Settings has been opened once
  useEffect(() => void loadForwardingStatus().catch(() => false), []);
  const add = () => useAddSheet.getState().show();
  return (
    <Stagger>
      <GradientCard className="gap-1">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text variant="metricXl" tone="on-brand" tabular>
            0
          </Text>
          <Text variant="headline" tone="on-brand">
            {t('home.protected', { count: 0 })}
          </Text>
        </View>
        <Text variant="body" tone="on-brand">
          {t('home.emptyTitle')}
        </Text>
      </GradientCard>
      <View className="py-2">
        <BillArt />
      </View>
      <Text accessibilityRole="header" variant="title">
        {t('home.getStarted')}
      </Text>
      <Start
        main
        icon={Camera}
        title={t('home.startScan')}
        hint={t('home.startScanHint')}
        onPress={add}
      />
      {whatsapp ? (
        <Start
          icon={MessageCircle}
          title={t('home.startForward')}
          hint={t('home.startForwardHint')}
          onPress={add}
        />
      ) : null}
      {email ? (
        <Start
          icon={Mail}
          title={t('home.startEmail')}
          hint={email.address ?? t('home.startEmailHint')}
          onPress={() => router.push('/settings/forwarding')}
        />
      ) : null}
      <Start
        icon={CalendarPlus}
        title={t('home.startRenewal')}
        hint={t('home.startRenewalHint')}
        onPress={() => router.push('/renewals/new')}
      />
    </Stagger>
  );
}
