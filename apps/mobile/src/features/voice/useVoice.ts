// idle -> listening -> done (with words) or idle (with a reason). It listens through pauses, until Done
// is tapped or nothing was said for a while: people stop to look for the price or the serial number.
import type { Language } from '@sambhal/shared/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  askForMicrophone,
  cancel,
  finish,
  listen,
  listensOn,
  microphoneAllowed,
  useSpeechRecognitionEvent,
  worksOffline,
} from './native';

export type VoiceProblem = 'denied' | 'noSpeech' | 'offline' | 'language' | 'failed';

const problems: Record<string, VoiceProblem> = {
  'not-allowed': 'denied',
  'no-speech': 'noSpeech',
  'speech-timeout': 'noSpeech',
  network: 'offline',
  'language-not-supported': 'language',
};

/** Nothing more said for this long: they are finished */
export const QUIET_MS = 12_000;
const join = (a: string, b: string) => [a, b].filter(Boolean).join(' ');

/**
 * `atOnce`: listen as soon as the screen opens, if the microphone is already allowed.
 * `long`: go on through pauses; otherwise one sentence, as for a question.
 */
export function useVoice(firstLanguage: Language, { atOnce = true, long = true } = {}) {
  const [phase, setPhase] = useState<'idle' | 'listening' | 'done'>('idle');
  const [words, setWords] = useState('');
  const [problem, setProblem] = useState<VoiceProblem | null>(null);
  /** How loud it is, 0 to 1 */
  const [level, setLevel] = useState(0);

  // What the events below need to know at once, not at the next render
  const now = useRef({
    /** A recogniser is running, until its "end" */
    running: false,
    /** Start again in this language when the running one has ended */
    next: null as Language | null,
    language: firstLanguage,
    onDevice: false,
    /** Finished sentences; `words` has the one being said too */
    kept: '',
    words: '',
    /** Done was tapped, or it was quiet for long */
    ending: false,
    /** This phone can't listen through pauses after all */
    single: !long || !listensOn,
    quiet: undefined as ReturnType<typeof setTimeout> | undefined,
    problem: null as VoiceProblem | null,
    gone: false,
  });

  const waitForMore = useCallback(() => {
    const s = now.current;
    clearTimeout(s.quiet);
    s.quiet = setTimeout(() => {
      s.ending = true;
      if (s.running) finish();
    }, QUIET_MS);
  }, []);

  /** `more`: goes on after a pause, keeping what was said; the wait for more words goes on too */
  const begin = useCallback(async (language: Language, forceOnline = false, more = false) => {
    const s = now.current;
    s.running = true; // before waiting, so a second tap can't start another
    s.next = null;
    s.language = language;
    s.problem = null;
    if (!more) {
      s.kept = s.words = '';
      s.ending = false;
      setWords('');
    }
    setProblem(null);
    setPhase('listening');
    const fail = (p: VoiceProblem) => {
      s.running = false;
      setProblem(p);
      setPhase('idle');
    };
    try {
      if (!(await askForMicrophone())) return fail('denied');
      s.onDevice = !forceOnline && (await worksOffline(language));
      if (s.gone) return;
      if (more && s.ending) {
        s.running = false; // finished while the phone was asking
        return setPhase('done');
      }
      // The language was changed while the phone was asking
      listen((s.language = s.next ?? language), s.onDevice && !s.next, !s.single);
      s.next = null;
    } catch {
      fail('failed');
    }
  }, []);

  useSpeechRecognitionEvent('result', (e) => {
    const heard = e.results[0]?.transcript?.trim();
    const s = now.current;
    // Some phones end with an empty result: keep what was heard
    if (s.next) return;
    if (heard) {
      // Some phones say everything again with each result
      s.words = s.kept && heard.startsWith(s.kept) ? heard : join(s.kept, heard);
      setWords(s.words);
      if (long && !s.ending) waitForMore();
    }
    // The next result is about the next sentence
    if (e.isFinal) s.kept = s.words;
  });
  useSpeechRecognitionEvent('volumechange', (e) =>
    setLevel(Math.min(1, Math.max(0, e.value / 10))),
  );
  useSpeechRecognitionEvent('error', (e) => {
    if (e.error !== 'aborted') now.current.problem = problems[e.error] ?? 'failed';
  });
  useSpeechRecognitionEvent('end', () => {
    const s = now.current;
    if (!s.running) return;
    s.running = false;
    setLevel(0);
    if (s.next) return void begin(s.next);
    const pause = !s.problem || s.problem === 'noSpeech';
    if (s.words) {
      s.kept = s.words;
      // Stopped at a pause, not by the person: go on listening
      if (long && !s.ending && !s.gone && pause) return void begin(s.language, !s.onDevice, true);
      clearTimeout(s.quiet);
      return setPhase('done');
    }
    // Some makers' recognisers can't do long listening: a sentence at a time instead
    if ((s.problem === 'failed' || pause) && !s.single && !s.ending) {
      s.single = true;
      return void begin(s.language, !s.onDevice);
    }
    // The phone said it had the language, and then didn't: let it ask its service
    if (s.problem === 'language' && s.onDevice) return void begin(s.language, true);
    setProblem(s.problem ?? 'noSpeech');
    setPhase('idle');
  });

  useEffect(() => {
    const s = now.current;
    s.gone = false;
    // Already allowed: listen at once. Otherwise explain first, and ask when they tap.
    void (atOnce ? microphoneAllowed() : Promise.resolve(false))
      .then((yes) => {
        if (yes && !s.running && !s.gone) void begin(s.language);
      })
      .catch(() => undefined);
    return () => {
      s.gone = true;
      clearTimeout(s.quiet);
      if (s.running) cancel();
    };
  }, [begin, atOnce]);

  return {
    phase,
    words,
    problem,
    level,
    start: () => {
      if (!now.current.running) void begin(now.current.language);
    },
    stop: () => {
      const s = now.current;
      s.ending = true;
      clearTimeout(s.quiet);
      if (s.running) finish();
    },
    /** Speaking in the other language starts the sentence again */
    speakIn: (language: Language) => {
      const s = now.current;
      clearTimeout(s.quiet);
      s.kept = '';
      if (s.running) {
        s.next = language;
        setWords('');
        cancel();
      } else {
        s.language = language;
        s.words = '';
        setWords('');
        setProblem(null);
        setPhase('idle');
      }
    },
  };
}
