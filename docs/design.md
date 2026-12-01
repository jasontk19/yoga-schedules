# Yoga Schedules — Design

One page that shows upcoming classes from several studios, built from each studio's own booking API. Also publishes a Google-Calendar-subscribable `.ics` feed.

## Sources

| Studio | Platform | Endpoint | Notes |
|---|---|---|---|
| Soul 19 | Walla | `GET https://api.hellowalla.com/api/dingo/v1/class_instances?location_ids[]=23224&start_time=between\|<iso>\|<iso>&per_page=100&page=N` | Headers `integration-id: 48a3ae9a-…`, `http-jwt-aud: widget`. CORS is locked to `widget.hellowalla.com`, which is why we fetch server-side. Response: `{records, total_pages}`. |
| Radiant Roots | Arketa | `GET https://widget-api-tkaeguucxq-uc.a.run.app/cLPNleQ078ancQSkDDaPofG44D63/schedule?startDateTime=&endDateTime=&timezone=America/Denver` | No auth. Response: `{data:{classes}}`. `start_time` is unix seconds, `duration` is minutes. |
| Climbing Collective (Longmont) | Approach (tilefive) | `GET https://widgets.api.prod.tilefive.com/cal?startDT=&endDT=&locationId=1&categoryId=10&page=N&pageSize=50` | Headers `authorization: climbingcollective`, `x-api-key: <public widget key>`. Paginated (`pagination.pageCount`). **`staff[]` contains PII (address, phone, DOB): emit names only.** |

All IDs and keys are the public values each studio's own widget embeds.

## Architecture

```
GitHub Action (cron */30, push, manual) ──► node scripts/fetch.mjs
        │                                  ├─ public/schedule.json
        │                                  └─ public/schedule.ics
        └─► deploy public/ to GitHub Pages (actions/deploy-pages)

public/index.html  ── fetch('schedule.json') ──► list grouped by day
```

- **No build step, no dependencies.** Node 22 (CI) built-in `fetch`, plus a hand-written ICS (about 20 lines).
- Generated files are **not committed**. Pages is deployed from the Action's artifact, so we get no commit spam every 30 min.
- Window: today through the next 14 days.

## Normalized class shape

```js
{ id, studio, title, instructor, start, end, // ISO UTC
  spotsLeft, // number | null
  bookUrl,   // studio booking page
  location } // display string
```

Each source is a small adapter in `scripts/sources.mjs`: `async fetch(from, to) → raw[]` and `normalize(raw) → Class | null` (`fetch.mjs` adds `studio`/`bookUrl`; malformed rows are skipped, not fatal). Adding a studio means adding one entry to the `SOURCES` array.

If one source fails, the run logs the error, keeps the other studios, and writes `errors[]` into the JSON so the UI can show "Soul 19 unavailable". The run fails only if every source fails.

## UI (`public/index.html`)

- Single file, vanilla JS and CSS, mobile-first, light and dark.
- Day headers with class rows: time, title, instructor, studio chip, spots left, a **Book** link and a **+ GCal** link (`calendar.google.com/calendar/render?action=TEMPLATE&…`).
- Studio filter chips (remembered in localStorage) and a "hide livestream" toggle. Arketa has Zoom classes.
- Footer: "Updated <relative time>" from `generatedAt`, plus a "Subscribe in Google Calendar" link (`https://calendar.google.com/calendar/r?cid=webcal://…/schedule.ics`) and the raw `.ics` URL.

## Google Calendar

- Per-class link: always accurate.
- Subscribed feed: one `.ics` with all studios. Google re-polls subscribed feeds only every ~8–24 h. That's a Google limitation, and the README will say so.

## Testing

- `node --test`: adapter `normalize()` against small sanitized fixtures, plus the ICS output (escaping, line folding, UTC times).
- `npm run fetch` locally hits the live APIs as a smoke test.

## Out of scope

Booking from our page (we link out), per-user filtered ICS feeds, other Climbing Collective gyms (adding one is a single config entry).

## Risks

- These are undocumented widget APIs, and any of them can change without notice. Per-source error isolation keeps the page up.
- GitHub cron can lag 5–30 min under load. Pages deploys count toward the Actions minutes quota (public repo, so free).
