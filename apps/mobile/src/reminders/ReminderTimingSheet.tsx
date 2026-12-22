// Reminder timing (Designs/Reminder timing, Reminder timing - LG; FR-REM-2, FR-REM-5): which days
// before to remind, custom days, the time of day (with quiet hours), and "Use these for all …".
import {
  cleanOffsets,
  formatTime,
  MAX_OFFSET,
  offsetChoices,
  type ReminderGroup,
} from '@sambhal/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import {
  BottomSheet,
  Button,
  Checkbox,
  SwitchRow,
  Text,
  TextField,
  TimeField,
  toast,
  useUi,
} from '@/ui';
import { ChevronRight, Plus } from '@/ui/icons';
import { offsetLabel } from './ReminderChips';
import { saveReminderSettings, useReminderSettings } from './settings';

export interface ReminderTimingSheetProps {
  visible: boolean;
  onClose: () => void;
  /** "Car insurance · due 16 Dec 2026" */
  subtitle?: string;
  group: ReminderGroup;
  /** Current days before */
  value: readonly number[];
  /** Saves the choice for this one thing; `forAll` when "Use these for all …" is ticked */
  onSave: (offsets: number[], forAll: boolean) => void;
  /** Hide "Use these for all …" (when editing the defaults themselves) */
  defaultsMode?: boolean;
}

export function ReminderTimingSheet(props: ReminderTimingSheetProps) {
  // Mounted fresh each time it opens, so it starts from the current value
  return props.visible ? <SheetBody {...props} /> : null;
}

function SheetBody({
  visible,
  onClose,
  subtitle,
  group,
  value,
  onSave,
  defaultsMode,
}: ReminderTimingSheetProps) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const settings = useReminderSettings();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const [on, setOn] = useState<number[]>(() => [...value]);
  const [extra, setExtra] = useState<number[]>(() =>
    value.filter((v) => !offsetChoices[group].includes(v)),
  );
  const [forAll, setForAll] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [time, setTime] = useState(settings.time);

  const rows = [...new Set([...offsetChoices[group], ...extra])].sort((a, b) => b - a);
  const toggle = (o: number, next: boolean) =>
    setOn((cur) => (next ? [...cur, o] : cur.filter((x) => x !== o)));

  const addCustom = () => {
    const n = Number(custom.trim());
    if (!Number.isInteger(n) || n < 1 || n > MAX_OFFSET) {
      setCustomError(t('reminders.customError'));
      return;
    }
    setExtra((cur) => (cur.includes(n) ? cur : [...cur, n]));
    toggle(n, true);
    setCustom('');
    setCustomError(null);
    setCustomOpen(false);
  };

  const save = () => {
    const offsets = cleanOffsets(on) ?? [];
    if (time !== settings.time || (forAll && !defaultsMode)) {
      const ok =
        userId &&
        saveReminderSettings(db, userId, {
          time,
          ...(forAll ? { offsets: { ...settings.offsets, [group]: offsets } } : {}),
        });
      if (!ok) {
        toast({ message: t('reminders.notReady'), problem: true });
        return;
      }
    }
    onSave(offsets, forAll);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('reminders.title')}
      footer={<Button label={t('common.save')} block onPress={save} />}
    >
      {subtitle ? (
        <Text variant="body" tone="ink-600" className="-mt-1 mb-2">
          {subtitle}
        </Text>
      ) : null}
      <View>
        {rows.map((o) => (
          <SwitchRow
            key={o}
            label={offsetLabel(t, o, 'row')}
            value={on.includes(o)}
            onChange={(next) => toggle(o, next)}
            divider
          />
        ))}
      </View>

      {customOpen ? (
        <View className="flex-row items-end gap-3 py-3">
          <View className="flex-1">
            <TextField
              label={t('reminders.customLabel')}
              value={custom}
              onChangeText={setCustom}
              keyboardType="number-pad"
              maxLength={3}
              autoFocus
              error={customError}
              onSubmitEditing={addCustom}
            />
          </View>
          <View className={customError ? 'mb-7' : ''}>
            <Button label={t('reminders.customAdd')} variant="tonal" onPress={addCustom} />
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('reminders.custom')}
          onPress={() => setCustomOpen(true)}
          className="min-h-14 flex-row items-center justify-between"
        >
          <View className="flex-row items-center gap-1">
            <Plus size={20} color={palette.brand700} strokeWidth={2} />
            <Text variant="headline" tone="brand-700">
              {t('reminders.custom')}
            </Text>
          </View>
          <ChevronRight size={20} color={palette.ink600} />
        </Pressable>
      )}

      <View className="mt-2 gap-2 rounded-md bg-surface-2 px-4 py-3">
        <TimeField label={t('reminders.timeOfDay')} value={time} onChange={setTime} look="row" />
        <Text variant="body" tone="ink-600">
          {t('reminders.quietApply', {
            from: formatTime(settings.quietStart, language),
            to: formatTime(settings.quietEnd, language),
          })}
        </Text>
      </View>

      {!defaultsMode ? (
        <View className="pt-3">
          <Checkbox
            label={t('reminders.useForAll', { group: t(`reminders.groupAll.${group}`) })}
            checked={forAll}
            onChange={setForAll}
          />
        </View>
      ) : null}
    </BottomSheet>
  );
}
