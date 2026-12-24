// "Is this covered?" (Designs/Ask - Start, Covered, Not covered, Can't tell; FR-CLM-6)
import { makerOf } from '@/features/claims/kit';
import { router } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useBackup } from '@/features/backup/store';
import { documentLabel, openDocument } from '@/features/capture/documentText';
import { useFamily } from '@/features/family/useFamily';
import { getItem } from '@/features/items/model';
import { notOnPlan } from '@/features/capture/ai';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { loadConsents, saveConsent } from '@/features/settings/account';
import { useVoice } from '@/features/voice/useVoice';
import { voiceAvailable } from '@/features/voice/native';
import { goBack } from '@/lib/nav';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Checkbox, IconButton, Text, toast, useUi } from '@/ui';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  CircleHelp,
  FileText,
  Mic,
  ShieldCheck,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
} from '@/ui/icons';
import { textStyle } from '@/ui/typography';
import {
  type Answer,
  type Asked,
  askQuestion,
  examples,
  loadAskStatus,
  MAX_PAPERS,
  papersOf,
  rate,
  useAsk,
} from './model';

/** The server takes no more */
const MAX_QUESTION = 500;
type Problem = Exclude<Asked['outcome'], 'ok' | 'consent_off' | 'no_papers'>;
type Step =
  | { is: 'start' }
  /** Asked, and the answer is on its way */
  | { is: 'asking'; question: string }
  | { is: 'consent'; question: string }
  | { is: 'answer'; question: string; job: string; answer: Answer }
  | { is: 'problem'; question: string; why: Problem };

function Verdict({ is }: { is: Answer['verdict'] }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const look = {
    covered: { box: 'bg-covered-50', tone: 'covered-600', color: palette.covered600, icon: Check },
    not_covered: { box: 'bg-expired-50', tone: 'expired-700', color: palette.expired700, icon: X },
    unclear: {
      box: 'bg-expiring-50',
      tone: 'expiring-700',
      color: palette.expiring700,
      icon: CircleHelp,
    },
    info: { box: 'bg-brand-50', tone: 'brand-700', color: palette.brand700, icon: FileText },
  } as const;
  const { box, tone, color, icon: Icon } = look[is];
  return (
    <View className={`flex-row items-center gap-2 self-start rounded-pill px-3 py-1.5 ${box}`}>
      <Icon size={16} color={color} strokeWidth={2.25} />
      <Text variant="label" weight="600" tone={tone}>
        {t(`ask.verdict.${is}`)}
      </Text>
    </View>
  );
}

