// The complaint letter in two steps (Designs/Complaint - Details, Complaint - Letter; FR-CLM-7): what
// went wrong and what is wanted, then a letter to read, change and send. Sambhal never sends it.
import { PaidOnly } from '@/features/plans/PaidOnly';
import { brandContext, formatDate, isJunk, isRealName, localToday } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import { eq } from 'drizzle-orm';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { useLetters } from '@/features/ask/store';
import { loadLetterStatus } from './letter';
import { useBringHere } from '@/features/backup/useBringHere';
import { documentLabel } from '@/features/capture/documentText';
import { documentsFor } from '@/features/capture/documents';
import { recordSent } from '@/features/claims/model';
import { buildKitPdf, openUrl, sharePdf } from '@/features/claims/native';
import { loadConsents, saveConsent } from '@/features/settings/account';
import { useFamily } from '@/features/family/useFamily';
import { goBack } from '@/lib/nav';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import {
  BottomSheet,
  Button,
  Card,
  Checkbox,
  Chip,
  ChipRow,
  IconButton,
  SwitchRow,
  Text,
  TextField,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, Info, Mail, MessageCircle, Share2, Sparkles } from '@/ui/icons';
import {
  askForMiddle,
  type Case,
  caseOf,
  type Choices,
  letterBody,
  letterHtml,
  type Middle,
  plainMiddle,
  timelineRows,
} from './letter';

/** The server takes no more */
const MAX_PROBLEM = 2000;

export function ComplaintScreen({ claimId }: { claimId: string }) {
  const { t } = useUi();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const c = useMemo(() => caseOf(db, claimId), [claimId, version]);
  if (c) return <Complaint key={c.claimId} c={c} />;
  return (
    <SafeAreaView className="flex-1 px-4">
      <View className="pt-4">
        <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      </View>
      <Text variant="bodyL" className="mt-8">
        {t('complaint.notRefused')}
      </Text>
    </SafeAreaView>
  );
}

