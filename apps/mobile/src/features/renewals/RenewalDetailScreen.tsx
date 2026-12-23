// Renewal Detail (Designs/Renewal Detail; FR-REN-3, 4; FR-REM-2): days to go with the period bar,
// provider, policy number, amount, repeat, reminders, documents, history, Snooze and Mark as renewed.
import { goBack } from '@/lib/nav';
import { formatDate, formatMoney, parseRupees, renewalGroup } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { DocumentsSection } from '@/features/capture/DocumentsSection';
import { MoveSheet } from '@/features/family/MoveSheet';
import { setRenewalRecipients } from '@/features/family/model';
import { RecipientsCard } from '@/features/family/Recipients';
import { useFamily } from '@/features/family/useFamily';
import { ActionRow } from '@/features/items/ItemActionsSheet';
import { ReminderChips } from '@/reminders/ReminderChips';
import { rescheduleReminders } from '@/reminders/ReminderHost';
import { ReminderTimingSheet } from '@/reminders/ReminderTimingSheet';
import { getReminderSettings, useReminderSettings } from '@/reminders/settings';
import { snoozeUntilTomorrow } from '@/reminders/snoozes';
import {
  BottomSheet,
  Button,
  Card,
  DateField,
  IconButton,
  StatusChip,
  Text,
  TextField,
  toast,
  useLarge,
  useUi,
} from '@/ui';
import { ArrowLeft, ArrowRightLeft, Ellipsis, Pencil, Trash2 } from '@/ui/icons';
import { capitalise, repeatText } from './look';
import {
  deleteRenewal,
  elapsedShare,
  getRenewal,
  markRenewed,
  type RenewalNow,
  setRenewalReminders,
  undoRenewed,
} from './model';

const barTone = {
  overdue: 'bg-expired-dot',
  due: 'bg-expiring-dot',
  later: 'bg-covered-dot',
  done: 'bg-covered-dot',
} as const;

function Hero({ r, today }: { r: RenewalNow; today: string }) {
  const { t, language } = useUi();
  const date = formatDate(r.due_on, language);
  const status = r.state === 'overdue' ? 'expired' : r.state === 'due' ? 'expiring' : 'covered';
  const chip =
    r.state === 'overdue'
      ? t('renewal.overdue', { count: -r.daysLeft })
      : r.daysLeft === 0
        ? t('renewal.dueToday')
        : t('renewal.dueIn', { count: r.daysLeft });
  const days = Math.abs(r.daysLeft);
  const share = elapsedShare(r, today);
  return (
    <Card className="gap-3" accessibilityLabel={`${chip}. ${t('renewal.renewsOn', { date })}`}>
      <StatusChip status={status} label={chip} />
      <View className="flex-row items-baseline gap-3">
        <Text variant="metricXl" tabular>
          {String(days)}
        </Text>
        <Text variant="display">{t('renewal.dayWord', { count: days })}</Text>
      </View>
      <Text variant="body" tone="ink-600">
        {r.state === 'overdue' ? t('renewal.wasDue', { date }) : t('renewal.renewsOn', { date })}
      </Text>
      <View className="mt-2 h-3 overflow-hidden rounded-pill bg-surface-2">
        <View
          className={`h-3 rounded-pill ${barTone[r.state]}`}
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </View>
    </Card>
  );
}

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className={`min-h-14 flex-row items-center justify-between gap-4 py-3 ${last ? '' : 'border-b border-line'}`}
    >
      <Text variant="body" tone="ink-600">
        {label}
      </Text>
      <Text variant="body" className="min-w-0 flex-1 text-right" tabular>
        {value}
      </Text>
    </View>
  );
}

