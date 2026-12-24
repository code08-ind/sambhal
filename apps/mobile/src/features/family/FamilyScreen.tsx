// Family (Designs/Family, Family - No vault; Design Doc 6.7): the vault, its members and who gets
// reminders, or what a family vault gives and the two ways into one.
import { formatDate, localDay } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useSession } from '@/auth/session';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { loadPlan, usePlan } from '@/features/plans/model';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { TabScreen } from '@/features/shell/TabScreen';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, StatusChip, SwitchTrack, Text, toast, useUi } from '@/ui';
import {
  Bell,
  HandHeart,
  HeartHandshake,
  Lock,
  LogOut,
  Pencil,
  QrCode,
  User,
  UserPlus,
  Users,
  X,
} from '@/ui/icons';
import { Avatar, AvatarStack } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';
import { InviteSheet } from './InviteSheet';
import { JoinSheet } from './JoinSheet';
import { type Family, familyStats, firstName, MAX_MEMBERS, type Member } from './model';
import { NameSheet } from './NameSheet';
import {
  cancelInvite,
  createFamily,
  leaveFamily,
  renameFamily,
  updateMember,
  type WaitingInvite,
  waitingInvites,
} from './server';
import { useAct } from './useAct';
import { useFamily } from './useFamily';

/** How often to ask whether an invite was used, while somebody is looking */
export const LOOK_MS = 5000;

export function FamilyScreen() {
  const { t } = useUi();
  const { family } = useFamily();
  // Others change the family on their phones: up to date when this is opened, not a minute later
  useFocusEffect(useCallback(() => void syncNow(), []));
  return (
    <TabScreen title={t('family.title')}>
      {family ? <Vault family={family} /> : <NoVault />}
    </TabScreen>
  );
}