function Complaint({ c }: { c: Case }) {
  const { t, language: appLanguage } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id);
  const version = useDataVersion((s) => s.version);
  useBringHere(c.itemId);
  const { canEdit } = useFamily();
  const docs = useMemo(
    () => documentsFor(db, { kind: 'item', id: c.itemId }).filter((d) => d.localUri),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [c.itemId, version],
  );
  const [choices, setChoices] = useState<Choices>({
    problem: c.fault ?? '',
    wants: 'repair',
    tone: 'firm',
    language: appLanguage,
  });
  const choose = (change: Partial<Choices>) => setChoices({ ...choices, ...change });
  const [withName, setWithName] = useState(true);
  const [name, setName] = useState(() => {
    const me = userId
      ? db
          .select({ n: profiles.display_name, email: profiles.email })
          .from(profiles)
          .where(eq(profiles.id, userId))
          .get()
      : undefined;
    // A new account's name is the start of its email until the person sets one: don't sign with that
    return me?.n && me.n !== me.email?.split('@')[0] ? me.n : '';
  });
  const [phone, setPhone] = useState('');
  const ai = useLetters((s) => s.status);
  const consent = usePrefs((s) => s.consents.ai_processing === true);
  const left = Math.max(0, (ai?.limit ?? 0) - (ai?.used ?? 0));
  const withAi = ai?.available === true && consent && left > 0;
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [wrong, setWrong] = useState<{ name?: string; phone?: string }>({});
  const [letter, setLetter] = useState<{ subject: string; body: string } | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [changed, setChanged] = useState(false);
  const [leftOut, setLeftOut] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    void loadLetterStatus().catch(() => undefined);
    void loadConsents().catch(() => undefined);
    return () => {
      gone.current = true;
    };
  }, []);

  async function write() {
    const next: typeof wrong = {};
    if (withName && name.trim() && !isRealName(name)) next.name = t('common.notReal');
    const digits = phone.replace(/\D/g, '');
    if (
      withName &&
      phone.trim() &&
      (digits.length < 10 || digits.length > 13 || /[a-z]/i.test(phone))
    )
      next.phone = t('common.notPhone');
    const said = choices.problem.trim();
    const noProblem = said.length < 3 || (!said.includes(' ') && isJunk(said));
    setMissing(noProblem);
    setWrong(next);
    if (noProblem || next.name || next.phone) {
      toast({ message: t('itemForm.checkMarked'), problem: true });
      return;
    }
    setBusy(true);
    let middle: Middle = plainMiddle(c, choices);
    if (withAi) {
      const said = await askForMiddle(db, c.claimId, choices).catch(() => 'failed' as const);
      if (gone.current) return;
      if (typeof said === 'string') toast({ message: t('complaint.plainInstead') });
      else middle = said;
    }
    setBusy(false);
    setLetter({
      subject: c.ticket ? `${middle.subject} (${c.ticket})` : middle.subject,
      body: letterBody(c, middle, choices.language, withName ? { name, phone } : null),
    });
    setChanged(false);
    setStep(2);
  }

  const to = t('complaint.to', { ...brandContext(c.brand), lng: choices.language });
  const whole = letter ? `${letter.subject}\n\n${letter.body}` : '';
  const sent = (channel: 'whatsapp' | 'email' | 'pdf') => {
    setSending(false);
    if (!canEdit(c.vaultId)) return; // a viewer can send a letter, but not change the claim
    recordSent(
      db,
      { id: c.claimId, vault_id: c.vaultId },
      channel,
      undefined,
      'rejected',
      t('complaint.sentNote'),
    );
    toast({ message: t('complaint.opened') });
  };
  const open = async (urls: string[], channel: 'whatsapp' | 'email') => {
    for (const url of urls) if (await openUrl(url)) return sent(channel);
    toast({ message: t('claim.cantOpen'), problem: true });
  };
  const pdf = async () => {
    if (!letter) return;
    setBusy(true);
    try {
      const html = letterHtml(
        { to, date: formatDate(localToday(), choices.language), ...letter },
        leftOut.timeline ? [] : timelineRows(db, c, choices.language),
        choices.language,
      );
      const { uri, skipped } = await buildKitPdf(
        html,
        docs.filter((d) => !leftOut[d.id]).map((d) => ({ uri: d.localUri!, mime: d.mime_type })),
        [c.brand, 'complaint', c.name].filter(Boolean).join(' '),
      );
      if (skipped) toast({ message: t('claim.kitSkipped', { count: skipped }), problem: true });
      await sharePdf(uri, t('claim.sharePdf'));
      sent('pdf');
    } catch {
      toast({ message: t('claim.kitFailed'), problem: true });
    } finally {
      setBusy(false);
    }
  };

  const options = <T extends string>(
    title: string,
    all: readonly T[],
    value: T,
    label: (v: T) => string,
    pick: (v: T) => void,
  ): ReactNode => (
    <Card className="gap-3">
      <Text accessibilityRole="header" variant="headline">
        {title}
      </Text>
      <ChipRow>
        {all.map((v) => (
          <Chip
            key={v}
            role="radio"
            label={label(v)}
            selected={value === v}
            onPress={() => pick(v)}
          />
        ))}
      </ChipRow>
    </Card>
  );

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          key={step}
          contentContainerClassName="gap-4 px-4 pb-6"
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center gap-4 pt-4">
            <IconButton
              icon={ArrowLeft}
              label={t('common.back')}
              onPress={() => (step === 2 ? setStep(1) : goBack())}
            />
            <View className="flex-1">
              <Text accessibilityRole="header" variant="title">
                {t(step === 1 ? 'complaint.draft' : 'complaint.letterTitle')}
              </Text>
              <Text variant="body" tone="ink-600">
                {t('complaint.step', { step })}
              </Text>
            </View>
          </View>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('complaint.step', { step })}
            className="flex-row gap-2"
          >
            <View className="h-1.5 flex-1 rounded-pill bg-brand-600" />
            <View
              className={`h-1.5 flex-1 rounded-pill ${step === 2 ? 'bg-brand-600' : 'bg-line'}`}
            />
          </View>

          {step === 1 || !letter ? (
            <>
              <Card>
                <TextField
                  label={t('complaint.problem')}
                  value={choices.problem}
                  onChangeText={(problem) => choose({ problem })}
                  placeholder={t('complaint.problemHint')}
                  multiline
                  numberOfLines={5}
                  maxLength={MAX_PROBLEM}
                  textAlignVertical="top"
                  error={missing ? t('complaint.problemMissing') : null}
                />
              </Card>
              {options(
                t('complaint.want'),
                ['repair', 'replacement', 'refund'] as const,
                choices.wants,
                (v) => t(`complaint.wants.${v}`),
                (wants) => choose({ wants }),
              )}
              {options<Language>(
                t('complaint.language'),
                ['en', 'hi'],
                choices.language,
                (v) => (v === 'en' ? 'English' : 'हिंदी'),
                (language) => choose({ language }),
              )}
              {options(
                t('complaint.tone'),
                ['polite', 'firm'] as const,
                choices.tone,
                (v) => t(`complaint.tones.${v}`),
                (tone) => choose({ tone }),
              )}
              <Card className="gap-3">
                <SwitchRow label={t('complaint.include')} value={withName} onChange={setWithName} />
                {withName ? (
                  <>
                    <TextField
                      label={t('complaint.name')}
                      value={name}
                      onChangeText={setName}
                      error={wrong.name}
                      maxLength={80}
                      autoComplete="name"
                    />
                    <TextField
                      label={t('complaint.phone')}
                      value={phone}
                      onChangeText={setPhone}
                      error={wrong.phone}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                      maxLength={20}
                    />
                  </>
                ) : null}
              </Card>
              {ai?.available && left > 0 ? (
                <Card>
                  <SwitchRow
                    label={t('complaint.useAi')}
                    hint={t('complaint.useAiHint')}
                    value={consent}
                    onChange={(on) =>
                      void saveConsent('ai_processing', on).then(
                        (ok) => ok || toast({ message: t('ask.problem.offline'), problem: true }),
                      )
                    }
                  />
                  {ai.once ? (
                    <Text variant="caption" weight="600">
                      {t('tries.lettersLeft', { count: left })}
                    </Text>
                  ) : null}
                </Card>
              ) : ai?.available && ai.once ? (
                <PaidOnly title={t('tries.lettersOver')} body={t('tries.lettersBody')} />
              ) : null}
            </>
          ) : (
            <>
              <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
                <Info size={20} color={palette.expiring700} />
                <Text variant="body" tone="expiring-700" className="flex-1">
                  {t('complaint.read')}
                </Text>
              </View>
              <Card className="gap-4">
                <Text variant="body" weight="600">
                  {to}
                </Text>
                <TextField
                  label={t('complaint.subject')}
                  value={letter.subject}
                  multiline
                  numberOfLines={2}
                  submitBehavior="blurAndSubmit"
                  onChangeText={(subject) => {
                    setLetter({ ...letter, subject });
                    setChanged(true);
                  }}
                />
                <TextField
                  label={t('complaint.body')}
                  value={letter.body}
                  onChangeText={(body) => {
                    setLetter({ ...letter, body });
                    setChanged(true);
                  }}
                  multiline
                  scrollEnabled={false}
                  numberOfLines={18}
                  maxLength={10000}
                  textAlignVertical="top"
                />
              </Card>
              <Card className="gap-1">
                <Text accessibilityRole="header" variant="headline">
                  {t('complaint.papers')}
                </Text>
                <Text variant="body" tone="ink-600">
                  {t('complaint.papersHint')}
                </Text>
                {docs.map((d) => (
                  <Checkbox
                    key={d.id}
                    label={documentLabel(d, t)}
                    checked={!leftOut[d.id]}
                    onChange={(on) => setLeftOut({ ...leftOut, [d.id]: !on })}
                  />
                ))}
                <Checkbox
                  label={t('complaint.timeline')}
                  checked={!leftOut.timeline}
                  onChange={(on) => setLeftOut({ ...leftOut, timeline: !on })}
                />
              </Card>
            </>
          )}
        </ScrollView>

        <View className="gap-2 px-4 pb-2 pt-3">
          {step === 1 ? (
            <Button
              label={t('complaint.write')}
              block
              loading={busy}
              icon={withAi ? <Sparkles size={20} color={palette.onPrimary} /> : undefined}
              onPress={() => void write()}
            />
          ) : (
            <>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Button
                    label={t('complaint.again')}
                    variant="secondary"
                    block
                    disabled={busy}
                    accessibilityHint={changed ? t('complaint.againHint') : undefined}
                    onPress={() => setStep(1)}
                  />
                </View>
                <View className="flex-1">
                  <Button label={t('complaint.send')} block onPress={() => setSending(true)} />
                </View>
              </View>
              <Text variant="caption" tone="ink-600" className="text-center">
                {t('complaint.youSend')}
              </Text>
            </>
          )}
        </View>
      </KeyboardAvoidingView>

      <BottomSheet visible={sending} onClose={() => setSending(false)} title={t('complaint.send')}>
        <View className="gap-3">
          <Button
            label={t('claim.email')}
            variant="secondary"
            block
            icon={<Mail size={20} color={palette.ink900} />}
            onPress={() =>
              void open(
                [
                  `mailto:?subject=${encodeURIComponent(letter?.subject ?? '')}&body=${encodeURIComponent(letter?.body ?? '')}`,
                ],
                'email',
              )
            }
          />
          <Button
            label={t('claim.whatsapp')}
            variant="secondary"
            block
            icon={<MessageCircle size={20} color={palette.ink900} />}
            onPress={() =>
              void open(
                [
                  `whatsapp://send?text=${encodeURIComponent(whole)}`,
                  `https://wa.me/?text=${encodeURIComponent(whole)}`,
                ],
                'whatsapp',
              )
            }
          />
          <Button
            label={t('complaint.sharePdf')}
            block
            loading={busy}
            icon={<Share2 size={20} color={palette.onPrimary} />}
            onPress={() => void pdf()}
          />
          <Text variant="caption" tone="ink-600" className="text-center">
            {t('complaint.sendHint')}
          </Text>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