function MarkRenewedSheet({
  r,
  today,
  onClose,
}: {
  r: RenewalNow;
  today: string;
  onClose: () => void;
}) {
  const { t, language } = useUi();
  const [doneOn, setDoneOn] = useState(today);
  const [amount, setAmount] = useState(
    r.amount_paise !== null ? formatMoney(r.amount_paise).replace('₹', '') : '',
  );
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const paise = amount.trim() ? parseRupees(amount) : null;
    if (amount.trim() && paise === null) {
      setError(t('renewalForm.amountError'));
      return;
    }
    const next = markRenewed(db, r, doneOn, paise);
    onClose();
    toast({
      message: next
        ? t('renewal.renewedNext', { date: formatDate(next, language) })
        : t('renewal.renewedDone'),
      action: { label: t('renewal.undo'), onPress: () => undoRenewed(db, r.id, r.amount_paise) },
    });
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('renewal.markRenewed')}
      footer={<Button label={t('common.save')} block onPress={save} />}
    >
      <View className="gap-4">
        <DateField label={t('renewal.paidOn')} value={doneOn} onChange={setDoneOn} max={today} />
        <TextField
          label={t('renewal.paid')}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="₹"
          error={error}
        />
      </View>
    </BottomSheet>
  );
}

export function RenewalDetailScreen({ id }: { id: string }) {
  const { t, language } = useUi();
  const large = useLarge();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const settings = useReminderSettings();
  const userId = useSession((s) => s.session?.user.id ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const r = useMemo(() => getRenewal(db, id, today), [id, today, version]);
  const [sheet, setSheet] = useState<'actions' | 'delete' | 'timing' | 'renew' | 'move' | null>(
    null,
  );
  const { family, writable, canEdit: canEditVault } = useFamily();

  const back = <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />;
  if (!r) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">{back}</View>
        <Text variant="bodyL" className="mt-8">
          {t('renewal.notFound')}
        </Text>
      </SafeAreaView>
    );
  }

  const group = renewalGroup(r.kind);
  const offsets = r.reminder_offsets ?? settings.offsets[group];
  const insurance = r.kind === 'vehicle_insurance' || r.kind === 'health_insurance';
  const sub = r.itemName ? [r.itemName, r.itemDetail].filter(Boolean).join(' · ') : null;
  const shared = family?.id === r.vault_id ? family : null;
  const rows = [
    r.provider ? { label: t('renewal.provider'), value: r.provider } : null,
    r.reference_no
      ? {
          label: insurance ? t('renewal.policyNo') : t('renewalForm.referenceNo'),
          value: r.reference_no,
        }
      : null,
    r.amount_paise !== null
      ? {
          label: insurance ? t('renewal.premium') : t('renewal.amount'),
          value: formatMoney(r.amount_paise),
        }
      : null,
    { label: t('renewal.repeats'), value: capitalise(repeatText(r.repeat, t)) },
    family ? { label: t('family.vault'), value: shared ? family.name : t('family.me') } : null,
  ].filter((x) => x !== null);
  const finished = r.state === 'done';
  const canEdit = canEditVault(r.vault_id);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-3 pt-4">
          {back}
          <View className="flex-1 items-center">
            <Text
              accessibilityRole="header"
              variant="headline"
              className="text-center"
              numberOfLines={2}
            >
              {r.title}
            </Text>
            {sub ? (
              <Text variant="body" tone="ink-600" numberOfLines={1}>
                {sub}
              </Text>
            ) : null}
          </View>
          {canEdit ? (
            <IconButton
              icon={Ellipsis}
              label={t('common.more')}
              onPress={() => setSheet('actions')}
            />
          ) : (
            <View className="w-12" />
          )}
        </View>

        {finished ? (
          <Card className="bg-surface-2">
            <Text variant="body">
              {t('renewal.finished', { date: formatDate(r.last_done_on ?? r.due_on, language) })}
            </Text>
          </Card>
        ) : (
          <Hero r={r} today={today} />
        )}

        <Card className="py-2">
          {rows.map((row, i) => (
            <InfoRow key={row.label} {...row} last={i === rows.length - 1} />
          ))}
        </Card>

        {!finished && canEdit ? (
          <ReminderChips offsets={offsets} onEdit={() => setSheet('timing')} />
        ) : null}
        {!finished && shared ? (
          <RecipientsCard
            family={shared}
            name={r.title}
            picked={r.remind_user_ids}
            readOnly={!canEdit}
            onSave={(ids) => setRenewalRecipients(db, r.id, ids)}
          />
        ) : null}

        <DocumentsSection
          owner={{ kind: 'renewal', id: r.id, name: r.title }}
          readOnly={!canEdit}
        />

        <Card className="gap-2">
          <Text variant="headline" accessibilityRole="header">
            {t('renewal.history')}
          </Text>
          {r.history.length ? (
            r.history.map((h) => (
              <Text key={`${h.done_on}-${h.due_on}`} variant="body" tone="ink-600" tabular>
                {[
                  t('renewal.historyItem', { date: formatDate(h.done_on, language) }),
                  h.amount_paise !== null ? formatMoney(h.amount_paise) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ))
          ) : (
            <Text variant="body" tone="ink-600">
              {t('renewal.noHistory')}
            </Text>
          )}
        </Card>
      </ScrollView>

      {!finished ? (
        <View className={`${large ? 'flex-col-reverse gap-2' : 'flex-row gap-3'} px-4 pb-2 pt-3`}>
          <View className={large ? '' : 'flex-1'}>
            <Button
              label={t('renewal.snooze')}
              variant="secondary"
              block
              onPress={() => {
                snoozeUntilTomorrow('renewals', r.id, getReminderSettings(db, userId));
                void rescheduleReminders();
                toast({ message: t('renewal.snoozed') });
              }}
            />
          </View>
          {canEdit ? (
            <View className={large ? '' : 'flex-1'}>
              <Button label={t('renewal.markRenewed')} block onPress={() => setSheet('renew')} />
            </View>
          ) : null}
        </View>
      ) : null}

      <ReminderTimingSheet
        visible={sheet === 'timing'}
        onClose={() => setSheet(null)}
        group={group}
        value={offsets}
        subtitle={t('reminders.subtitleDue', {
          name: r.title,
          date: formatDate(r.due_on, language),
        })}
        onSave={(o, forAll) => setRenewalReminders(db, r.id, forAll ? null : o)}
      />
      {sheet === 'move' ? (
        <MoveSheet kind="renewal" row={r} name={r.title} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'renew' ? (
        <MarkRenewedSheet r={r} today={today} onClose={() => setSheet(null)} />
      ) : null}

      <BottomSheet visible={sheet === 'actions'} onClose={() => setSheet(null)} title={r.title}>
        <View className="gap-1">
          <ActionRow
            icon={Pencil}
            label={t('renewal.edit')}
            onPress={() => {
              setSheet(null);
              router.push({ pathname: '/renewals/[id]/edit', params: { id: r.id } });
            }}
          />
          {writable && !r.item_id ? (
            <ActionRow
              icon={ArrowRightLeft}
              label={t(shared ? 'family.moveToMe' : 'family.moveToFamily')}
              onPress={() => setSheet('move')}
            />
          ) : null}
          <ActionRow
            icon={Trash2}
            label={t('renewal.delete')}
            destructive
            onPress={() => setSheet('delete')}
          />
        </View>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'delete'}
        onClose={() => setSheet(null)}
        title={t('renewal.delete')}
      >
        <Text variant="body" tone="ink-600">
          {t('renewal.deleteConfirm', { name: r.title })}
        </Text>
        <View className="mt-6 gap-3">
          <Button
            label={t('common.delete')}
            variant="destructive"
            block
            onPress={() => {
              setSheet(null);
              deleteRenewal(db, r.id);
              toast({ message: t('renewal.deleted', { name: r.title }) });
              goBack();
            }}
          />
          <Button
            label={t('common.cancel')}
            variant="secondary"
            block
            onPress={() => setSheet(null)}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
