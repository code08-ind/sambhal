// One sentence at a time: idle -> listening -> done (with words) or idle (with a reason)
import type { Language } from '@sambhal/shared/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  askForMicrophone,
  cancel,
  finish,
  listen,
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

/** `atOnce`: listen as soon as the screen opens, if the microphone is already allowed */
export function useVoice(firstLanguage: Language, atOnce = true) {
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
    words: '',
    problem: null as VoiceProblem | null,
    gone: false,
  });

  const begin = useCallback(async (language: Language, forceOnline = false) => {
    const s = now.current;
    s.running = true; // before waiting, so a second tap can't start another
    s.next = null;
    s.language = language;
    s.words = '';
    s.problem = null;
    setWords('');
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
      // The language was changed while the phone was asking
      listen((s.language = s.next ?? language), s.onDevice && !s.next);
      s.next = null;
    } catch {
      fail('failed');
    }
  }, []);

  useSpeechRecognitionEvent('result', (e) => {
    const heard = e.results[0]?.transcript?.trim();
    const s = now.current;
    // Some phones end with an empty result: keep what was heard
    if (!heard || s.next) return;
    s.words = heard;
    setWords(heard);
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
    if (s.words) return setPhase('done');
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
    stop: finish,
    /** Speaking in the other language starts the sentence again */
    speakIn: (language: Language) => {
      const s = now.current;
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
