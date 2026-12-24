// Claim status (Designs/Claim Tracking; FR-CLM-5): the timeline (kit sent, technician visited,
// resolved, rejected), the complaint number with copy, notes, Add update and Mark resolved.
import { goBack } from '@/lib/nav';
import { formatDate } from '@sambhal/shared';
import { router } from 'expo-router';
import { setStringAsync } from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { ItemIcon } from '@/features/items/ItemIcon';
import { asCategory } from '@/features/items/model';
import { useTheme } from '@/theme/ThemeProvider';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  ChipRow,
  IconButton,
  Text,
  TextField,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, Copy, Pencil } from '@/ui/icons';
import { addClaimUpdate, type ClaimStatus, getClaim, isOpen, setTicket, timeline } from './model';

type UpdateChoice = 'technician_visited' | 'resolved' | 'rejected' | 'note';

function UpdateSheet({
  onClose,
  onSave,
  current,
}: {
  onClose: () => void;
  onSave: (status: ClaimStatus | null, note: string) => void;
  current: ClaimStatus;
}) {
  const { t } = useUi();
  const [choice, setChoice] = useState<UpdateChoice>(
    current === 'open' ? 'technician_visited' : 'resolved',
  );
  const [note, setNote] = useState('');
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('claim.addUpdate')}
      footer={
        <Button
          label={t('common.save')}
          block
          onPress={() => onSave(choice === 'note' ? null : choice, note)}
        />
      }
    >
      <View className="gap-4">
        <Text variant="label">{t('claim.whatHappened')}</Text>
        <ChipRow>
          {(['technician_visited', 'resolved', 'rejected', 'note'] as const).map((c) => (
            <Chip
              key={c}
              role="radio"
              label={c === 'note' ? t('claim.noteOnly') : t(`claim.${c}`)}
              selected={choice === c}
              onPress={() => setChoice(c)}
            />
          ))}
        </ChipRow>
        <TextField
          label={t('claim.note')}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={1000}
        />
      </View>
    </BottomSheet>
  );
}

