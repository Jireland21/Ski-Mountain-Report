# Ski Mountain Report

A personal, shareable website for ski areas in **Maine and eastern New Hampshire**. It shows, for each mountain:

- Today's lift hours, including night and twilight skiing
- The standard adult lift ticket price (walk-up and online) and today's cheapest option
- Date-specific deals and specials, such as L.L.Bean days, Monday Night Madness and Maine-resident Thursdays
- Trails and lifts open, plus the date of the latest mountain report, with a one-tap link to the resort's own report
- Drive time and miles from your starting point (default: Auburn, ME 04210), filterable by minutes or miles
- National Weather Service forecast for the base area: current temperature, highs and lows, and expected snow or rain with timing and amounts

The **Planner** tab ranks the open mountains in your drive range for each of the next 14 days. It uses the cheapest adult price (weight 5), the share of trails open (weight 3), and night skiing or deals (weight 1). You can adjust the weights in the page. It has a "Best by day" list and a calendar grid. The **Deals** tab lists every deal and night-skiing session by date.

## How the data stays current

| What | Where it comes from | How often |
| --- | --- | --- |
| Trails/lifts open, totals, report date, surface, base depth | SnoCountry snow-report feed (the resorts post to it) | Automatically, 4× a day via GitHub Actions (`scripts/update-conditions.mjs` → `data/conditions.json`) |
| Lift hours, ticket prices, deals, season dates | Researched by hand from each resort's website (`data/resorts.json`, with a `lastChecked` date and source link) | When re-checked |
| Weather | National Weather Service API (live, in the browser) | Every page load, cached 30 min |
| Drive time and distance | OSRM routing on OpenStreetMap (live, in the browser, no live traffic) | When the starting point changes, cached 7 days |
| Starting point lookup | Zippopotam.us (ZIP codes) and OpenStreetMap Nominatim (towns/addresses) | On demand |

No API keys are needed. The conditions updater uses SnoCountry's public sample key by default. If you get your own key, add it as a repository secret named `SNOCOUNTRY_API_KEY` and the workflow will use it.

### Prices: what "~" and "from" mean
Sunday River, Saddleback and Pleasant Mountain price every date differently, and their online stores can't be read automatically. For those, the site shows the lowest published "from" price on weekdays, and shows **Varies** on weekends and holidays rather than guessing (Saddleback's adds "under $140", its window price). A "Varies" day gets no price points in the ranking. Lost Valley, Mt. Abram and Black Mountain post fixed prices, which are used as-is.

Where each "from" price comes from (checked Dec 21, 2026):

| Mountain | Price | Source |
| --- | --- | --- |
| Sunday River | from $69 online, no ticket window | sundayriver.com (official) |
| Saddleback | from $63 online; $140 at the window | Boston.com ski guide, Dec 9, 2026; window price from saddlebackmaine.com |
| Pleasant Mountain | from $62 online | Boston.com ski guide, Dec 9, 2026 (the resort's page still shows last season) |

## Mountains included so far
Lost Valley, Sunday River, Mt. Abram, Saddleback, Pleasant Mountain and Black Mountain of Maine.

**Next to add:** the rest of Maine (Sugarloaf, Camden Snow Bowl, Big Moose, Big Rock, Titcomb, Spruce Mountain, Lonesome Pine, Hermon, Baker, Eaton, Mt. Jefferson and others) and NH resorts east of or on I-93 (Wildcat, Attitash, Cranmore, Black Mountain (Jackson), King Pine, Bretton Woods, Cannon, Loon, Waterville Valley, Gunstock, McIntyre). Most already report to the same conditions feed.

## Adding or updating a mountain
Edit `data/resorts.json`. Each resort has:
- `schedule`: rules applied in order, where a later matching rule replaces earlier ones for that date unless it has `"add": true`. Dates are `YYYY-MM-DD` or ranges `YYYY-MM-DD..YYYY-MM-DD`; `days` uses 0 = Sunday … 6 = Saturday.
- `deals`: dated or weekly specials, with optional `exclude` dates and `requires: "maine-resident"`.
- `snocountryId` for automatic conditions, and `nws` grid coordinates for weather (looked up automatically if missing).

Run the checks with:

```bash
node --test "tests/*.test.mjs"
```

## Running locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Hosting
`.github/workflows/site.yml` runs the tests, refreshes `data/conditions.json`, commits it, and publishes the site to GitHub Pages. It runs on every push to `main`, four times a day on a schedule, and on demand. GitHub Pages must be set to **Source: GitHub Actions** in the repository settings.
