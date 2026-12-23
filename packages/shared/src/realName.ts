// Is what someone typed as a name a name at all? Stops blanks, "....", "1234", "aaaa" and keys struck
// at random, and lets through every real thing: "AC", "TV", "FHM1408BDL", "फ्रिज", "55 inch TV".
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function isRealName(text: string): boolean {
  const s = text.trim().toLowerCase();
  if ((s.match(/\p{L}/gu) ?? []).length < 2) return false;
  if (/(.)\1{3}/u.test(s)) return false; // the same key held down
  for (const word of s.split(/[^a-z0-9]+/)) {
    if (!/^[a-z]{4,}$/.test(word)) continue;
    if (KEY_ROWS.some((row) => row.includes(word) && word !== 'were')) return false;
    if (word.length >= 6 && !/[aeiouy]/.test(word)) return false;
  }
  return true;
}
