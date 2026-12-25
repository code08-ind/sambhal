// AI reading on Check details (Designs/Review Details; FR-CAP-7). With the consent on it starts by
// itself; otherwise it offers, saying what happens to the bill. What it finds goes to the form.
// On Edit it is "Improve with AI" (04_SYSTEM_DESIGN.md section 3.1): for a saved bill, and only when asked.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { loadConsents, saveConsent } from '@/features/settings/account';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, useUi } from '@/ui';
import { Sparkles } from '@/ui/icons';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { type BillReading, loadAiStatus, notOnPlan, readWithAi, triesOver, useAi } from './ai';
import type { BillMime } from './native';

type Step = 'starting' | 'offer' | 'reading' | 'done' | 'nothing' | 'failed' | 'quota';

export function AiCard({
  file,
  saved = false,
  onRead,
}: {
  file: { uri: string; mime: BillMime };
  /** A bill saved before: ask first, or every edit would use up a reading */
  saved?: boolean;
  onRead: (reading: BillReading) => void;
}) {
  const { t } = useUi();
  const { palette } = useTheme();
  const status = useAi((s) => s.status);
  const [step, setStep] = useState<Step>('starting');
  const [allowed, setAllowed] = useState(false);
  const gone = useRef(false);

  async function read() {
    setStep('reading');
    const res = await readWithAi(file);
    if (gone.current) return; // saved or left meanwhile
    if (res.outcome === 'ok') {
      const { fields } = res;
      const any = fields.items.length || fields.store_name || fields.total_paise;
      setStep(any ? 'done' : 'nothing');
      onRead(fields);
    } else if (res.outcome === 'consent_off') {
      setAllowed(false); // turned off on another phone
      setStep('offer');
    } else setStep(res.outcome);
  }
  async function turnOn() {
    setStep('reading');
    if (await saveConsent('ai_processing', true)) await read();
    else setStep('failed');
  }

  useEffect(() => {
    gone.current = false;
    void (async () => {
      await loadAiStatus().catch(() => undefined);
      if (gone.current || !useAi.getState().status?.available) return;
      if (notOnPlan(useAi.getState().status) || triesOver(useAi.getState().status)) return;
      const consents = await loadConsents();
      if (gone.current) return;
      setAllowed(!!consents.ai_processing);
      if (consents.ai_processing && !saved) await read();
      else setStep('offer');
    })();
    return () => {
      gone.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each bill
  }, [file.uri]);

  // Said once, when a bill comes in; not again on every edit
  if (notOnPlan(status))
    return saved ? null : <PaidOnly title={t('review.aiPaid')} body={t('review.aiPaidBody')} />;
  // Not while the last one is being read, or over what it found
  if (status?.available && triesOver(status) && (step === 'starting' || step === 'quota'))
    return saved ? null : <PaidOnly title={t('tries.aiOver')} body={t('review.aiPaidBody')} />;
  if (!status?.available || step === 'starting') return null;
  const left = Math.max(0, (status.limit ?? 0) - (status.used ?? 0));
  const lines: Record<Exclude<Step, 'starting'>, string> = {
    offer: t(saved ? 'review.aiImprove' : 'review.aiOffer'),
    reading: t('review.aiReading'),
    done: t('review.aiDone'),
    nothing: t('review.aiNothing'),
    failed: t('review.aiFailed'),
    quota: t('review.aiQuota'),
  };
  return (
    <Card className="gap-3" accessibilityLiveRegion="polite">
      <View className="flex-row items-center gap-3">
        {step === 'reading' ? (
          <ActivityIndicator color={palette.brand600} />
        ) : (
          <Sparkles size={20} color={palette.brand600} />
        )}
        <Text variant={step === 'offer' ? 'headline' : 'body'} className="flex-1">
          {lines[step]}
        </Text>
      </View>
      {step === 'offer' ? (
        <>
          {saved ? (
            <Text variant="body" tone="ink-600">
              {t('review.aiImproveBody')}
            </Text>
          ) : null}
          {allowed ? null : (
            <Text variant="body" tone="ink-600">
              {t('review.aiOfferBody')}
            </Text>
          )}
          <Button
            label={t('review.aiUse')}
            variant="tonal"
            size="M"
            onPress={() => void (allowed ? read() : turnOn())}
          />
        </>
      ) : null}
      {step === 'failed' ? (
        <Button label={t('review.aiAgain')} variant="tonal" size="M" onPress={() => void read()} />
      ) : null}
      {step === 'offer' || step === 'done' ? (
        <Text variant="caption" tone="ink-600">
          {t(status.once ? 'tries.aiLeft' : 'review.aiLeft', { count: left })}
        </Text>
      ) : null}
    </Card>
  );
}
