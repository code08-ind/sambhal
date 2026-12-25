// Claim warranty (Designs/Claim Step 1, Claim Step 2, Claim Success, Claim - Warranty expired;
// FR-CLM-1 to 4): what's wrong (with an optional photo), the kit to review (details, documents,
// message in English or Hindi), then send it by WhatsApp, email, a call or a shared PDF.
import { PaidOnly } from '@/features/plans/PaidOnly';
import { useLeft } from '@/features/plans/tries';
import { doneTap } from '@/lib/haptics';
import { goBack } from '@/lib/nav';
import { addDays, coverageTitle, formatDate, warrantyLeft } from '@sambhal/shared';
import i18n from '@/lib/i18n';
import { myDetails } from '@/features/settings/myDetails';
import type { Language } from '@sambhal/shared/i18n';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useBringHere } from '@/features/backup/useBringHere';
import { documentsFor } from '@/features/capture/documents';
import { ItemIcon } from '@/features/items/ItemIcon';
import { type CoverageNow, getItem, type ItemDetail } from '@/features/items/model';
import { createRenewal } from '@/features/renewals/model';
import { careOf, telUrl, useServiceCentres, webSearchUrl } from '@/features/serviceCentres/store';
import { useTheme } from '@/theme/ThemeProvider';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  ChipRow,
  IconButton,
  SegmentedControl,
  StatusChip,
  SwitchRow,
  Text,
  toast,
  useLarge,
  useUi,
} from '@/ui';
import { textStyle } from '@/ui/typography';
import {
  ArrowLeft,
  Camera,
  CalendarPlus,
  Check,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  type LucideIcon,
  Mail,
  MessageCircle,
  Phone,
  SearchCheck,
  Share2,
  ShieldAlert,
  Wrench,
} from '@/ui/icons';
import { brandContext, brandOf, claimMessage, type KitFacts, kitCoverHtml, makerOf } from './kit';
import { claimCoverage, monthsBetween, openClaim, recordSent, type ClaimChannel } from './model';
import { buildKitPdf, openUrl, photoData, sharePdf, takeFaultPhoto } from './native';

const enc = encodeURIComponent;

function Header({ title, sub, onBack }: { title: string; sub?: string; onBack: () => void }) {
  const { t } = useUi();
  return (
    <View className="flex-row items-center gap-4 pt-4">
      <IconButton icon={ArrowLeft} label={t('common.back')} onPress={onBack} />
      <View className="flex-1">
        <Text accessibilityRole="header" variant="title">
          {title}
        </Text>
        {sub ? (
          <Text variant="body" tone="ink-600">
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <View
      className="flex-row gap-1.5"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[1, 2, 3].map((s) => (
        <View
          key={s}
          className={`h-1.5 flex-1 rounded-pill ${s <= step ? 'bg-covered-dot' : 'bg-line'}`}
        />
      ))}
    </View>
  );
}

function LinkRow({
  icon: Icon,
  label,
  onPress,
  last,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-4 py-3 ${last ? '' : 'border-b border-line'}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
        <Icon size={22} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <Text variant="bodyL" className="flex-1">
        {label}
      </Text>
      <ChevronRight size={20} color={palette.ink600} />
    </Pressable>
  );
}

/** Claim - Warranty expired (or no warranty at all) */
function Expired({
  detail,
  coverage,
  today,
}: {
  detail: ItemDetail;
  coverage: CoverageNow | null;
  today: string;
}) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const { item } = detail;
  const brand = brandOf(item);
  const months = coverage ? monthsBetween(coverage.ends_on, today) : 0;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const ago = [
    years ? t('claim.years', { count: years }) : null,
    rest || !years ? t('claim.months', { count: Math.max(rest, years ? rest : 1) }) : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <View className="flex-1 items-center">
            <Text accessibilityRole="header" variant="headline">
              {t('claim.title')}
            </Text>
            <Text variant="body" tone="ink-600">
              {item.name}
            </Text>
          </View>
          <View className="w-12" />
        </View>
        <View className="flex-row gap-4 rounded-lg bg-expired-50 p-4" accessibilityRole="alert">
          <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface">
            <ShieldAlert size={24} color={palette.expired700} strokeWidth={1.75} />
          </View>
          <View className="flex-1 gap-1">
            <Text variant="headline" tone="expired-700">
              {coverage
                ? t('claim.expiredTitle', { date: formatDate(coverage.ends_on, language) })
                : t('claim.noWarrantyTitle')}
            </Text>
            <Text variant="body" tone="expired-700">
              {coverage ? t('claim.expiredBody', { ago }) : t('claim.noWarrantyBody')}
            </Text>
          </View>
        </View>
        <Card className="py-1">
          <LinkRow
            icon={SearchCheck}
            label={t('claim.checkExtended')}
            onPress={() =>
              router.push({
                pathname: '/items/[id]/coverage',
                params: { id: item.id, kind: 'extended_warranty' },
              })
            }
          />
          <LinkRow
            icon={Phone}
            label={t('claim.callService', brandContext(brand))}
            onPress={() =>
              router.push({ pathname: '/service-centres', params: { brand: makerOf(item) } })
            }
          />
          <LinkRow
            icon={Wrench}
            label={t('claim.repairShop')}
            last
            onPress={() =>
              void openUrl(
                `https://www.google.com/maps/search/?api=1&query=${enc(`${item.name} repair near me`)}`,
              )
            }
          />
        </Card>
      </ScrollView>
      <View className="gap-3 px-4 pb-2">
        <Button
          label={t('claim.addAmc')}
          variant="tonal"
          block
          onPress={() =>
            router.push({ pathname: '/renewals/new', params: { kind: 'amc', itemId: item.id } })
          }
        />
        <Button label={t('common.close')} variant="secondary" block onPress={() => goBack()} />
      </View>
    </SafeAreaView>
  );
}

