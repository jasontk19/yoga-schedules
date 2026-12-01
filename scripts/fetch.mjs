import { mkdir, writeFile } from 'node:fs/promises';
import { SOURCES, collect, mergeLivestreams } from '../public/sources.mjs';
import { toIcs } from './ics.mjs';

const DAYS = 28;
const OUT = new URL('../public/', import.meta.url);

const from = new Date();
const to = new Date(from.getTime() + DAYS * 86_400_000);

const serverSources = SOURCES.filter((s) => !s.clientSide);
const results = await Promise.allSettled(serverSources.map((s) => s.fetch(from, to)));

let classes = [];
const errors = [];
results.forEach((r, i) => {
  const s = serverSources[i];
  if (r.status === 'rejected') {
    console.error(`[${s.id}] ${r.reason?.message ?? r.reason}`);
    errors.push({ studio: s.id, studioName: s.name, message: String(r.reason?.message ?? r.reason) });
    return;
  }
  const { items, bad } = collect(s, r.value);
  console.log(`[${s.id}] ${items.length} classes${bad ? `, skipped ${bad} malformed` : ''}`);
  classes.push(...items);
});

if (errors.length === serverSources.length) {
  console.error('All sources failed; not publishing.');
  process.exit(1);
}

classes = mergeLivestreams(classes).sort((a, b) => a.start.localeCompare(b.start));
const generatedAt = new Date().toISOString();
const studios = SOURCES.map(({ id, name, bookUrl, clientSide }) => ({ id, name, bookUrl, clientSide: Boolean(clientSide) }));

await mkdir(OUT, { recursive: true });
await writeFile(new URL('schedule.json', OUT), JSON.stringify({ generatedAt, rangeEnd: to.toISOString(), studios, errors, classes }, null, 1));
await writeFile(new URL('schedule.ics', OUT), toIcs(classes, generatedAt));
console.log(`Wrote ${classes.length} classes.`);
