// Item Detail (Designs/Item Detail; 06_DESIGN_DOC.md section 6.3). The hero shows the item's photo, or
// its icon until it has one.
import { filesOf, notLockedYet } from '@/features/backup/model';
import { LockedScreen } from '@/features/private/LockGate';
import { goBack } from '@/lib/nav';
import {
  coverageGroup,
  coverageTitle,
  formatDate,
  formatMoney,
  localDay,
  timeLeft,
} from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useTheme } from '@/theme/ThemeProvider';
import {
  Button,
  Card,
  CoverageBars,
  IconButton,
  PhotoViewer,
  StatusChip,
  Text,
  toast,
  useUi,
  Stagger,
} from '@/ui';
import { ArrowLeft, Camera, ChevronRight, Ellipsis, Lock, LockOpen, Sparkles } from '@/ui/icons';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { useFamily } from '@/features/family/useFamily';
import { bringHere } from '@/features/backup/engine';
import { turnOffPrivate } from '@/features/private/model';
import { syncNow } from '@/sync/runner';
import { MoveSheet } from '@/features/family/MoveSheet';
import { setItemRecipients } from '@/features/family/model';
import { RecipientsCard } from '@/features/family/Recipients';
import { documentsFor } from '@/features/capture/documents';
import { DocumentsSection } from '@/features/capture/DocumentsSection';
import { loadAskStatus, useAsk } from '@/features/ask/model';
import { claimsForItem, isOpen } from '@/features/claims/model';
import { RenewalCard } from '@/features/renewals/RenewalCard';
import { renewalsForItem } from '@/features/renewals/model';
import { serviceFor } from '@/features/service/model';
import { ReminderChips } from '@/reminders/ReminderChips';
import { ReminderTimingSheet } from '@/reminders/ReminderTimingSheet';
import { useReminderSettings } from '@/reminders/settings';
import { ItemActionsSheet } from './ItemActionsSheet';
import { ItemIcon } from './ItemIcon';
import { Photo, PhotoSheet } from './ItemPhoto';
import { type CoverageNow, getItem, setCoverageReminders } from './model';
import { saveItemPhoto, useItemPhoto } from './photo';

const barTone: Record<CoverageNow['status'], string> = {
  covered: 'bg-covered-dot',
  expiring: 'bg-expiring-dot',
  expired: 'bg-expired-dot',
};

function Stat({ label, value }: { label: string; value: string }) {
  const { simple } = useUi();
  const width = simple ? 'min-w-full' : value.length > 11 ? 'min-w-[45%]' : 'min-w-24';
  return (
    // A long amount gets half the row, so it isn't broken in the middle
    <View className={`flex-1 gap-1 rounded-lg bg-surface px-2.5 py-3.5 ${width}`}>
      <Text variant="label" tone="ink-600">
        {label}
      </Text>
      <Text variant="body" weight="500" tabular>
        {value}
      </Text>
    </View>
  );
}

function LeadCard({ c, onPress }: { c: CoverageNow; onPress: () => void }) {
  const { t, language, simple } = useUi();
  const date = formatDate(c.ends_on, language);
  const ended = c.status === 'expired';
  const beside = ended || (!simple && c.daysLeft < 1000);
  const label = ended
    ? t('coverage.a11yExpired', { kind: coverageTitle(c, t), date })
    : t('coverage.a11y', {
        kind: coverageTitle(c, t),
        days: c.daysLeft,
        date,
        percent: Math.round(c.share * 100),
      });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Card className="gap-4">
        <View className="flex-row items-center justify-between gap-3">
          <Text variant="title" className="flex-1">
            {coverageTitle(c, t)}
          </Text>
          <StatusChip status={c.status} label={t(`status.${c.status}`)} />
        </View>
        {/* Four digits leave no room for the gaps between the bars */}
        <View className={beside ? 'flex-row items-end justify-between gap-4' : 'gap-4'}>
          <View className={beside ? 'flex-1 flex-row' : 'flex-row'}>
            <CoverageBars share={c.share} status={c.status} accessibilityLabel="" fit />
          </View>
          {!ended ? (
            <View className={beside ? 'items-end' : 'flex-row items-baseline gap-2'}>
              <Text variant="metricXl" tabular>
                {String(c.daysLeft)}
              </Text>
              <Text variant="headline">{t('itemDetail.days', { count: c.daysLeft })}</Text>
            </View>
          ) : null}
        </View>
        <Text variant="body" tone="ink-600" className={ended ? '' : 'text-right'}>
          {ended ? t('itemDetail.endedOn', { date }) : t('coverage.coveredUntil', { date })}
        </Text>
      </Card>
    </Pressable>
  );
}

