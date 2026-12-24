// Is what someone typed as a name a name at all? Stops blanks, "....", "1234", "aaaa" and keys struck
// at random, and lets through every real thing: "AC", "TV", "FHM1408BDL", "फ्रिज", "55 inch TV".
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** Keys struck at random, one key held down, or no letter at all */
export function isJunk(text: string): boolean {
  const s = text.trim().toLowerCase();
  if (!/\p{L}/u.test(s)) return true;
  if (/(\p{L})\1{3}/u.test(s)) return true; // the same key held down
  for (const word of s.split(/[^a-z0-9]+/)) {
    if (!/^[a-z]{4,}$/.test(word)) continue;
    if (KEY_ROWS.some((row) => row.includes(word) && word !== 'were')) return true;
    if (word.length >= 6 && !/[aeiouy]/.test(word)) return true;
  }
  return false;
}

export function isRealName(text: string): boolean {
  const s = text.trim().toLowerCase();
  // Hindi vowel signs count too ("घी"), and so do models of one letter ("M31")
  if ((s.match(/[\p{L}\p{M}]/gu) ?? []).length < 2 && !/^[a-z][ -]?\d{2,4}$/.test(s)) return false;
  return !isJunk(s);
}
