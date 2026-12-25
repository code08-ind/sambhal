import type { Group, Topic } from './types';

/** Lower case, without accents or punctuation. Hindi's vowel signs are kept: they are part of the word. */
export const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u093c]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/** Words that say nothing about what is looked for */
const SMALL = new Set(
  plain(
    'a an and are can do does for how i in is it me my of on or the to what where with का की के को क्या कैसे मैं मेरा मेरी मेरे में है हूँ से पर और',
  ).split(' '),
);

/**
 * Topics that have every word typed, best first: a word in the title counts most, then the hidden search
 * words, then the text. A word may be the start of a longer one, so results come while typing.
 */
export function find(groups: readonly Group[], typed: string): Topic[] {
  const all = plain(typed).split(' ').filter(Boolean);
  const useful = all.filter((w) => !SMALL.has(w));
  const words = useful.length ? useful : all;
  if (!words.length) return [];
  const found: { topic: Topic; score: number }[] = [];
  for (const topic of groups.flatMap((g) => g.topics)) {
    const places = [
      [topic.title, 8],
      [topic.words, 4],
      [[topic.about, ...(topic.steps ?? []), ...(topic.notes ?? [])].join(' '), 1],
    ] as const;
    let score = 0;
    for (const w of words) {
      let best = 0;
      for (const [text, worth] of places)
        for (const t of plain(text).split(' '))
          if (t.startsWith(w)) best = Math.max(best, t === w ? worth + 1 : worth);
      if (!best) {
        score = 0;
        break;
      }
      score += best;
    }
    if (score) found.push({ topic, score });
  }
  return found.sort((a, b) => b.score - a.score).map((f) => f.topic);
}