function OtherCoverage({ c, onPress }: { c: CoverageNow; onPress: () => void }) {
  const { t, language } = useUi();
  const ended = c.status === 'expired';
  const right = ended
    ? t('itemDetail.endedOn', { date: formatDate(c.ends_on, language) })
    : timeLeft(c.daysLeft, t);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${coverageTitle(c, t)}, ${right}`}
      onPress={onPress}
    >
      <Card className="gap-4">
        <View className="flex-row items-center justify-between gap-3">
          <Text variant="headline" className="flex-1">
            {coverageTitle(c, t)}
          </Text>
          <Text variant="body" tone="ink-600">
            {right}
          </Text>
        </View>
        <View className="h-3 overflow-hidden rounded-pill bg-surface-2">
          <View
            className={`h-3 rounded-pill ${barTone[c.status]}`}
            style={{ width: `${Math.round(c.share * 100)}%` }}
          />
        </View>
      </Card>
    </Pressable>
  );
}

export function ItemDetailScreen({ id }: { id: string }) {
  const { t, language } = useUi();
  const { name, palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const detail = useMemo(() => getItem(db, id, today), [id, today, version]);
  const canAsk = useAsk((s) => s.status?.available === true);
  useEffect(() => void loadAskStatus().catch(() => undefined), []);
  const [actions, setActions] = useState(false);
  const [timing, setTiming] = useState(false);
  const [moving, setMoving] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  const { family, writable, canEdit: canEditVault } = useFamily();
  const settings = useReminderSettings();
  const claims = useMemo(
    () => claimsForItem(db, id),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [id, version],
  );
  const services = useMemo(
    () => serviceFor(db, id).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [id, version],
  );
  const renewals = useMemo(
    () => renewalsForItem(db, id, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [id, today, version],
  );

  const cover = detail?.item.cover_document_id ?? null;
  const photo = useItemPhoto(cover);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [viewing, setViewing] = useState(false);
  // An older item's photo may be only in the backup
  useEffect(() => {
    if (cover && !photo) void bringHere([cover]);
  }, [cover, photo]);

  /** Its bills that still have a readable copy in the backup */
  const unlocked = useMemo(
    () => (detail?.item.sealed ? notLockedYet(filesOf(db, id)) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [id, detail, version],
  );

  const back = <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />;
  if (!detail) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">{back}</View>
        <Text variant="bodyL" className="mt-8">
          {t('itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }

  const { item, coverages, lead } = detail;
  const isPrivate = !!item.sealed;

  // Extra private, and this phone doesn't have the key yet
  if (item.locked) return <LockedScreen />;
  const shared = family?.id === item.vault_id ? family : null;
  const canEdit = canEditVault(item.vault_id);
  const editCoverage = (coverageId?: string) =>
    canEdit &&
    router.push({
      pathname: '/items/[id]/coverage',
      params: coverageId ? { id, coverageId } : { id },
    });
  const changed = item.status_changed_at ?? item.updated_at;
  const stats = [
    item.purchase_date
      ? { label: t('itemDetail.bought'), value: formatDate(item.purchase_date, language) }
      : null,
    item.price_paise !== null
      ? { label: t('itemDetail.price'), value: formatMoney(item.price_paise) }
      : null,
    item.store_name ? { label: t('itemDetail.store'), value: item.store_name } : null,
    family ? { label: t('family.vault'), value: shared ? shared.name : t('family.me') } : null,
  ].filter((s) => s !== null);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <Stagger>
          <View className="flex-row items-center gap-3 pt-4">
            {back}
            <View className="flex-1 items-center">
              <Text
                accessibilityRole="header"
                variant="headline"
                className="text-center"
                numberOfLines={2}
              >
                {item.name}
              </Text>
              {item.model ? (
                <Text variant="body" tone="ink-600">
                  {item.model}
                </Text>
              ) : null}
            </View>
            {canEdit ? (
              <IconButton
                icon={Ellipsis}
                label={t('common.more')}
                onPress={() => setActions(true)}
              />
            ) : (
              <View className="w-11" />
            )}
          </View>

          <View className={`${photo ? 'h-44' : 'h-28'} overflow-hidden rounded-xl bg-surface`}>
            <View
              className="flex-1 items-center justify-center"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {photo ? (
                <Photo uri={photo} />
              ) : (
                <ItemIcon
                  name={item.name}
                  category={item.category}
                  size={48}
                  color={name === 'dark' ? palette.brand600 : palette.brand700}
                  strokeWidth={1.25}
                />
              )}
              {isPrivate ? (
                <View className="absolute bottom-3 left-3 h-8 w-8 items-center justify-center rounded-pill bg-brand-600">
                  <Lock size={16} color={palette.onPrimary} strokeWidth={2} />
                </View>
              ) : null}
            </View>
            {photo ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('photo.open')}
                onPress={() => setViewing(true)}
                className="absolute inset-0"
              />
            ) : null}
            {canEdit && !cover ? (
              <View className="absolute bottom-3 right-3">
                <IconButton
                  icon={Camera}
                  label={t('photo.add')}
                  onPress={() => setPhotoSheet(true)}
                />
              </View>
            ) : null}
          </View>

          {isPrivate ? (
            <View className="flex-row">
              <View className="flex-row items-center gap-2 rounded-pill bg-brand-50 px-3 py-1.5">
                <Lock size={16} color={palette.brand700} />
                <Text variant="label" weight="600" tone="brand-700">
                  {t('private.chip')}
                </Text>
              </View>
            </View>
          ) : null}

          {item.status !== 'active' || item.archived_at ? (
            <Card className="gap-3 bg-surface-2">
              <Text variant="body">
                {item.archived_at
                  ? t('itemDetail.archivedNote', {
                      date: formatDate(localDay(item.archived_at), language),
                    })
                  : t('itemDetail.inactive', {
                      state: t(`items.state.${item.status}`),
                      date: formatDate(localDay(changed), language),
                    })}
              </Text>
            </Card>
          ) : null}

          {canEdit ? null : (
            <Card className="bg-surface-2">
              <Text variant="body">{t('family.viewOnly')}</Text>
            </Card>
          )}

          {stats.length ? (
            <View className="flex-row flex-wrap gap-2">
              {stats.map((s) => (
                <Stat key={s.label} {...s} />
              ))}
            </View>
          ) : null}

          {lead ? (
            <LeadCard c={lead} onPress={() => editCoverage(lead.id)} />
          ) : (
            <Card className="gap-3">
              <Text variant="title">{t('itemDetail.noCoverageTitle')}</Text>
              <Text variant="body" tone="ink-600">
                {t('itemDetail.noCoverageBody')}
              </Text>
              {canEdit ? (
                <Button label={t('itemActions.addCoverage')} onPress={() => editCoverage()} />
              ) : null}
            </Card>
          )}

          {canEdit && item.status === 'active' && !item.archived_at ? (
            <Button
              label={t('itemDetail.claim')}
              // With no warranty yet, adding one comes first
              variant={lead ? 'primary' : 'secondary'}
              block
              onPress={() =>
                router.push({ pathname: '/items/[id]/claim', params: { id: item.id } })
              }
            />
          ) : null}

          {canAsk && lead && !item.archived_at && !isPrivate ? (
            <Button
              label={t('ask.title')}
              variant="tonal"
              block
              icon={<Sparkles size={20} color={palette.brand700} />}
              onPress={() => router.push({ pathname: '/items/[id]/ask', params: { id: item.id } })}
            />
          ) : null}

          {claims.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/claims/[id]', params: { id: c.id } })}
            >
              <Card className="flex-row items-center gap-3">
                <View
                  className={`h-2.5 w-2.5 rounded-pill ${isOpen(c) ? 'bg-expiring-dot' : c.status === 'rejected' ? 'bg-expired-dot' : 'bg-covered-dot'}`}
                />
                <Text variant="body" weight="500" className="flex-1">
                  {isOpen(c)
                    ? c.status === 'open'
                      ? t('claim.openClaimNew') // not "Claim open · Open"
                      : t('claim.openClaim', { status: t(`claim.${c.status}`) })
                    : t('claim.pastClaim', {
                        status: t(`claim.${c.status}`),
                        date: formatDate(c.closed_on ?? c.opened_on, language),
                      })}
                </Text>
                <ChevronRight size={20} color={palette.ink600} />
              </Card>
            </Pressable>
          ))}

          {lead && lead.status !== 'expired' && !item.archived_at && item.status === 'active' ? (
            <View className="gap-4">
              {canEdit ? (
                <ReminderChips
                  title={t('itemDetail.reminders')}
                  offsets={lead.reminder_offsets ?? settings.offsets[coverageGroup(lead.kind)]}
                  onEdit={() => setTiming(true)}
                />
              ) : null}
              {shared ? (
                <RecipientsCard
                  family={shared}
                  name={item.name}
                  picked={lead.remind_user_ids}
                  readOnly={!canEdit}
                  onSave={(ids) => setItemRecipients(db, item.id, ids)}
                />
              ) : null}
            </View>
          ) : null}

          {coverages
            .filter((c) => c !== lead)
            .map((c) => (
              <OtherCoverage key={c.id} c={c} onPress={() => editCoverage(c.id)} />
            ))}

          {item.notes ? (
            <Card className="gap-2">
              <Text variant="title">{t('itemDetail.notes')}</Text>
              <Text variant="body" selectable>
                {item.notes}
              </Text>
            </Card>
          ) : null}

          {canEdit ||
          documentsFor(db, { kind: 'item', id: item.id }).some((d) => d.id !== cover) ? (
            <DocumentsSection
              owner={{ kind: 'item', id: item.id, name: item.name }}
              readOnly={!canEdit}
              locked={isPrivate}
              coverId={photo ? cover : null}
            />
          ) : null}

          {isPrivate ? (
            <Card className="bg-surface-2">
              <Text variant="body">{t('private.lockedNote')}</Text>
            </Card>
          ) : null}
          {unlocked ? (
            <Card className="bg-expiring-50">
              <Text variant="body" tone="expiring-700" accessibilityLiveRegion="polite">
                {t('private.notLocked', { count: unlocked })}
              </Text>
            </Card>
          ) : null}

          {canEdit || services ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/items/[id]/service', params: { id: item.id } })
              }
            >
              <Card className="flex-row items-center gap-3">
                <View className="flex-1">
                  <Text variant="headline">{t('service.title')}</Text>
                  {services ? (
                    <Text variant="body" tone="ink-600">
                      {t('service.count', { count: services })}
                    </Text>
                  ) : null}
                </View>
                <ChevronRight size={20} color={palette.ink600} />
              </Card>
            </Pressable>
          ) : null}

          {renewals.length ? (
            <View className="gap-3">
              <Text variant="headline" accessibilityRole="header" className="mt-2">
                {t('itemDetail.renewalsTitle')}
              </Text>
              {renewals.map((r) => (
                <RenewalCard
                  key={r.id}
                  r={r}
                  today={today}
                  onPress={() => router.push({ pathname: '/renewals/[id]', params: { id: r.id } })}
                />
              ))}
            </View>
          ) : null}
          {canEdit && (item.category === 'vehicle' || renewals.length) ? (
            <Button
              label={t('itemDetail.addRenewal')}
              variant="tonal"
              block
              onPress={() =>
                router.push({ pathname: '/renewals/new', params: { itemId: item.id } })
              }
            />
          ) : null}

          {canEdit && lead ? (
            <Button
              label={t('itemActions.addCoverage')}
              variant="tonal"
              block
              onPress={() => editCoverage()}
            />
          ) : null}

          {isPrivate && canEdit ? (
            <Button
              label={t('private.turnOff')}
              variant="secondary"
              block
              icon={<LockOpen size={18} color={palette.ink900} />}
              onPress={() => setTurningOff(true)}
            />
          ) : null}
        </Stagger>
      </ScrollView>
      {turningOff ? (
        <ConfirmDialog
          icon={LockOpen}
          calm
          title={t('private.turnOffTitle')}
          body={t('private.turnOffBody')}
          action={t('private.turnOff')}
          onClose={() => setTurningOff(false)}
          onConfirm={() => {
            setTurningOff(false);
            void turnOffPrivate(db, item.id, bringHere).then((done) => {
              if (done === 'files_missing')
                return toast({ message: t('private.turnOffMissing'), problem: true });
              void syncNow();
              toast({ message: t('private.turnedOff', { name: item.name }) });
            });
          }}
        />
      ) : null}

      {photo ? (
        <PhotoViewer
          uri={photo}
          label={item.name}
          visible={viewing}
          onClose={() => setViewing(false)}
        />
      ) : null}
      <PhotoSheet
        visible={photoSheet}
        onClose={() => setPhotoSheet(false)}
        onPick={(p) => saveItemPhoto(db, item, p)}
      />
      <ItemActionsSheet
        item={item}
        visible={actions}
        onClose={() => setActions(false)}
        onMove={
          writable && !isPrivate
            ? {
                label: t(shared ? 'family.moveToMe' : 'family.moveToFamily'),
                open: () => setMoving(true),
              }
            : undefined
        }
      />
      {moving ? (
        <MoveSheet kind="item" row={item} name={item.name} onClose={() => setMoving(false)} />
      ) : null}
      {lead ? (
        <ReminderTimingSheet
          visible={timing}
          onClose={() => setTiming(false)}
          group={coverageGroup(lead.kind)}
          value={lead.reminder_offsets ?? settings.offsets[coverageGroup(lead.kind)]}
          subtitle={t(
            lead.kind === 'return_window'
              ? 'reminders.subtitleReturn'
              : 'reminders.subtitleWarranty',
            { name: item.name, date: formatDate(lead.ends_on, language) },
          )}
          onSave={(o, forAll) => setCoverageReminders(db, lead.id, forAll ? null : o)}
        />
      ) : null}
    </SafeAreaView>
  );
}
