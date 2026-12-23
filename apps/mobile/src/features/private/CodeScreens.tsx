// Extra private - Recovery code and Check the code (Stitch Batch 8). The code exists only in memory
// until Finish; then the server keeps the key locked with it, and this phone keeps the key.
import { formatDate, localDay } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { hideScreen } from '@/features/settings/appLockNative';
import { goBack } from '@/lib/nav';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Checkbox, IconButton, Text, TextField, toast, useUi } from '@/ui';
import { ArrowLeft, Download, Printer, TriangleAlert } from '@/ui/icons';
import { codeGroups, normaliseCode } from './crypto';
import { makePrivate } from './model';
import { printHtml, savePdf } from './native';
import { finishRenew, finishSetUp } from './server';
import { clearSetUp, useSetUp } from './setUpStore';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

function Steps({ step }: { step: 1 | 2 }) {
  const { t } = useUi();
  return (
    <View className="gap-2">
      <Text variant="label" tone="ink-600">
        {t('private.step', { n: step })}
      </Text>
      <View className="flex-row gap-2" accessibilityElementsHidden>
        <View className="h-1 flex-1 rounded-pill bg-brand-600" />
        <View className={`h-1 flex-1 rounded-pill ${step === 2 ? 'bg-brand-600' : 'bg-line'}`} />
      </View>
    </View>
  );
}

function Header({ title }: { title: string }) {
  const { t } = useUi();
  return (
    <View className="flex-row items-center gap-4 pt-4">
      <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      <Text accessibilityRole="header" variant="headline" className="flex-1">
        {title}
      </Text>
    </View>
  );
}

/**
 * No code being set up: finished (these screens are on their way out), or opened from nowhere. Not a
 * redirect: one would take the person away while Finish is still going back to the thing.
 */
function Gone() {
  return (
    <SafeAreaView className="flex-1 px-4">
      <Header title="" />
    </SafeAreaView>
  );
}

