// Text the server's database can't keep: half an emoji (a long text cut in the middle of one) and NUL
// (from some PDFs). Either would make it refuse everything sent along with it.
// eslint-disable-next-line no-control-regex -- NUL is what this looks for
const BAD = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|\u0000/g;

export function cleanText<T>(value: T): T {
  if (typeof value === 'string') return value.replace(BAD, '') as T;
  if (Array.isArray(value)) return value.map(cleanText) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanText(v)])) as T;
  return value;
}
