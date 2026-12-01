import { mkdir, writeFile } from 'node:fs/promises';
import { SOURCES } from './sources.mjs';
import { toIcs } from './ics.mjs';

const DAYS = 14;
const OUT = new URL('../public/', import.meta.url);

const isValidTime = (iso) => typeof iso === 'string' && Number.isFinite(Date.parse(iso));

const from = new Date();
const to = new Date(from.getTime() + DAYS * 86_400_000);

const results = await Promise.allSettled(SOURCES.map((s) => s.fetch(from, to)));

const classes = [];
const errors = [];
results.forEach((r, i) => {
  const s = SOURCES[i];
  if (r.status === 'rejected') {
    console.error(`[${s.id}] ${r.reason?.message ?? r.reason}`);
    errors.push({ studio: s.id, studioName: s.name, message: String(r.reason?.message ?? r.reason) });
    return;
  }
  let bad = 0;
  const items = r.value.flatMap((raw) => {
    try {
      const c = s.normalize(raw);
      if (!c) return [];
      if (!isValidTime(c.start) || !isValidTime(c.end)) throw new Error('bad time');
      return [{ ...c, studio: s.id, studioName: s.name, bookUrl: s.bookUrl }];
    } catch {
      bad++;
      return [];
    }
  });
  console.log(`[${s.id}] ${items.length} classes${bad ? `, skipped ${bad} malformed` : ''}`);
  classes.push(...items);
});

if (errors.length === SOURCES.length) {
  console.error('All sources failed; not publishing.');
  process.exit(1);
}

classes.sort((a, b) => a.start.localeCompare(b.start));
const generatedAt = new Date().toISOString();
const studios = SOURCES.map(({ id, name, bookUrl }) => ({ id, name, bookUrl }));

await mkdir(OUT, { recursive: true });
await writeFile(new URL('schedule.json', OUT), JSON.stringify({ generatedAt, studios, errors, classes }, null, 1));
await writeFile(new URL('schedule.ics', OUT), toIcs(classes, generatedAt));
console.log(`Wrote ${classes.length} classes.`);