/** The code on paper: large, in groups, with what it is for */
function paperHtml(code: string, who: string, t: ReturnType<typeof useUi>['t'], date: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const lines = codeGroups(code);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('private.pdfTitle'))}</title></head>
<body style="font-family: Inter, 'Noto Sans Devanagari', Arial, sans-serif; padding: 48px; color: #111214">
<h1 style="font-size: 24px">${esc(t('private.pdfTitle'))}</h1>
<p style="font-size: 15px; line-height: 1.5">${esc(t('private.pdfBody'))}</p>
<p style="font-family: Menlo, Consolas, monospace; font-size: 30px; letter-spacing: 4px; line-height: 1.6; margin: 32px 0">
${[0, 2, 4].map((i) => `${lines[i]} &nbsp; ${lines[i + 1]}`).join('<br>')}</p>
<p style="font-size: 13px; color: #5b5f66">${esc(t('private.pdfAccount', { who }))}<br>${esc(t('private.pdfMade', { date }))}</p>
</body></html>`;
}

export function RecoveryCodeScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const { draft, itemId } = useSetUp();
  const user = useSession((s) => s.session?.user);
  const [wrote, setWrote] = useState(false);
  // No screenshots, and no picture of the code in the list of open apps
  const shown = draft !== null;
  useEffect(() => {
    if (!shown) return;
    void hideScreen(true, 'sambhal-recovery-code');
    return () => void hideScreen(false, 'sambhal-recovery-code');
  }, [shown]);
  if (!draft) return <Gone />;
  const groups = codeGroups(draft.code);
  const html = () =>
    paperHtml(
      draft.code,
      user?.email || user?.phone || '',
      t,
      formatDate(localDay(new Date().toISOString()), language),
    );

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <Header title={t('private.codeTitle')} />
        <Steps step={1} />
        <Text variant="body">{t('private.codeBody')}</Text>
        <Card
          className="items-center gap-2 py-6"
          accessible
          accessibilityLabel={`${t('private.codeLabel')}: ${groups.map((g) => g.split('').join(' ')).join(', ')}`}
        >
          {[0, 2, 4].map((i) => (
            <Text
              key={i}
              variant="title"
              selectable={false}
              style={{ fontFamily: mono, fontSize: 26, letterSpacing: 3 }}
            >
              {`${groups[i]}  ${groups[i + 1]}`}
            </Text>
          ))}
        </Card>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Button
              label={t('private.savePdf')}
              variant="secondary"
              block
              icon={<Download size={18} color={palette.ink900} />}
              onPress={() => void savePdf(html(), t('private.pdfTitle')).catch(() => undefined)}
            />
          </View>
          <View className="flex-1">
            <Button
              label={t('private.print')}
              variant="secondary"
              block
              icon={<Printer size={18} color={palette.ink900} />}
              onPress={() => void printHtml(html()).catch(() => undefined)}
            />
          </View>
        </View>
        <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
          <TriangleAlert size={22} color={palette.expiring700} />
          <Text variant="body" tone="expiring-700" className="flex-1">
            {t('private.codeWarning')}
          </Text>
        </View>
        {itemId ? null : (
          <Card className="bg-surface-2">
            <Text variant="body">{t('private.newCodeNote')}</Text>
          </Card>
        )}
        <Checkbox label={t('private.wroteIt')} checked={wrote} onChange={setWrote} />
        <Button
          label={t('private.next')}
          block
          disabled={!wrote}
          onPress={() =>
            itemId
              ? router.push({ pathname: '/items/[id]/private-check', params: { id: itemId } })
              : router.push('/private/check')
          }
        />
      </ScrollView>
    </SafeAreaView>
  );
}

export function CheckCodeScreen() {
  const { t } = useUi();
  const { draft, itemId } = useSetUp();
  const userId = useSession((s) => s.session?.user.id);
  const [third, setThird] = useState('');
  const [fifth, setFifth] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [elsewhere, setElsewhere] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!draft || !userId) return <Gone />;
  const groups = codeGroups(draft.code);

  async function finish() {
    if (!draft || !userId) return;
    setProblem(null);
    if (normaliseCode(third) !== groups[2] || normaliseCode(fifth) !== groups[4]) {
      return setProblem(t('private.checkWrong'));
    }
    setBusy(true);
    try {
      if (!itemId) {
        const renewed = await finishRenew(userId, draft);
        if (renewed === 'saved') {
          clearSetUp();
          toast({ message: t('private.newCodeSaved') });
          router.dismissTo('/settings/privacy');
          return;
        }
        return setProblem(
          t(
            renewed === 'sign_in'
              ? 'private.newCodeAgain'
              : renewed === 'too_many'
                ? 'private.newCodeTooMany'
                : 'private.offline',
          ),
        );
      }
      const saved = await finishSetUp(userId, draft);
      if (saved === 'offline') return setProblem(t('private.offline'));
      if (saved === 'exists') {
        setElsewhere(true);
        return setProblem(t('private.setUpElsewhere'));
      }
      clearSetUp();
      const name =
        db.select({ n: items.name }).from(items).where(eq(items.id, itemId)).get()?.n ?? '';
      const done = await makePrivate(db, itemId);
      if (done === 'done') {
        void syncNow();
        toast({ message: t('private.madePrivate', { name }) });
      } else if (done === 'files_missing') {
        toast({ message: t('private.filesMissing'), problem: true });
      }
      router.dismissTo({ pathname: '/items/[id]', params: { id: itemId } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10" keyboardShouldPersistTaps="handled">
        <Header title={t('private.checkTitle')} />
        <Steps step={2} />
        <Text variant="body">{t('private.checkBody')}</Text>
        <TextField
          label={t('private.group3')}
          value={third}
          onChangeText={setThird}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={4}
        />
        <TextField
          label={t('private.group5')}
          value={fifth}
          onChangeText={setFifth}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={4}
          onSubmitEditing={() => void finish()}
        />
        <Button label={t('private.showAgain')} variant="ghost" onPress={() => goBack()} />
        {problem ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        {elsewhere && itemId ? (
          <Button
            label={t('private.openTitle')}
            variant="secondary"
            block
            onPress={() => {
              clearSetUp();
              router.replace({ pathname: '/private/open', params: { then: itemId } });
            }}
          />
        ) : (
          <Button
            label={t('private.finish')}
            block
            loading={busy}
            disabled={third.trim().length < 4 || fifth.trim().length < 4}
            onPress={() => void finish()}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
