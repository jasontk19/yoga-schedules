import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, collect, mergeLivestreams } from '../public/sources.mjs';
import { toIcs } from '../scripts/ics.mjs';

const src = Object.fromEntries(SOURCES.map((s) => [s.id, s]));

test('soul19 normalize', () => {
  const c = src.soul19.normalize({
    id: 1, name: 'Soul Vinyasa', display_name: null, active: true, is_public: true,
    start_time: '2026-12-01T16:00:00.000Z', end_time: '2026-12-01T17:00:00.000Z',
    online_booking_capacity: 37, in_person_booking_count: 7,
    available_in_person: true, available_as_livestream: false,
    staff: { first_name: 'Ash', last_name: 'J' }, room: { name: 'Rainbow Room' },
  });
  assert.deepEqual(c, {
    id: 'soul19-1', title: 'Soul Vinyasa', instructor: 'Ash J',
    start: '2026-12-01T16:00:00.000Z', end: '2026-12-01T17:00:00.000Z',
    spotsLeft: 30, livestream: false, location: 'Soul 19 · Rainbow Room',
  });
  assert.equal(src.soul19.normalize({ active: false, is_public: true }), null);
});

test('radiant roots normalize converts unix seconds + duration', () => {
  const c = src['radiant-roots'].normalize({
    id: 'x', name: 'Flow', start_time: 1796151600, duration: 60, canceled: false, display: 'public',
    hostName: 'Jo', location_type: 'live', max_capacity: 10, total_booked: 12,
  });
  assert.equal(c.start, new Date(1796151600 * 1000).toISOString());
  assert.equal(Date.parse(c.end) - Date.parse(c.start), 3_600_000);
  assert.equal(c.spotsLeft, 0);
  assert.equal(c.livestream, true);
  assert.equal(src['radiant-roots'].normalize({ canceled: true, display: 'public' }), null);
});

test('climbing collective normalize keeps only staff names', () => {
  const c = src['climbing-collective'].normalize({
    id: 5, name: 'Vinyasa w/Brent', status: 'active', bookingAvailability: 'PUBLIC',
    startDT: '2026-12-02T00:30:00.000Z', endDT: '2026-12-02T01:30:00.000Z', ticketsRemaining: 9,
    staff: [{ firstName: 'Brent', lastName: 'K', email: 'secret@x', mobile: '+1', address1: '1 St' }],
  });
  assert.equal(c.instructor, 'Brent K');
  assert.equal(c.spotsLeft, 9);
  assert.doesNotMatch(JSON.stringify(c), /secret|\+1|1 St/);
});

test('ics escapes, folds, and uses UTC', () => {
  const long = 'Yin; Restore, & Breathe — '.repeat(5);
  const ics = toIcs([{
    id: 'a-1', title: long, studioName: 'Soul 19', instructor: 'Jo',
    start: '2026-12-01T16:00:00.000Z', end: '2026-12-01T17:00:00.000Z',
    location: 'Room, A', bookUrl: 'https://example.com/book',
  }], '2026-12-01T00:00:00.000Z');
  assert.match(ics, /DTSTART:20261201T160000Z\r\n/);
  assert.match(ics, /LOCATION:Room\\, A\r\n/);
  assert.match(ics, /Yin\\; Restore\\,/);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('collect skips malformed rows and tags studio', () => {
  const s = { id: 'x', name: 'X', bookUrl: 'u', normalize: (r) => (r.boom ? r.boom.x.y : { id: r.id, title: 't', start: r.s, end: r.s }) };
  const { items, bad } = collect(s, [{ id: 1, s: '2026-12-01T16:00:00Z' }, { id: 2, s: 'nope' }, { boom: {} }]);
  assert.equal(items.length, 1);
  assert.equal(bad, 2);
  assert.equal(items[0].studioName, 'X');
});

test('mergeLivestreams folds livestream into in-studio twin', () => {
  const base = { studio: 'rr', start: '2026-12-01T16:00:00.000Z', bookUrl: 'b' };
  const out = mergeLivestreams([
    { ...base, id: 'a', title: 'Studio | Flow + Meditate 60 (Music)', livestream: false },
    { ...base, id: 'b', title: 'Livestream | Flow + Meditate 60', livestream: true },
    { ...base, id: 'c', title: 'Livestream | Solo Stream', livestream: true },
    { ...base, id: 'd', title: 'Flow', livestream: true, studio: 'other' },
  ]);
  assert.deepEqual(out.map((c) => c.id), ['a', 'c', 'd']);
  assert.equal(out[0].title, 'Flow + Meditate 60 (Music)');
  assert.equal(out[0].livestreamUrl, 'b');
  assert.equal(out[1].title, 'Solo Stream');
  assert.equal(out[1].livestreamUrl, undefined);
});