export function ClaimStatusScreen({ id }: { id: string }) {
  const { t, language } = useUi();
  const { palette, name: theme } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const d = useMemo(() => getClaim(db, id), [id, version]);
  const [sheet, setSheet] = useState<'update' | 'ticket' | null>(null);
  const [ticket, setTicketText] = useState('');

  const back = <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />;
  if (!d) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">{back}</View>
        <Text variant="bodyL" className="mt-8">
          {t('claim.notFound')}
        </Text>
      </SafeAreaView>
    );
  }
  const { claim, events, item } = d;
  const whatNow = () => router.push({ pathname: '/claims/[id]/refused', params: { id } });
  const steps = timeline(d);
  const notes = events.filter((e) => e.note).map((e) => e.note as string);
  const short = (date: string) => {
    const full = formatDate(date, language);
    return date.slice(0, 4) === today.slice(0, 4) ? full.split(' ').slice(0, 2).join(' ') : full;
  };
  const stepLabel = (key: (typeof steps)[number]['key']) =>
    key === 'sent' ? t('claim.sent') : t(`claim.${key}`);
  const stepSub = (s: (typeof steps)[number]) => {
    if (s.key === 'sent' && s.date)
      return s.channel
        ? `${formatDate(s.date, language)}, ${t(`claim.channel.${s.channel}`)}`
        : formatDate(s.date, language);
    if (s.date) return short(s.date);
    if (s.state === 'current' && s.key === 'resolved') return t('claim.waiting');
    return null;
  };
  // Rejected only shows as a step once it happened, or greyed at the end
  const shown = claim.status === 'rejected' ? steps.filter((s) => s.key !== 'resolved') : steps;

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-4 pt-4">
          {back}
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('claim.statusTitle')}
          </Text>
        </View>

        {item ? (
          <Card className="flex-row items-center gap-4">
            <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
              <ItemIcon
                name={item.name}
                category={asCategory(item.category)}
                size={26}
                color={theme === 'dark' ? palette.brand600 : palette.brand700}
              />
            </View>
            <View className="flex-1">
              <Text variant="headline">{item.name}</Text>
              {item.model ? (
                <Text variant="body" tone="ink-600">
                  {t('claim.modelLine', { model: item.model })}
                </Text>
              ) : null}
            </View>
          </Card>
        ) : null}

        <Card className="gap-0">
          {shown.map((s, i) => {
            const sub = stepSub(s);
            const last = i === shown.length - 1;
            return (
              <View
                key={s.key}
                accessible
                accessibilityLabel={[stepLabel(s.key), sub].filter(Boolean).join(', ')}
                accessibilityState={{ checked: s.state === 'done' }}
                className="flex-row gap-4"
              >
                <View className="items-center">
                  <View
                    className={`h-6 w-6 rounded-pill ${s.state === 'done' ? 'bg-covered-dot' : s.state === 'current' ? 'border-2 border-covered-dot bg-surface' : 'bg-line'}`}
                  />
                  {!last ? (
                    <View
                      className={`w-0.5 flex-1 ${s.state === 'done' ? 'bg-covered-dot' : 'bg-line'}`}
                      style={{ minHeight: 28 }}
                    />
                  ) : null}
                </View>
                <View className={`flex-1 gap-0.5 ${last ? '' : 'pb-5'}`}>
                  <Text
                    variant="bodyL"
                    weight={s.state === 'todo' ? '400' : '600'}
                    tone={
                      s.state === 'current'
                        ? 'brand-700'
                        : s.state === 'todo'
                          ? 'ink-600'
                          : 'ink-900'
                    }
                  >
                    {stepLabel(s.key)}
                  </Text>
                  {sub ? (
                    <Text variant="body" tone="ink-600">
                      {sub}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>

        <Card className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              claim.ticket_no
                ? `${t('claim.complaintNo')}: ${claim.ticket_no}`
                : t('claim.addComplaintNo')
            }
            onPress={() => {
              setTicketText(claim.ticket_no ?? '');
              setSheet('ticket');
            }}
            className="flex-1 gap-1"
          >
            <Text variant="label" tone="ink-600">
              {t('claim.complaintNo')}
            </Text>
            <Text variant="headline" tone={claim.ticket_no ? 'ink-900' : 'brand-700'}>
              {claim.ticket_no ?? t('claim.addComplaintNo')}
            </Text>
          </Pressable>
          {claim.ticket_no ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('claim.copy')}
              onPress={async () => {
                await setStringAsync(claim.ticket_no ?? '');
                toast({ message: t('claim.copied') });
              }}
              className="h-12 w-12 items-center justify-center rounded-pill bg-surface-2"
            >
              <Copy size={20} color={palette.ink900} strokeWidth={1.75} />
            </Pressable>
          ) : (
            <Pencil size={20} color={palette.brand700} />
          )}
        </Card>

        {notes.length ? (
          <Card className="gap-1">
            <Text variant="label" tone="ink-600">
              {t('claim.notes')}
            </Text>
            {notes.map((n, i) => (
              <Text key={i} variant="body">
                {n}
              </Text>
            ))}
          </Card>
        ) : null}
      </ScrollView>

      {isOpen(claim) ? (
        <View className="flex-row gap-3 px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button
              label={t('claim.addUpdate')}
              variant="tonal"
              block
              onPress={() => setSheet('update')}
            />
          </View>
          <View className="flex-1">
            <Button
              label={t('claim.markResolved')}
              block
              onPress={() => {
                addClaimUpdate(db, claim, { status: 'resolved' }, today);
                toast({ message: t('claim.updated') });
              }}
            />
          </View>
        </View>
      ) : null}

      {claim.status === 'rejected' && item ? (
        // Add update too: a brand can change its mind after the complaint letter
        <View className="flex-row gap-3 px-4 pb-2 pt-3">
          <View className="flex-1">
            <Button
              label={t('claim.addUpdate')}
              variant="tonal"
              block
              onPress={() => setSheet('update')}
            />
          </View>
          <View className="flex-1">
            <Button label={t('complaint.whatNow')} block onPress={whatNow} />
          </View>
        </View>
      ) : null}

      {sheet === 'update' ? (
        <UpdateSheet
          current={claim.status}
          onClose={() => setSheet(null)}
          onSave={(status, note) => {
            addClaimUpdate(db, claim, { status: status ?? claim.status, note }, today);
            setSheet(null);
            // A refusal opens "What you can do", which says it plainly: no toast over its header
            if (status === 'rejected') whatNow();
            else toast({ message: t('claim.updated') });
          }}
        />
      ) : null}
      <BottomSheet
        visible={sheet === 'ticket'}
        onClose={() => setSheet(null)}
        title={t('claim.complaintNo')}
        footer={
          <Button
            label={t('common.save')}
            block
            onPress={() => {
              setTicket(db, claim.id, ticket);
              setSheet(null);
            }}
          />
        }
      >
        <TextField
          label={t('claim.complaintNo')}
          value={ticket}
          onChangeText={setTicketText}
          autoCapitalize="characters"
          autoFocus
        />
      </BottomSheet>
    </SafeAreaView>
  );
}
