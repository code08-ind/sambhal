// The calendar as a file that Google Calendar, Outlook and Apple Calendar read (RFC 5545)
export interface Day {
  key: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  sub: string;
}

const safe = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n|\r|\n/g, '\\n');

/** A line holds at most 75 bytes; what is left goes on the next one, after a space */
function fold(line: string): string {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  const out: string[] = [];
  let now = '';
  for (const c of line) {
    if (bytes(now + c) > (out.length ? 74 : 75)) {
      out.push(now);
      now = '';
    }
    now += c;
  }
  return [...out, now].join('\r\n ');
}

const day = (d: string) => d.replaceAll('-', '');
const after = (d: string) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The same thing has the same id each time, so saving the file again changes dates and adds nothing twice */
export function calendarFile(days: readonly Day[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sambhal//Calendar//EN',
    'CALSCALE:GREGORIAN',
    ...days.flatMap((d) => [
      'BEGIN:VEVENT',
      `UID:${d.key.replace(':', '-')}@sambhal`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(d.date)}`,
      `DTEND;VALUE=DATE:${day(after(d.date))}`,
      `SUMMARY:${safe(d.title)}`,
      ...(d.sub ? [`DESCRIPTION:${safe(d.sub)}`] : []),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
