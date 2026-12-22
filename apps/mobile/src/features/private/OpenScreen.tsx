// New phone - Open private things (Stitch Batch 8): the recovery code in six groups, or the person's
// other phone. `then`: a thing to make private once the key is here (set up on another phone first).
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { goBack } from '@/lib/nav';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, IconButton, Text, toast, useUi } from '@/ui';
import { textStyle } from '@/ui/typography';
import { ArrowLeft, Lock } from '@/ui/icons';
import { CODE_GROUPS, normaliseCode } from './crypto';
import { keepKey } from './key';
import { keyFits, lockedCount, makePrivate, openLocked } from './model';
import { type Asking, askOtherPhone, checkAnswer, decline, openWithCode } from './server';

const POLL_MS = 3000;

export function OpenScreen({ then }: { then?: string }) {
  const { t, language, mode } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id);
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const count = useMemo(() => lockedCount(db), [version]);
  const [groups, setGroups] = useState<string[]>(() => Array(CODE_GROUPS).fill(''));
  const [focused, setFocused] = useState(0);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [answer, setAnswer] = useState<'waiting' | 'declined' | 'expired' | 'wrong' | 'different'>(
    'waiting',
  );
  /** Once the other phone has answered: the number to compare */
  const [number, setNumber] = useState<string | null>(null);
  /** The key it sent, not kept until the person has said that both phones show the number */
  const [sent, setSent] = useState<Uint8Array | null>(null);
  const [same, setSame] = useState(false);

  async function opened() {
    openLocked(db);
    if (then) {
      const done = await makePrivate(db, then);
      if (done === 'files_missing') toast({ message: t('private.filesMissing'), problem: true });
    } else {
      toast({ message: t('private.opened') });
    }
    void syncNow();
    goBack();
  }

  // Waiting for the other phone
  useEffect(() => {
    if (!asking || !userId || answer !== 'waiting' || sent) return;
    let live = true;
    const id = setInterval(() => {
      void checkAnswer(userId, asking, (key) => keyFits(db, key)).then((state) => {
        if (!live || state.is === 'waiting' || state.is === 'offline') return;
        if (state.is !== 'compare') return setAnswer(state.is);
        setNumber(state.number);
        setSent(state.key);
      });
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [asking, answer, userId, sent]);

  // Both: the person says the numbers are the same, and the other phone has sent the key
  useEffect(() => {
    if (!same || !sent || !userId || answer !== 'waiting') return;
    void keepKey(userId, sent).then(opened);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when both are there
  }, [same, sent]);

  function different() {
    if (asking) void decline(asking);
    setSent(null);
    setNumber(null);
    setAnswer('different');
  }

  function type(i: number, value: string) {
    const clean = normaliseCode(value);
    if (problem) setProblem(null);
    // The whole code pasted into one box: spread it out
    if (clean.length > 4) {
      const next = [...groups];
      for (let k = 0; k < CODE_GROUPS - i; k++) next[i + k] = clean.slice(k * 4, k * 4 + 4);
      setGroups(next.map((g) => g.slice(0, 4)));
      return;
    }
    const next = [...groups];
    next[i] = clean;
    setGroups(next);
    if (clean.length === 4 && i < CODE_GROUPS - 1) inputs.current[i + 1]?.focus();
  }

  async function open() {
    if (!userId) return;
    setBusy(true);
    setProblem(null);
    const result = await openWithCode(userId, groups.join(''));
    setBusy(false);
    if (result === 'opened') return void opened();
    setProblem(t(result === 'offline' ? 'private.offline' : 'private.wrongCode'));
  }

  async function ask() {
    setProblem(null);
    setBusy(true);
    const r = await askOtherPhone();
    setBusy(false);
    if (r === 'offline') return setProblem(t('private.offline'));
    if (r === 'too_many') return setProblem(t('private.tooMany'));
    setAnswer('waiting');
    setNumber(null);
    setSent(null);
    setSame(false);
    setAsking(r);
  }

  const lock = (
    <View className="items-center py-4">
      <View className="h-20 w-20 items-center justify-center rounded-pill bg-brand-50">
        <Lock size={36} color={palette.brand700} strokeWidth={1.75} />
      </View>
    </View>
  );

  if (asking) {
    return (
      <SafeAreaView className="flex-1">
        <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
          <View className="pt-4">
            <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => setAsking(null)} />
          </View>
          {lock}
          <Text accessibilityRole="header" variant="display" className="text-center">
            {t('private.waitingTitle')}
          </Text>
          <Text variant="body" className="text-center">
            {t('private.waitingBody')}
          </Text>
          {number ? (
            <Text
              variant="display"
              tabular
              className="text-center"
              accessibilityLabel={number.replace(/ /g, '').split('').join(' ')}
            >
              {number}
            </Text>
          ) : null}
          <Text
            variant="body"
            tone={answer === 'waiting' ? 'ink-600' : 'expired-700'}
            className="text-center"
            accessibilityLiveRegion="polite"
          >
            {answer === 'waiting'
              ? t(
                  same
                    ? 'private.sameWait'
                    : number
                      ? 'private.sameQuestion'
                      : 'private.waitingOpen',
                )
              : t(`private.${answer === 'wrong' ? 'notYours' : answer}`)}
          </Text>
          {answer === 'waiting' && number && !same ? (
            <>
              <Button label={t('private.sameYes')} block onPress={() => setSame(true)} />
              <Button
                label={t('private.sameNo')}
                variant="secondary"
                block
                onPress={() => different()}
              />
            </>
          ) : null}
          {answer !== 'waiting' ? (
            <Button label={t('private.tryAgain')} block onPress={() => void ask()} />
          ) : null}
          <Button
            label={t('private.useCode')}
            variant="ghost"
            block
            onPress={() => setAsking(null)}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10" keyboardShouldPersistTaps="handled">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        {lock}
        <Text accessibilityRole="header" variant="display" className="text-center">
          {t('private.openTitle')}
        </Text>
        <Text variant="body" className="text-center">
          {count > 0 ? t('private.openBody', { count }) : t('private.openBodySetUp')}
        </Text>
        <View className="flex-row flex-wrap justify-between gap-y-3">
          {groups.map((g, i) => (
            <TextInput
              key={i}
              ref={(r) => {
                inputs.current[i] = r;
              }}
              accessibilityLabel={t('private.groupLabel', { n: i + 1 })}
              value={g}
              onChangeText={(v) => type(i, v)}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              autoFocus={i === 0}
              maxLength={i === 0 ? 40 : 4}
              onFocus={() => setFocused(i)}
              onBlur={() => setFocused((f) => (f === i ? -1 : f))}
              className={`w-[48%] rounded-md border-2 bg-surface-2 px-4 text-center text-ink-900 ${focused === i ? 'border-brand-600' : 'border-transparent'}`}
              style={[
                textStyle('title', language, mode),
                { minHeight: 56, letterSpacing: 3 },
                // The border shows focus; the browser's own ring would be a second one (web preview)
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
              ]}
            />
          ))}
        </View>
        {problem ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        <View className="items-center gap-1">
          <Button label={t('private.otherPhone')} variant="ghost" onPress={() => void ask()} />
          <Text variant="caption" tone="ink-600" className="text-center">
            {t('private.otherPhoneHint')}
          </Text>
        </View>
        <Button
          label={t('private.open')}
          block
          loading={busy}
          disabled={groups.join('').length !== 24}
          onPress={() => void open()}
        />
        <Button label={t('private.later')} variant="ghost" block onPress={() => goBack()} />
      </ScrollView>
    </SafeAreaView>
  );
}