export function AskScreen({ itemId }: { itemId: string }) {
  const { t, language, mode, simple } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const status = useAsk((s) => s.status);
  const backup = useBackup((s) => s.status?.available);
  const { canEdit: canEditVault } = useFamily();
  const { detail, papers } = useMemo(
    () => ({ detail: getItem(db, itemId, today), papers: papersOf(itemId) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version and backup are signals to re-read
    [itemId, today, version, backup],
  );
  /** Papers left out, or a photo asked for, by id */
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState<Step>({ is: 'start' });
  const [typed, setTyped] = useState('');
  const [rated, setRated] = useState<boolean | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const gone = useRef(false);
  const voice = useVoice(language, { atOnce: false, long: false });
  const [speaks] = useState(voiceAvailable);
  const listening = voice.phase === 'listening';

  // The sentence ended by itself: its words stay in the field, to check before sending
  const [heard, setHeard] = useState('');
  if (voice.phase === 'done' && voice.words !== heard) {
    setHeard(voice.words);
    setTyped(voice.words);
  }

  useEffect(() => {
    gone.current = false;
    void loadAskStatus().catch(() => undefined);
    void loadConsents().catch(() => undefined);
    return () => {
      gone.current = true;
    };
  }, []);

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
  const { item } = detail;
  if (notOnPlan(status)) {
    return (
      <SafeAreaView className="flex-1">
        <ScrollView contentContainerClassName="gap-4 px-4 pb-6">
          <View className="flex-row items-center gap-4 pt-4">
            {back}
            <Text accessibilityRole="header" variant="title" className="flex-1">
              {t('ask.title')}
            </Text>
          </View>
          <PaidOnly title={t('ask.paid')} body={t('ask.paidBody')} />
        </ScrollView>
      </SafeAreaView>
    );
  }
  const canEdit = canEditVault(item.vault_id);
  const terms = detail.coverages.some((c) => c.terms_text?.trim());
  // Photos are seldom of the terms: left out unless asked for
  const isIn = (d: (typeof papers)[number]) => changed[d.id] ?? d.kind !== 'photo';
  const chosen = papers.filter(isIn).slice(0, MAX_PAPERS);
  const left = Math.max(0, (status?.limit ?? 0) - (status?.used ?? 0));
  const nothing = !chosen.length && !terms;
  const question = (listening ? voice.words : typed).trim();
  const cantSend = question.length < 3 || nothing || left === 0 || step.is === 'asking';

  async function send(text: string) {
    const q = text.trim();
    if (q.length < 3 || step.is === 'asking') return;
    setTyped('');
    setRated(null);
    if (!usePrefs.getState().consents.ai_processing) return setStep({ is: 'consent', question: q });
    setStep({ is: 'asking', question: q });
    const res = await askQuestion(itemId, q, chosen).catch((): Asked => ({ outcome: 'failed' }));
    if (gone.current) return;
    if (res.outcome === 'ok')
      setStep({ is: 'answer', question: q, job: res.job, answer: res.answer });
    else if (res.outcome === 'consent_off') setStep({ is: 'consent', question: q });
    else if (res.outcome === 'no_papers') {
      setTyped(q);
      setStep({ is: 'start' });
      toast({ message: t('ask.noPapers'), problem: true });
    } else setStep({ is: 'problem', question: q, why: res.outcome });
    scroll.current?.scrollTo({ y: 0 });
  }
  async function agree(q: string) {
    if (await saveConsent('ai_processing', true)) await send(q);
    else setStep({ is: 'problem', question: q, why: 'offline' });
  }
  const addTerms = () => router.push({ pathname: '/items/[id]/terms', params: { id: itemId } });
  const findCentre = () =>
    router.push({ pathname: '/service-centres', params: { brand: makerOf(item) } });
  const again = () => setStep({ is: 'start' });

  const note = (text: string) => (
    <View className="flex-row items-start gap-3 rounded-lg bg-surface-2 p-4">
      <ShieldCheck size={20} color={palette.ink600} strokeWidth={1.75} />
      <Text variant="body" tone="ink-600" className="flex-1">
        {text}
      </Text>
    </View>
  );

  function answerCard(job: string, a: Answer): ReactNode {
    const buttons: ({ label: string; go: () => void } | null)[] = {
      covered: [
        canEdit && item.status === 'active' && !item.archived_at
          ? {
              label: t('ask.startClaim'),
              go: () => router.push({ pathname: '/items/[id]/claim', params: { id: itemId } }),
            }
          : null,
        { label: t('ask.another'), go: again },
      ],
      not_covered: [
        { label: t('ask.findCentre'), go: findCentre },
        { label: t('ask.another'), go: again },
      ],
      unclear: [
        canEdit ? { label: t('ask.addTerms'), go: addTerms } : null,
        { label: t('ask.findCentre'), go: findCentre },
        { label: t('ask.another'), go: again },
      ],
      info: [{ label: t('ask.another'), go: again }],
    }[a.verdict];
    return (
      <>
        <Card className="gap-4" accessibilityLiveRegion="polite">
          <Verdict is={a.verdict} />
          <Text variant="body">{a.text ?? t('ask.noAnswer')}</Text>
          {a.quotes.map((q, n) => {
            const paper = papers.find((d) => d.id === q.document_id);
            const from = paper
              ? [t(`docs.kind.${paper.kind}`), q.page && t('ask.page', { page: q.page })]
                  .filter(Boolean)
                  .join(', ')
              : t('ask.typedTerms');
            return (
              <View
                key={n}
                className={`gap-1 border-l-4 pl-4 ${a.verdict === 'not_covered' ? 'border-expired-dot' : 'border-brand-600'}`}
              >
                <Text variant="body" tone="ink-600">
                  {`“${q.text.replace(/^["“]|["”]$/g, '')}”`}
                </Text>
                {paper ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={from}
                    accessibilityHint={t('review.open')}
                    onPress={() => openDocument(paper, t)}
                    className="min-h-11 flex-row items-center gap-1"
                  >
                    <Text variant="caption" weight="600" tone="ink-600">
                      {from}
                    </Text>
                    <ChevronRight size={16} color={palette.ink600} />
                  </Pressable>
                ) : (
                  <Text variant="caption" weight="600" tone="ink-600">
                    {from}
                  </Text>
                )}
              </View>
            );
          })}
          <Text variant="caption" tone="ink-600">
            {t('ask.disclaimer')}
          </Text>
          <View className="flex-row items-center gap-2 border-t border-line pt-3">
            <Text variant="caption" tone="ink-600" className="flex-1">
              {t(rated === null ? 'ask.helpful' : 'ask.thanks')}
            </Text>
            {([true, false] as const).map((good) => (
              <Pressable
                key={String(good)}
                accessibilityRole="button"
                accessibilityLabel={t(good ? 'ask.yes' : 'ask.no')}
                accessibilityState={{ selected: rated === good }}
                onPress={() => {
                  setRated(good);
                  rate(job, good);
                }}
                className={`h-11 w-11 items-center justify-center rounded-pill ${rated === good ? 'bg-brand-50' : 'bg-surface-2'}`}
              >
                {good ? (
                  <ThumbsUp size={18} color={palette.ink900} strokeWidth={1.75} />
                ) : (
                  <ThumbsDown size={18} color={palette.ink900} strokeWidth={1.75} />
                )}
              </Pressable>
            ))}
          </View>
        </Card>
        {a.verdict === 'unclear' ? note(t('ask.clearer')) : null}
        {buttons
          .filter((b) => b !== null)
          .map((b, n) => (
            <Button
              key={b.label}
              label={b.label}
              variant={n ? 'secondary' : 'primary'}
              block
              onPress={b.go}
            />
          ))}
      </>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scroll}
          contentContainerClassName="gap-4 px-4 pb-6"
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center gap-4 pt-4">
            {back}
            <View className="flex-1">
              <Text accessibilityRole="header" variant="title">
                {t('ask.title')}
              </Text>
              <Text variant="body" tone="ink-600" numberOfLines={2}>
                {item.name}
              </Text>
            </View>
          </View>

          {step.is === 'start' ? (
            <>
              <Card className="gap-2">
                <Text accessibilityRole="header" variant="headline">
                  {t(nothing && !papers.length ? 'ask.nothing' : 'ask.reads')}
                </Text>
                {papers.map((d) => (
                  <Checkbox
                    key={d.id}
                    label={documentLabel(d, t)}
                    checked={chosen.includes(d)}
                    onChange={(on) => setChanged({ ...changed, [d.id]: on })}
                  />
                ))}
                {terms ? (
                  <View className="min-h-12 flex-row items-center gap-3">
                    <Check size={20} color={palette.covered600} />
                    <Text variant="body" className="flex-1">
                      {t('ask.typedTerms')}
                    </Text>
                  </View>
                ) : null}
                {nothing && !papers.length ? (
                  <Text variant="body" tone="ink-600">
                    {t('ask.nothingBody')}
                  </Text>
                ) : null}
                {canEdit ? (
                  <Button
                    label={t(terms ? 'ask.editTerms' : 'ask.addTerms')}
                    variant="ghost"
                    size="M"
                    onPress={addTerms}
                  />
                ) : null}
              </Card>
              {nothing ? null : (
                <View className="gap-2">
                  <Text variant="label" tone="ink-600">
                    {t('ask.tryAsking')}
                  </Text>
                  {examples(detail, t, language).map((q) => (
                    <Pressable
                      key={q}
                      accessibilityRole="button"
                      accessibilityLabel={q}
                      onPress={() => void send(q)}
                      className="min-h-12 justify-center rounded-lg border border-line bg-surface px-4 py-2 active:opacity-80"
                    >
                      <Text variant="body">{q}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {note(t('ask.privacy'))}
            </>
          ) : (
            <>
              <View className="max-w-[85%] self-end rounded-lg bg-surface-2 px-4 py-3">
                <Text variant="body">{step.question}</Text>
              </View>
              {step.is === 'asking' ? (
                <Card className="flex-row items-center gap-3" accessibilityLiveRegion="polite">
                  <ActivityIndicator color={palette.brand600} />
                  <Text variant="body" className="flex-1">
                    {t('ask.reading')}
                  </Text>
                </Card>
              ) : step.is === 'consent' ? (
                <Card className="gap-3" accessibilityLiveRegion="polite">
                  <Text variant="headline">{t('ask.consentTitle')}</Text>
                  <Text variant="body" tone="ink-600">
                    {t('ask.consentBody')}
                  </Text>
                  <Button
                    label={t('ask.consentYes')}
                    block
                    onPress={() => void agree(step.question)}
                  />
                  <Button label={t('common.cancel')} variant="secondary" block onPress={again} />
                </Card>
              ) : step.is === 'problem' ? (
                <Card className="gap-3" accessibilityLiveRegion="polite">
                  <Text variant="body">{t(`ask.problem.${step.why}`)}</Text>
                  {step.why === 'quota' ? null : (
                    <Button
                      label={t('ask.tryAgain')}
                      variant="tonal"
                      block
                      onPress={() => void send(step.question)}
                    />
                  )}
                </Card>
              ) : (
                answerCard(step.job, step.answer)
              )}
            </>
          )}
        </ScrollView>

        <View className="gap-2 px-4 pb-2 pt-3">
          <View className="flex-row items-end gap-2 rounded-xl bg-surface py-1 pl-4 pr-1">
            <TextInput
              value={listening ? voice.words : typed}
              onChangeText={setTyped}
              editable={!listening}
              multiline
              // The browser's box is two lines high unless told; a phone's grows by itself
              {...(Platform.OS === 'web'
                ? { rows: Math.min(5, Math.ceil(question.length / 26) || 1) }
                : null)}
              maxLength={MAX_QUESTION}
              accessibilityLabel={t('ask.field')}
              placeholder={t(listening ? 'ask.listening' : 'ask.field')}
              placeholderTextColor={palette.ink400}
              className="max-h-32 min-w-0 flex-1 py-3.5 text-ink-900"
              style={[
                textStyle('body', language, mode),
                { minHeight: simple ? 56 : 48, textAlignVertical: 'center' },
              ]}
            />
            {speaks ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(listening ? 'ask.stopListening' : 'ask.speak')}
                onPress={() => {
                  if (listening) {
                    setTyped(voice.words);
                    voice.stop();
                  } else voice.start();
                }}
                className="h-12 w-12 items-center justify-center rounded-pill"
              >
                {listening ? (
                  <Square size={20} color={palette.expired700} />
                ) : (
                  <Mic size={22} color={palette.ink900} strokeWidth={1.75} />
                )}
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('ask.send')}
              accessibilityState={{ disabled: cantSend }}
              disabled={cantSend}
              onPress={() => {
                if (listening) voice.stop();
                void send(question);
              }}
              className={`h-12 w-12 items-center justify-center rounded-pill bg-primary ${cantSend ? 'opacity-40' : ''}`}
            >
              <ArrowUp size={22} color={palette.onPrimary} />
            </Pressable>
          </View>
          {voice.problem ? (
            <Text variant="caption" tone="expired-700" accessibilityRole="alert">
              {t(`voice.error.${voice.problem}`)}
            </Text>
          ) : null}
          {status?.available ? (
            <Text variant="caption" tone="ink-600" className="text-center">
              {t('ask.left', { count: left })}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