function NoVault() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id ?? '');
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null);
  // Bought a moment ago on the website: asked when this is opened. Not known yet: the server decides.
  const plan = usePlan((s) => s.status?.plan);
  useFocusEffect(useCallback(() => void loadPlan().catch(() => undefined), []));
  const points = [
    [Bell, 'pointReminders'],
    [HandHeart, 'pointParents'],
    [Lock, 'pointPrivate'],
  ] as const;
  const suggested = () => {
    const name = db
      .select({ n: profiles.display_name })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .get()
      ?.n.trim();
    return name ? t('family.nameDefault', { name: name.split(/\s+/).pop()! }) : '';
  };
  return (
    <View className="gap-4">
      <Card className="gap-3">
        <View
          className="flex-row"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View className="h-11 w-11 items-center justify-center rounded-pill bg-brand-50">
            <User size={24} color={palette.brand600} />
          </View>
          <View className="-ml-2 h-11 w-11 items-center justify-center rounded-pill border-2 border-surface bg-expiring-50">
            <HeartHandshake size={24} color={palette.expiring700} />
          </View>
          <View className="-ml-2 h-11 w-11 items-center justify-center rounded-pill border-2 border-surface bg-covered-50">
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
      {plan && plan !== 'family' ? (
        <PaidOnly title={t('family.paid')} body={t('family.paidBody')} />
      ) : (
        <View className="gap-2">
          <Button label={t('family.create')} block onPress={() => setSheet('create')} />
          <Text variant="body" tone="ink-600" className="text-center">
            {t('family.createHint')}
          </Text>
        </View>
      )}
      <View className="gap-2">
        <Button
          label={t('family.join')}
          variant="secondary"
          block
          icon={<QrCode size={20} color={palette.ink900} />}
          onPress={() => setSheet('join')}
        />
        <Text variant="body" tone="ink-600" className="text-center">
          {t('family.joinHint')}
        </Text>
      </View>
      {sheet === 'create' ? (
        <NameSheet
          title={t('family.create')}
          action={t('family.createAction')}
          start={suggested()}
          save={createFamily}
          onDone={(name) => toast({ message: t('family.created', { name }) })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'join' ? <JoinSheet onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

/** "Member · Simple Mode · Helped by Amit" */
export function useMemberLine() {
  const { t } = useUi();
  return (m: Member) =>
    [
      t(`family.role.${m.role}`),
      m.simple ? t('family.simpleMode') : null,
      m.helper ? t('family.helpedBy', { name: firstName(m.helper.name) }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
}

function MemberRow({
  family,
  member,
  index,
  last,
}: {
  family: Family;
  member: Member;
  index: number;
  last: boolean;
}) {
  const { t } = useUi();
  const line = useMemberLine()(member);
  const { busy, act } = useAct({ toastErrors: true });
  const mine = member.id === family.me.id;
  const canSwitch = mine || (family.canManage && member.role !== 'owner');
  return (
    <View className={`flex-row items-center gap-3 ${last ? '' : 'border-b border-line'}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${member.name}${mine ? ` (${t('family.you')})` : ''}, ${line}`}
        onPress={() => router.push({ pathname: '/family/[id]', params: { id: member.id } })}
        className="min-h-14 flex-1 flex-row items-center gap-3 py-3 active:opacity-80"
      >
        <Avatar name={member.name} index={index} />
        <View className="flex-1">
          <Text variant="headline">
            {mine ? `${member.name} (${t('family.you')})` : member.name}
          </Text>
          <Text variant="body" tone="ink-600">
            {line}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('family.remindersFor', { name: member.name })}
        accessibilityState={{ checked: member.getsReminders, disabled: !canSwitch, busy }}
        disabled={!canSwitch || busy}
        onPress={() =>
          void act(() => updateMember(family.id, member.id, { reminders: !member.getsReminders }))
        }
        className={`min-h-12 justify-center ${canSwitch && !busy ? '' : 'opacity-50'}`}
      >
        <SwitchTrack value={member.getsReminders} />
      </Pressable>
    </View>
  );
}

function Vault({ family }: { family: Family }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const [sheet, setSheet] = useState<'invite' | 'rename' | 'leave' | null>(null);
  const [waiting, setWaiting] = useState<WaitingInvite[]>([]);
  const [reload, setReload] = useState(0);
  const { busy, error, act, setError } = useAct();
  const invites = useAct({ toastErrors: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const stats = useMemo(() => familyStats(db, family.id, today), [family.id, today, version]);

  // An invite that was here and is gone, and wasn't cancelled here, was used: whoever read the list
  // first, the new member is fetched
  const known = useRef<string[]>([]);
  const take = useCallback((list: WaitingInvite[]) => {
    const ids = list.map((w) => w.id);
    const used = known.current.some((id) => !ids.includes(id));
    known.current = ids;
    setWaiting(list);
    if (used) void syncNow();
  }, []);

  useEffect(() => {
    if (!family.canManage) return;
    let gone = false;
    void waitingInvites(family.id).then((list) => {
      if (list && !gone) take(list);
    });
    return () => {
      gone = true;
    };
  }, [family.id, family.canManage, version, reload, take]);

  // An invite was sent: as soon as it is used, the new member is brought here
  const watching = family.canManage && (waiting.length > 0 || sheet === 'invite');
  useFocusEffect(
    useCallback(() => {
      if (!watching) return;
      let gone = false;
      const look = async () => {
        if (AppState.currentState === 'background') return;
        const list = await waitingInvites(family.id);
        if (list && !gone) take(list);
      };
      void look();
      const timer = setInterval(() => void look(), LOOK_MS);
      return () => {
        gone = true;
        clearInterval(timer);
      };
    }, [watching, family.id, take]),
  );

  const count = family.members.length;
  const shownWaiting = family.canManage ? waiting : [];
  const alone = count === 1;
  const mustHandOver = family.me.role === 'owner' && !alone;
  const close = () => {
    setSheet(null);
    setError(null);
  };

  return (
    <View className="gap-4">
      <Card className="gap-4">
        <Text variant="title" accessibilityRole="header">
          {family.name}
        </Text>
        <View className="flex-row items-center justify-between gap-3">
          <AvatarStack names={family.members.map((m) => m.name)} />
          {family.canManage && count < MAX_MEMBERS ? (
            <Button
              label={t('family.invite')}
              variant="tonal"
              size="M"
              icon={<UserPlus size={18} color={palette.brand700} />}
              onPress={() => setSheet('invite')}
            />
          ) : null}
        </View>
        <Text variant="body" tone="ink-600">
          {t('family.counts', {
            count,
            items: t('family.sharedItems', { count: stats.items }),
          })}
        </Text>
      </Card>

      <View className="flex-row items-end justify-between gap-3 px-1 pt-2">
        <Text variant="headline" accessibilityRole="header">
          {t('family.members')}
        </Text>
        <Text variant="label" tone="ink-600">
          {t('family.getsReminders')}
        </Text>
      </View>
      <Card className="py-1">
        {family.members.map((m, i) => (
          <MemberRow
            key={m.id}
            family={family}
            member={m}
            index={i}
            last={i === count - 1 && !shownWaiting.length}
          />
        ))}
        {shownWaiting.map((w, i) => (
          <View
            key={w.id}
            className={`min-h-14 flex-row items-center gap-3 py-3 ${i < shownWaiting.length - 1 ? 'border-b border-line' : ''}`}
          >
            <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
              <UserPlus size={20} color={palette.ink600} />
            </View>
            <View className="flex-1 gap-1">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text variant="headline">{t('family.invited')}</Text>
                <StatusChip status="expiring" label={t('family.pending')} />
              </View>
              <Text variant="body" tone="ink-600">
                {t('family.inviteEnds', {
                  role: t(`family.role.${w.role}`),
                  date: formatDate(localDay(w.expires_at), language),
                })}
              </Text>
            </View>
            <IconButton
              icon={X}
              label={t('family.cancelInvite')}
              onPress={() =>
                void invites.act(
                  () => cancelInvite(w.id),
                  () => {
                    known.current = known.current.filter((id) => id !== w.id);
                    setWaiting((list) => list.filter((x) => x.id !== w.id));
                    toast({ message: t('family.inviteCancelled') });
                  },
                )
              }
            />
          </View>
        ))}
      </Card>

      <View className="flex-row gap-3">
        <Card className="flex-1 gap-2">
          <Text variant="body" tone="ink-600">
            {t('family.shared')}
          </Text>
          <Text variant="metricXl" tabular>
            {String(stats.items)}
          </Text>
          <Text variant="body" tone="ink-600">
            {t('family.across', { count })}
          </Text>
        </Card>
        <Card className="flex-1 gap-2">
          <Text variant="body" tone="ink-600">
            {t('family.expiringMonth')}
          </Text>
          <Text variant="metricXl" tabular>
            {String(stats.expiring)}
          </Text>
          <StatusChip
            status={stats.expiring ? 'expiring' : 'covered'}
            label={stats.expiring ? t('family.needsAction') : t('family.allGood')}
          />
        </Card>
      </View>

      {family.canManage ? (
        <Button
          label={t('family.rename')}
          variant="secondary"
          block
          icon={<Pencil size={18} color={palette.ink900} />}
          onPress={() => setSheet('rename')}
        />
      ) : null}
      <Button
        label={t('family.leave')}
        variant="destructive"
        block
        icon={<LogOut size={18} color={palette.expired700} />}
        onPress={() => setSheet('leave')}
      />

      {sheet === 'invite' ? (
        <InviteSheet
          family={family}
          onClose={() => {
            close();
            setReload((n) => n + 1);
          }}
        />
      ) : null}
      {sheet === 'rename' ? (
        <NameSheet
          title={t('family.rename')}
          action={t('common.save')}
          start={family.name}
          save={(name) => renameFamily(family.id, name)}
          onDone={() => {
            close();
            toast({ message: t('family.renamed') });
          }}
          onClose={close}
        />
      ) : null}
      {sheet === 'leave' ? (
        <ConfirmDialog
          icon={LogOut}
          title={
            mustHandOver
              ? t('family.leaveOwnerTitle')
              : t(alone ? 'family.leaveAloneTitle' : 'family.leaveTitle', { name: family.name })
          }
          body={
            mustHandOver
              ? t('family.leaveOwnerBody')
              : alone
                ? t('family.leaveAloneBody')
                : t('family.leaveBody', { count: stats.items })
          }
          action={
            mustHandOver
              ? undefined
              : alone
                ? t('family.leaveAloneAction')
                : t('family.leaveAction')
          }
          busy={busy}
          error={error}
          onClose={close}
          onConfirm={() =>
            void act(
              () => leaveFamily(family.id),
              () => toast({ message: t('family.left', { name: family.name }) }),
            )
          }
        />
      ) : null}
    </View>
  );
}
