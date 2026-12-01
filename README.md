# Yoga Schedules

Upcoming classes from several studios on one page, pulled from each studio's own booking API. Also publishes an iCal feed you can subscribe to in Google Calendar.

| Studio | Platform |
|---|---|
| Soul 19 | Walla |
| Radiant Roots | Arketa |
| Climbing Collective (Longmont) | Approach |

## How it works

A GitHub Action runs every ~30 min. It runs `scripts/fetch.mjs`, which writes `public/schedule.json` and `public/schedule.ics`, then deploys `public/` to GitHub Pages. If one studio fails, the rest still publish.

Climbing Collective's API rejects server requests but allows browsers, so the page fetches it live. It's not in the `.ics` feed. See [docs/design.md](docs/design.md).

## Setup

1. Push to GitHub as a **public** repo.
2. Go to **Settings → Pages → Source: GitHub Actions**.
3. Run the workflow once from **Actions → Fetch schedules & deploy → Run workflow**.

GitHub disables scheduled workflows after 60 days with no repo activity. Re-enable it from the Actions tab if updates stop.

## Local

```sh
npm test         # unit tests
npm run fetch    # hit live APIs, write public/schedule.{json,ics}
npm run serve    # view at http://localhost:3000
```

## Adding a studio

Add an entry to `SOURCES` in `public/sources.mjs` with `fetch(from, to)` and `normalize(raw)`. Set `clientSide: true` if the API only works from a browser. To find a studio's API, open its schedule page with DevTools → Network → Fetch/XHR.

## Google Calendar

- **+ Google Cal** on a class adds that single event.
- **Subscribe** (page footer) adds the whole feed. Google refreshes subscribed calendars only every 8–24 h, so check the page for last-minute changes.