function SendTile({
  icon: Icon,
  label,
  sub,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  sub?: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const large = useLarge();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={onPress}
      className={`min-h-16 flex-1 flex-row items-center gap-2.5 rounded-lg bg-surface-2 px-3 py-2.5 active:opacity-80 ${large ? 'basis-full' : 'basis-[45%]'}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface">
        <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body" weight="500" numberOfLines={2}>
          {label}
        </Text>
        {sub ? (
          <Text variant="caption" tone="ink-600" numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function ClaimScreen({ itemId }: { itemId: string }) {
  const { t, language, mode } = useUi();
  const { palette, name: theme } = useTheme();
  const today = useToday();
  const [detail] = useState(() => getItem(db, itemId, today));
  useBringHere(itemId);
  const centres = useServiceCentres((s) => s.rows);
  const version = useDataVersion((s) => s.version);
  const docs = useMemo(
    () => documentsFor(db, { kind: 'item', id: itemId }).filter((d) => d.localUri),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [itemId, version],
  );
  const [step, setStep] = useState<1 | 2>(1);
  const [faults, setFaults] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [send, setSend] = useState<Record<string, boolean>>({});
  const [msgLang, setMsgLang] = useState<Language>(language);
  const [edited, setEdited] = useState<string | null>(null);
  const [claimId, setClaimId] = useState<string | null>(null);
  const kits = useLeft('kits');
  const [sentOne, setSentOne] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!detail) {
    return (
      <SafeAreaView className="flex-1 px-4">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text variant="bodyL" className="mt-8">
          {t('itemDetail.notFound')}
        </Text>
      </SafeAreaView>
    );
  }
  const { coverage, live } = claimCoverage(detail);
  if (!live) return <Expired detail={detail} coverage={coverage} today={today} />;

  const { item } = detail;
  const brand = brandOf(item);
  const care = careOf(centres, brand);
  const carePhone = care?.phone ?? null;
  const faultKeys = Object.keys(
    t(`claim.fault.${item.category}`, { returnObjects: true }) as Record<string, string>,
  ).filter((k) => k !== 'otherFault'); // always offered last, for every category
  const faultLabel = (k: string) =>
    k === 'otherFault' ? t('claim.fault.other.otherFault') : t(`claim.fault.${item.category}.${k}`);
  const faultLine = (lang: Language) => {
    const ft = (k: string) =>
      k === 'otherFault'
        ? t('claim.fault.other.otherFault', { lng: lang })
        : t(`claim.fault.${item.category}.${k}`, { lng: lang });
    const picked = faults.filter((f) => f !== 'otherFault').map(ft);
    return [picked.join(', '), text.trim()].filter(Boolean).join(': ');
  };
  const facts = (lang: Language): KitFacts => ({
    brand,
    name: item.name,
    model: item.model,
    serial: item.serial_no,
    boughtOn: item.purchase_date,
    store: item.store_name,
    coveredUntil: coverage?.ends_on ?? null,
    fault: faultLine(lang),
  });
  const message = edited ?? claimMessage(facts(msgLang), msgLang);
  const chosenDocs = docs.filter((d) => send[d.id] !== false);
  const withPhoto = photo && send.photo !== false ? photo : null;

  const ensureClaim = () => {
    if (claimId) return claimId;
    const id = openClaim(db, item, coverage?.id ?? null, faultLine(language), today);
    setClaimId(id);
    doneTap();
    return id;
  };
  const sent = (channel: ClaimChannel) => {
    recordSent(db, { id: ensureClaim(), vault_id: item.vault_id }, channel);
    if (channel !== 'call') setSentOne(true);
  };
  // This claim's kit stays usable once it went out: sending it another way isn't another kit
  const noKit = kits === 0 && !sentOne;
  const open = async (url: string, fallback: string | null, channel: ClaimChannel) => {
    const ok = (await openUrl(url)) || (fallback ? await openUrl(fallback) : false);
    if (ok) sent(channel);
    else toast({ message: t('claim.cantOpen'), problem: true });
  };
  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const { uri, skipped } = await buildKitPdf(
        kitCoverHtml(
          facts(msgLang),
          {
            customer: myDetails(),
            maker: makerOf(item),
            gstin: item.store_gstin,
            pricePaise: item.price_paise,
            warranty: coverage && {
              kind: coverageTitle(coverage, i18n.getFixedT(msgLang)),
              from: coverage.starts_on,
              left: warrantyLeft(coverage, today, i18n.getFixedT(msgLang), true),
              provider: coverage.provider,
              number: coverage.policy_no,
            },
            photo: withPhoto && (await photoData(withPhoto)),
            attached: chosenDocs.map((d) => t(`docs.kind.${d.kind}`, { lng: msgLang })),
            reference: `${today.slice(2).replaceAll('-', '')}-${item.id.slice(-4).toUpperCase()}`,
            today,
          },
          message,
          msgLang,
        ),
        [...chosenDocs.map((d) => ({ uri: d.localUri!, mime: d.mime_type }))],
        `${brand} claim ${item.name}`,
      );
      if (skipped) toast({ message: t('claim.kitSkipped', { count: skipped }), problem: true });
      await sharePdf(uri, t('claim.sharePdf'));
      sent('pdf');
    } catch {
      setError(t('claim.kitFailed'));
    } finally {
      setBusy(false);
    }
  };
  const followUp = () => {
    const date = addDays(today, 7);
    createRenewal(db, item.vault_id, {
      kind: 'other',
      title: t('claim.followUpTitle', brandContext(brand)),
      item_id: item.id,
      due_on: date,
      repeat: null,
      reminder_offsets: [0],
    });
    ensureClaim();
    toast({ message: t('claim.followUpAdded', { date: formatDate(date, language) }) });
  };
  const done = () => {
    const id = ensureClaim();
    router.replace({ pathname: '/claims/[id]', params: { id } });
  };

  const stepSub = t('claim.step', {
    step,
    name: step === 1 ? t('claim.stepWhat') : t('claim.stepReview'),
  });

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-6" keyboardShouldPersistTaps="handled">
        <Header
          title={t('claim.title')}
          sub={stepSub}
          onBack={() => (step === 2 ? setStep(1) : goBack())}
        />
        <Progress step={claimId ? 3 : step} />

        {step === 1 ? (
          <>
            <Card className="flex-row items-center gap-4">
              <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
                <ItemIcon
                  name={item.name}
                  category={item.category}
                  size={26}
                  color={theme === 'dark' ? palette.brand600 : palette.brand700}
                />
              </View>
              <View className="flex-1 gap-1">
                <Text variant="headline">{item.name}</Text>
                <StatusChip status={coverage!.status} label={t(`status.${coverage!.status}`)} />
                <Text variant="body" tone="ink-600">
                  {t('claim.until', { date: formatDate(coverage!.ends_on, language) })}
                </Text>
              </View>
            </Card>

            <Text variant="headline" accessibilityRole="header">
              {t('claim.whatsWrong')}
            </Text>
            <ChipRow>
              {[...faultKeys, 'otherFault'].map((k) => (
                <Chip
                  key={k}
                  label={faultLabel(k)}
                  selected={faults.includes(k)}
                  onPress={() =>
                    setFaults((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))
                  }
                />
              ))}
            </ChipRow>
            {error ? (
              <Text variant="caption" tone="expired-700" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={photo ? t('claim.photoAdded') : t('claim.addPhoto')}
              onPress={async () => {
                const uri = await takeFaultPhoto().catch(() => null);
                if (uri) setPhoto(uri);
              }}
              className="min-h-24 flex-row items-center justify-center gap-4 rounded-lg border-2 border-dashed border-line-strong bg-surface p-4"
            >
              {photo ? (
                <Image
                  source={{ uri: photo }}
                  className="h-16 w-16 rounded-md"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View className="h-12 w-12 items-center justify-center rounded-pill bg-surface-2">
                  <Camera size={22} color={palette.ink900} strokeWidth={1.75} />
                </View>
              )}
              <Text variant="body">{photo ? t('claim.photoAdded') : t('claim.addPhoto')}</Text>
            </Pressable>

            <View className="gap-2">
              <Text variant="label" tone="ink-600">
                {t('claim.describe')}
              </Text>
              <TextInput
                accessibilityLabel={t('claim.describe')}
                value={text}
                onChangeText={setText}
                multiline
                maxLength={500}
                placeholder={t('claim.describeHint')}
                placeholderTextColor={palette.ink400}
                className="min-h-28 rounded-lg bg-surface p-4 text-ink-900"
                style={[textStyle('body', language, mode), { textAlignVertical: 'top' }]}
              />
            </View>
          </>
        ) : (
          <>
            <Card className="py-2">
              {[
                [t('claim.item'), item.name],
                [t('claim.serial'), item.serial_no],
                [
                  t('claim.bought'),
                  item.purchase_date
                    ? [formatDate(item.purchase_date, language), item.store_name]
                        .filter(Boolean)
                        .join(' · ')
                    : null,
                ],
                [t('claim.coveredUntil'), formatDate(coverage!.ends_on, language)],
              ]
                .filter(([, v]) => v)
                .map(([k, v], i, all) => (
                  <View
                    key={k}
                    accessible
                    accessibilityLabel={`${k}: ${v}`}
                    className={`min-h-14 flex-row items-center justify-between gap-4 py-3 ${i < all.length - 1 ? 'border-b border-line' : ''}`}
                  >
                    <Text variant="body" tone="ink-600">
                      {k}
                    </Text>
                    <Text variant="body" className="flex-1 text-right" tabular>
                      {v}
                    </Text>
                  </View>
                ))}
            </Card>

            <Text variant="headline" accessibilityRole="header">
              {t('claim.docsToSend')}
            </Text>
            <Card className="py-1">
              {docs.length || photo ? (
                <>
                  {docs.map((d) => (
                    <View key={d.id} className="flex-row items-center gap-3">
                      {d.mime_type === 'application/pdf' ? (
                        <FileText size={20} color={palette.ink600} strokeWidth={1.75} />
                      ) : (
                        <ImageIcon size={20} color={palette.ink600} strokeWidth={1.75} />
                      )}
                      <View className="flex-1">
                        <SwitchRow
                          label={t(`docs.kind.${d.kind}`)}
                          value={send[d.id] !== false}
                          onChange={(v) => setSend((s) => ({ ...s, [d.id]: v }))}
                        />
                      </View>
                    </View>
                  ))}
                  {photo ? (
                    <View className="flex-row items-center gap-3">
                      <Camera size={20} color={palette.ink600} strokeWidth={1.75} />
                      <View className="flex-1">
                        <SwitchRow
                          label={t('claim.faultPhoto')}
                          value={send.photo !== false}
                          onChange={(v) => setSend((s) => ({ ...s, photo: v }))}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <Text variant="body" tone="ink-600" className="py-3">
                  {t('claim.noDocs')}
                </Text>
              )}
            </Card>

            <Card className="gap-3">
              <View className="flex-row items-center justify-between gap-3">
                <Text variant="headline" accessibilityRole="header">
                  {t('claim.message')}
                </Text>
                <View className="w-32">
                  <SegmentedControl<Language>
                    label={t('claim.messageLang')}
                    layout="fill"
                    value={msgLang}
                    onChange={(l) => {
                      setMsgLang(l);
                      setEdited(null);
                    }}
                    options={[
                      { value: 'en', label: 'EN' },
                      { value: 'hi', label: 'हिं' },
                    ]}
                  />
                </View>
              </View>
              <TextInput
                accessibilityLabel={t('claim.message')}
                value={message}
                onChangeText={setEdited}
                multiline
                className="min-h-36 rounded-md bg-surface-2 p-4 text-ink-900"
                style={[textStyle('body', msgLang, mode), { textAlignVertical: 'top' }]}
              />
            </Card>
          </>
        )}
      </ScrollView>

      <View className="flex-row gap-3 px-4 pb-2 pt-3">
        <View className="flex-1">
          <Button
            label={step === 1 ? t('common.cancel') : t('common.back')}
            variant="secondary"
            block
            onPress={() => (step === 1 ? goBack() : setStep(1))}
          />
        </View>
        <View className="flex-1">
          <Button
            label={t('common.next')}
            block
            onPress={() => {
              if (step === 1) {
                if (!faults.length && !text.trim()) {
                  setError(t('claim.pickFault'));
                  toast({ message: t('claim.pickFault'), problem: true });
                  return;
                }
                setError(null);
                setStep(2);
              } else ensureClaim();
            }}
          />
        </View>
      </View>

      <BottomSheet visible={claimId !== null} onClose={done} title="" headerAction={<View />}>
        <View className="items-center gap-3 pb-4">
          <View className="h-16 w-16 items-center justify-center rounded-pill bg-covered-dot">
            <Check size={32} color="#FFFFFF" strokeWidth={2.5} />
          </View>
          <Text variant="title" accessibilityRole="header" className="text-center">
            {t(noKit ? 'tries.claimSaved' : 'claim.kitReady')}
          </Text>
          <Text variant="body" tone="ink-600" className="text-center">
            {noKit ? t('tries.claimSavedBody') : t('claim.kitReadyBody', brandContext(brand))}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('claim.followUp')}
          onPress={followUp}
          className="mb-3 min-h-14 flex-row items-center gap-3 rounded-lg bg-brand-50 px-4"
        >
          <CalendarPlus size={22} color={palette.brand700} strokeWidth={1.75} />
          <Text variant="bodyL" tone="brand-700" className="flex-1">
            {t('claim.followUp')}
          </Text>
          <ChevronRight size={20} color={palette.brand700} />
        </Pressable>
        <View className="flex-row flex-wrap gap-3">
          {noKit ? null : (
            <>
              <SendTile
                icon={MessageCircle}
                label={t('claim.whatsapp')}
                onPress={() =>
                  void open(
                    `whatsapp://send?text=${enc(message)}`,
                    `https://wa.me/?text=${enc(message)}`,
                    'whatsapp',
                  )
                }
              />
              <SendTile
                icon={Mail}
                label={t('claim.email')}
                onPress={() =>
                  void open(
                    `mailto:?subject=${enc(t('claim.emailSubject', { name: item.name, lng: msgLang }))}&body=${enc(message)}`,
                    null,
                    'email',
                  )
                }
              />
            </>
          )}
          <SendTile
            icon={Phone}
            label={t('claim.call', brandContext(brand))}
            sub={
              carePhone
                ? [carePhone, care?.verified_at ? null : t('centres.unchecked')]
                    .filter(Boolean)
                    .join(' · ')
                : t('claim.findNumber')
            }
            onPress={() =>
              void open(
                carePhone ? telUrl(carePhone) : webSearchUrl(brand || item.name),
                null,
                'call',
              )
            }
          />
          {noKit ? null : (
            <SendTile icon={Share2} label={t('claim.sharePdf')} onPress={() => void share()} />
          )}
        </View>
        {noKit ? (
          <View className="mt-3">
            <PaidOnly title={t('tries.kitsOver')} body={t('tries.kitsBody')} onLeave={done} />
          </View>
        ) : kits !== null && !sentOne ? (
          <Text variant="caption" tone="ink-600" className="mt-3 text-center">
            {t('tries.kitsLeft', { count: kits })}
          </Text>
        ) : null}
        {busy ? (
          <View
            className="mt-3 flex-row items-center justify-center gap-2"
            accessibilityLiveRegion="polite"
          >
            <ActivityIndicator color={palette.ink600} />
            <Text variant="body" tone="ink-600">
              {t('claim.making')}
            </Text>
          </View>
        ) : null}
        {error && claimId ? (
          <Text variant="caption" tone="expired-700" accessibilityRole="alert" className="mt-2">
            {error}
          </Text>
        ) : null}
        <View className="mt-4">
          <Button label={t('common.done')} block onPress={done} />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
