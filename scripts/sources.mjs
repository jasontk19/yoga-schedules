// Each source: { id, name, bookUrl, fetch(from: Date, to: Date) -> raw[], normalize(raw) -> Class | null }
// Keys/IDs below are the public values each studio's own booking widget embeds.

async function getJson(url, headers = {}) {
  // Some APIs (tilefive) 403 Node's default user agent.
  const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (yoga-schedules)', ...headers } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

const MAX_PAGES = 20; // guard against a runaway page count

const name = (first, last) => [first, last].filter(Boolean).join(' ') || null;

const soul19 = {
  id: 'soul19',
  name: 'Soul 19',
  bookUrl: 'https://www.soul19.com/book-a-class',
  headers: { 'integration-id': '48a3ae9a-8ab6-4554-b7d7-f4c7ae39555f', 'http-jwt-aud': 'widget' },
  async fetch(from, to) {
    const out = [];
    for (let page = 1; ; page++) {
      const q = new URLSearchParams({
        page, per_page: 100, sort: 'class_instances.start_time:asc', active: 'both',
        start_time: `between|${from.toISOString()}|${to.toISOString()}`,
        'location_ids[]': 23224,
      });
      const body = await getJson(`https://api.hellowalla.com/api/dingo/v1/class_instances?${q}`, this.headers);
      out.push(...body.records);
      if (page >= Math.min(body.total_pages ?? 1, MAX_PAGES)) return out;
    }
  },
  normalize(r) {
    if (!r.active || !r.is_public) return null;
    const cap = r.online_booking_capacity ?? r.in_studio_capacity;
    return {
      id: `soul19-${r.id}`,
      title: r.display_name || r.name,
      instructor: r.staff ? name(r.staff.first_name, r.staff.last_name) : null,
      start: r.start_time,
      end: r.end_time,
      spotsLeft: cap == null ? null : Math.max(0, cap - (r.in_person_booking_count ?? 0)),
      livestream: Boolean(r.available_as_livestream && !r.available_in_person),
      location: r.room?.name ? `Soul 19 · ${r.room.name}` : 'Soul 19',
    };
  },
};

const radiantRoots = {
  id: 'radiant-roots',
  name: 'Radiant Roots',
  bookUrl: 'https://radiantrootsboulder.com/schedule/',
  async fetch(from, to) {
    const q = new URLSearchParams({ startDateTime: from.toISOString(), endDateTime: to.toISOString(), timezone: 'America/Denver' });
    const body = await getJson(`https://widget-api-tkaeguucxq-uc.a.run.app/cLPNleQ078ancQSkDDaPofG44D63/schedule?${q}`);
    return body.data.classes;
  },
  normalize(r) {
    if (r.canceled || r.display !== 'public') return null;
    const start = new Date(r.start_time * 1000);
    const livestream = r.location_type === 'live';
    return {
      id: `radiant-roots-${r.id}`,
      title: r.name,
      instructor: r.hostName || null,
      start: start.toISOString(),
      end: new Date(start.getTime() + r.duration * 60_000).toISOString(),
      spotsLeft: r.max_capacity == null ? null : Math.max(0, r.max_capacity - (r.total_booked ?? 0)),
      livestream,
      location: livestream ? 'Livestream' : r.location_name || 'Radiant Roots',
    };
  },
};

const climbingCollective = {
  id: 'climbing-collective',
  name: 'Climbing Collective',
  bookUrl: 'https://climbingcollective.portal.approach.app/schedule?categoryIds=10',
  headers: { authorization: 'climbingcollective', 'x-api-key': 'OQ2z4Q3jSU1BW3y9dyfEW5FlEFu1ozIj7jE27qjy' },
  async fetch(from, to) {
    const out = [];
    for (let page = 1; ; page++) {
      const q = new URLSearchParams({ startDT: from.toISOString(), endDT: to.toISOString(), locationId: 1, categoryId: 10, page, pageSize: 50 });
      const body = await getJson(`https://widgets.api.prod.tilefive.com/cal?${q}`, this.headers);
      out.push(...body.bookings);
      if (page >= Math.min(body.pagination?.pageCount ?? 1, MAX_PAGES)) return out;
    }
  },
  normalize(r) {
    if (r.status !== 'active' || r.bookingAvailability !== 'PUBLIC') return null;
    // staff[] carries instructor PII (address, phone, DOB): only names leave this function.
    const instructor = (r.staff ?? []).map((s) => name(s.firstName, s.lastName)).filter(Boolean).join(', ');
    return {
      id: `climbing-collective-${r.id}`,
      title: r.name,
      instructor: instructor || null,
      start: r.startDT,
      end: r.endDT,
      spotsLeft: r.ticketsRemaining ?? null,
      livestream: false,
      location: 'Longmont Climbing Collective',
    };
  },
};

export const SOURCES = [soul19, radiantRoots, climbingCollective];
