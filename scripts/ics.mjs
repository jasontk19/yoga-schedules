// Minimal RFC 5545 writer for a list of normalized classes.

const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Fold to 75 octets per line without splitting multi-byte characters.
function fold(line) {
  const parts = [];
  let cur = '';
  for (const ch of line) {
    const limit = parts.length ? 74 : 75; // continuation lines start with a space
    if (Buffer.byteLength(cur + ch) > limit) { parts.push(cur); cur = ''; }
    cur += ch;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export function toIcs(classes, generatedAt) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//yoga-schedules//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Yoga Schedules',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  for (const c of classes) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${c.id}@yoga-schedules`,
      `DTSTAMP:${stamp(generatedAt)}`,
      `DTSTART:${stamp(c.start)}`,
      `DTEND:${stamp(c.end)}`,
      `SUMMARY:${esc(`${c.title} · ${c.studioName}`)}`,
      `DESCRIPTION:${esc([c.instructor && `With ${c.instructor}`, `Book: ${c.bookUrl}`].filter(Boolean).join('\n'))}`,
      `LOCATION:${esc(c.location)}`,
      `URL:${c.bookUrl}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
