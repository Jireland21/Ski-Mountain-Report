# Ski Mountain Report

A personal, shareable website for ski areas in **Maine and eastern New Hampshire**. It shows, for each mountain:

- Today's lift hours, including night and twilight skiing
- The standard adult lift ticket price (walk-up and online), today's full-day price, and any cheaper half-day, twilight or night ticket
- Date-specific deals and specials, such as L.L.Bean days, Monday Night Madness and Maine-resident Thursdays
- Trails and lifts open, plus the date of the latest mountain report, with a one-tap link to the resort's own report
- Drive time and miles from your starting point, filterable by minutes or miles
- National Weather Service forecast for the base area: current temperature, highs and lows, and expected snow or rain with timing and amounts
- A short review in its details, with the full review a tap away: who the mountain suits, its trails, lifts, beginner setup, skiers vs. snowboarders, amenities, and a summary of what reviewers say

The site opens on **Find your mountain** every time it loads, refreshes included: your **starting point** (ZIP, town or address, with town suggestions as you type, or the location button, which finds where you are now and fills in the town, state and ZIP), a **max drive** in minutes or miles (leave it empty for any distance), and the **ski date** (today through April 30). A starting point is required, for **Browse all mountains** too: the site has none of its own to fall back on, so it never shows anyone else's. Yours is saved only on your device. It fills in the start, limit and date you used last time (a date that has passed goes back to today), so one tap on **Search mountains** runs the same search again. **Browse all mountains** skips the drive limit for that visit and keeps your saved one for the next. After that the search is a bar at the top; **Edit search** opens it again. The page has four views, in a bar along the bottom on a phone:

- **Explore** lists the mountains, with a map beside the list on a computer and behind **Show map** on a phone. Each row has a small illustrated postcard of the mountain, its town, the drive, whether it's open (and until when), that day's full-day adult price, and the trails and lifts open. Sort by best value, drive, price, trails open or name. **Filters** narrows the list by what's open, night skiing, deals, ability level, amenities, ticket price, and trails or lifts open. **＋ Compare** puts up to three mountains side by side. On the map, open mountains are teal pins labeled with their name and full-day price (★ and orange for the day's best pick); closed ones are gray, ones opening soon are hollow with a blue ring, and ones not open yet are hollow gray. The map starts with only the open mountains, or every one in range on a day when none is open, plus your favorites (**All pins** in **Map key & tools** adds the rest), and pins that would overlap are grouped into one. Your starting point is the blue dot, and a max drive adds a dashed circle for its rough reach, wide enough to take in every mountain within it. Mountains past your max drive don't show in the list, on the map or in **Guides**, except your favorites. **Search this area** limits the list to what the map shows, and **Set start on map** (in **Map key & tools**) lets you tap the map to choose your starting point. Tap a row or a pin for the details: hours and every ticket, the walk-up and online price, deals, trails and lifts open, the mountain report, the weather and directions. Mountains that haven't started their season are grouped at the bottom of the list (see **Opening labels**).
- **Trip Planner** is a wall calendar of the season, through April 30. Each day shows its best match's ticket price (green under $50, light blue $50 to $74, orange $75 and up, with a red dot for a deal). Tap a day and it opens in place under its week: the top 3 mountains with the rest a tap away, **Why this pick?**, and the whole day on one bar, from leaving home to getting back. The start and stop times and the gear time at each end (20 minutes unless changed) are the visitor's own. With no day open, **Make it fit you** sets the difficulty, the drive limit (the same one as the search), full-day or beginner tickets, and **What counts most**: price, drive, difficulty, open trails, and deals or night skiing. Choosing a difficulty leaves out mountains rated Limited or Not suited for it. These choices are remembered on that device.
- **Guides** draws every mountain in one range, to scale by its vertical drop, with lines at 1,000 and 2,000 ft. Slide along it (or use the arrows on a computer, or the arrow keys) and tap a peak: its guide opens right below, with the town, the drive, a summary, a Great / Good / Limited / Not suited rating for beginner, intermediate and advanced skiers, and then the whole review to scroll through. Two buttons, **Mountain details** and **Trail map**, stay at the bottom of the screen the whole way down. The range runs from nearest to farthest, or **Tallest** first, and **Beginner**, **Intermediate** and **Advanced** keep only the mountains best for that level; both choices are remembered on that device. Where sources differ on a mountain's height it's drawn halfway and shows both ends. A mountain that isn't running this season says so. There are no star scores. On a computer a table below compares every mountain's ratings (sort it by distance, ability or best overall from its menu, or click a column header to sort ascending, then descending, then back to nearest first). The drawing is in `assets/js/peaks.js`.
- **Deals** lists every deal and night-skiing session by date.

**Favorites**: tap the ☆ on a mountain's postcard (or **Add to favorites** in its details) to star it. Each one keeps its place in the list, marked with an orange star, and still shows on the list and map when it's past your max drive (tagged **Past max drive**). **☆ Saved** at the top shows only the starred ones; press it again to go back to where you were. A favorites bar above the list and map has each one's name: tap it for its details and links to its mountain report, tickets and website, and tap it again to put them away. One mountain's links show at a time. Favorites are saved in the browser on each device; they aren't put in share links.

**Full review**: each mountain's details have a short **Mountain review** with a **See full mountain review** button. It opens the whole review on a screen of its own, drawn as a run of ski posters that scrolls from the summit to the sources, one poster per subject, with buttons along the bottom that jump to any of them. On a computer each picture stays beside its words. The **Back** button, always in the top left corner, returns to the exact spot in the details. The posters open only from there; the **Guides** tab shows the same review, from the same `data/reviews.json`, on its own page. It covers trails and terrain, lifts, skier ability, beginner options (with a checklist for magic carpets, rope tows, T-bars and handle tows, a learning area, an easy way down, lessons and rentals), skiers vs. snowboarders, amenities (lodge, food, bar, lockers, childcare, lodging), what reviewers like and complain about, and its sources with the date it was researched. The posters, their pictures and their colors are in `assets/js/posters.js`, and `tests/posters.test.mjs` checks that nothing is left out for any mountain and that the words are easy to read. Its fonts (Josefin Sans and Barlow, both under the SIL Open Font License) are in `assets/fonts`.

**Season passes**: a mountain's details list every season pass that works there, each as its own entry with a line for each of its prices. They sit under headings: the mountain's own passes, then the New England, Ikon, Epic, White Mountains and Indy families, then the rest. An age selector (All, Children, Teen, Adult or Senior) keeps only the prices for that age and is remembered. Vouchers, discounts one mountain's passholders get at another, and uphill passes are in a fold below. Every pass that's also good at other mountains here has its own chain button, which opens that pass on a screen of its own, drawn as a giant lift pass: its prices and terms, a map with numbered pins, and a ticket stub for each of its mountains, even past your max drive. No other mountains show there. Tapping a mountain opens its details over the pass, and the ✕, always in the top right corner, returns to the mountain you came from. Its colors are picked at random from 20 schemes in `assets/js/lift.js`, never the same one twice in a row; `tests/lift.test.mjs` checks that text is easy to read and nothing blends into the page or the map. The passes are in `data/passes.json`. Multi-day ticket packs, cross-country-only passes and summer passes are left out.

**Budget prices**: the switch above the list (and in the Trip Planner) flips prices between the **adult full-day** ticket and each mountain's **beginner-only** ticket, such as a carpet, rope tow or learning-area ticket. The list, map, sorting and ranking all follow it. A mountain with no beginner ticket shows its full-day price in gray and says so. Each mountain's details list the beginner ticket (what it covers, its price and source) and any first-timer package with a posted price, whichever way the switch is set.

**Opening labels**: a mountain that isn't open yet shows one of three labels.

- **Opening soon**: it plans to open within 7 days of the date the data was last pulled (`updatedAt` in `data/conditions.json`). The planned day is shown, marked "not confirmed" when the mountain calls it tentative.
- **Not open yet**: its planned day is later than that, or it hasn't given one.
- **Closed for the season**: it isn't running this winter.

The planned day comes from `season` in `data/resorts.json`: `opening`, with `openingTentative` when it isn't firm; `openingTbd` when there's no day; or `closedForSeason`. If a newer snow report gives a later day, that one is used. On opening day the hours are marked "Not confirmed" until the snow report says the mountain is open. The same goes for a mountain that shut after opening early: its own reopening day counts until a report from that day or later says otherwise.

**Trail maps**: each mountain's details and its guide in the **Guides** tab have a **Trail map** button. It opens the mountain's own map page, or an archive copy (with its year noted) for small hills that don't post one. Where a mountain also offers a PDF, the button opens a small menu instead: **PDF map** (with its season and size) or **Map page**.

**Settings** holds the Maine-resident setting, the weights for Explore's **Best value** order and **Copy a link to this view**. That order scores each open mountain on its cheapest full-day adult ticket (weight 5), the share of its trails open (weight 3), and night skiing or deals (weight 1). In both places a full-day ticket is one that starts when the mountain opens, so half-day, twilight and night tickets and deals don't count toward price; on a night-only day, the night ticket is the full day. The copied link never holds your starting point. For someone who has used the site before, it goes straight to the view you were on with their own starting point, and doesn't replace the limit or date they saved. Anyone else is asked for their starting point first, then sees it. The address in the browser bar is always just the site's, so it opens on **Find your mountain**. **Data & Sources** says where each piece of data comes from and when it last updated.

## How the data stays current

| What | Where it comes from | How often |
| --- | --- | --- |
| Trails/lifts open, totals, report date, surface, base depth | SnoCountry snow-report feed (the resorts post to it) | Automatically, 4× a day via GitHub Actions (`scripts/update-conditions.mjs` → `data/conditions.json`) |
| Each date's online ticket price at the 12 date-priced mountains | Each resort's online store, read by a headless browser (`scripts/update-prices.mjs` → `data/prices.json`) | Automatically, once a day (the first scheduled run, about 5:20 AM Eastern) |
| Beginner-only tickets and first-timer packages | Researched by hand (`tickets.beginner` and `tickets.learn` in `data/resorts.json`); at Sunday River, Pleasant Mountain, Sugarloaf, Loon and Bretton Woods the price for each date comes from the store with the daily refresh | When re-checked; daily for those five |
| Lift hours, fixed ticket prices, deals, season dates | Researched by hand from each resort's website (`data/resorts.json`, with a `lastChecked` date and source link) | When re-checked |
| Storm closures, limited terrain and other dated warnings | Added by hand from each mountain's own report: closed days go in `schedule`, and warnings in `notices` (text, dates and a source link), which show in a mountain's details on those dates | When re-checked |
| Trail and lift totals the feed counts differently | `totals` in `data/resorts.json`, from the mountain's own pages; the open counts still come from the feed | When re-checked |
| Weather | National Weather Service API (live, in the browser) | Every page load, cached 30 min |
| Drive time and distance | From 04210: looked up on Google Maps in light traffic (Dec 22, 2026), saved as `driveFromDefault`. From anywhere else: OSRM routing on OpenStreetMap (live, in the browser), scaled to Google's pace. `winterRoad` keeps Waterville Valley's route off Tripoli Road, which closes for the winter | When the starting point changes, cached 7 days |
| Starting point lookup | Zippopotam.us (ZIP codes) and OpenStreetMap Nominatim (towns, addresses, and the town at your location). Town suggestions come from `data/towns.json`: approximate ZIP centers for New England and New York from the `zipcodes` package (license in `data/zipcodes-license.txt`) | On demand |
| Review guides | Written by hand from each resort's site, review sites, trip reports and articles (`data/reviews.json`, with sources and a `researched` date per guide) | When re-researched |
| Map | OpenStreetMap's standard tiles, drawn with [Leaflet](https://leafletjs.com) 1.9.4 (included in `assets/vendor/leaflet`, BSD-2 license) | Tiles load as you pan the map; Leaflet loads only when the Explore view opens |

No API keys are needed. The conditions updater uses SnoCountry's public sample key by default. If you get your own key, add it as a repository secret named `SNOCOUNTRY_API_KEY` and the workflow will use it.

The daily price refresh reads the same pages a shopper sees. These stores use bot protection and can change without notice, so a store may block GitHub's servers or stop working; when that happens, that mountain keeps its last good prices, labeled with the date they were read, and the rest of the site updates normally. Automated reading may also go against a store's terms of use. To turn it off, remove the "Refresh ticket prices" step from `.github/workflows/site.yml`.

### Prices: what "from" and "Varies" mean
Sunday River, Saddleback, Pleasant Mountain, Cranmore, Sugarloaf, Attitash, Wildcat, Black Mountain (Jackson), Loon, Bretton Woods, Cannon and Waterville Valley price every date differently, and raise the price as the date gets closer. `data/prices.json` holds each date's adult online price as listed in each resort's online store on the date it was checked (shown as "from $X", since it can only go up after that). Dates missing from that file fall back to the published "from" price on weekdays and **Varies** on weekends and holidays, and a "Varies" day gets no price points in the ranking. The other mountains post fixed prices, which are used as-is.

Price ranges as of the first check (the daily refresh keeps `data/prices.json` current):

| Mountain | Adult online price (store, Dec 21, 2026) | Window |
| --- | --- | --- |
| Sunday River | $94–$101 most midweek days, $115–$148 weekends and holidays, $49–$77 late March, $69 in April | none, online only |
| Saddleback | $63 most midweek days, $68–$132 weekends and holidays, $54 mid-March, $44 from Mar 29 | $140 |
| Pleasant Mountain | $62 weekdays, $89 weekends and holidays; night $37 ($42 Saturdays and holidays); Monday Night Madness $26; Sunday afternoon $40 | $99 |
| Cranmore | $79 Christmas week, $85 most midweek days, $104 weekends, $119 holiday weekends and Presidents' week, $59 Sunday Deal Days | $104 midweek, $134 weekends/holidays |
| Sugarloaf | $62 most Jan–Feb midweek days, $88–$112 weekends, $127 Christmas week, $105 Presidents' week, $57 March midweek, $44 from Apr 26 | $150 |
| Attitash | $119 most days, $149 weekends, holidays and vacation weeks (store sells through Apr 4) | $132 / $165 |
| Wildcat | $99 most days, $129 weekends, holidays and vacation weeks, $79 Jan 25–29 (store sells through Apr 11) | $110 / $143 |
| Black Mountain (Jackson) | $49 most days, $69–$119 on busy weekends and holidays | $149 |
| Loon | $91–$121 most midweek days, $159 most weekends and holidays, $60–$99 from late March (cheapest tier still on sale) | about $159 |
| Bretton Woods | $129 Mon–Thu, $169 Fri–Sun and holidays (store sells through Mar 18 so far) | $134 / $174 the same day |
| Cannon | $104 off-peak, $119 peak, $84 from Mar 29 | $124 / $139 |
| Waterville Valley | $92 most midweek days, $124 weekends and holidays, $131–$143 Christmas week, $67 from Mar 29 (store sells through Apr 10) | not published |

## Mountains included so far
Lost Valley, Sunday River, Mt. Abram, Saddleback, Pleasant Mountain and Black Mountain of Maine, plus the additions in groups by drive time from 04210:
- Group 1 (up to 1.5 hours): Spruce Mountain (Jay), Titcomb Mountain, Powderhouse Hill, Camden Snow Bowl, Cranmore, King Pine
- Group 2 (1.5–2 hours): Attitash, Hermon Mountain, Baker Mountain, Black Mountain (Jackson), Wildcat, Sugarloaf
- Group 3 (2–2.75 hours): McIntyre, Bretton Woods, Loon, Gunstock, Cannon, Waterville Valley
- Group 4 (northern Maine, 2.5–5 hours): Big Moose, Mt. Jefferson, Big Rock, Quoggy Jo, Lonesome Pine Trails
- Small community hills: Pinnacle Ski Club (Pittsfield, ME), Eaton Mountain (Skowhegan, ME), Abenaki (Wolfeboro, NH), Red Hill Ski Club (Moultonborough, NH), Mount Prospect Ski Tow (Lancaster, NH), Kanc Recreation Area (Lincoln, NH), Mt. Eustis (Littleton, NH)

Spruce Mountain, Powderhouse Hill, Hermon Mountain and Lonesome Pine Trails aren't in the conditions feed and haven't confirmed their 2026–27 opening, so they show "Not open yet", with their usual hours, until that changes. Hermon posts its rates but not its ski hours, so its sessions read "open–close". Baker Mountain (natural snow only) shows "Not open yet" until the feed says it's open. McIntyre's and Waterville's hours come day by day from their own calendars; Gunstock posts its lift hours day by day, so its later dates use last season's.

In group 4, Big Moose and Big Rock are in the conditions feed and post 2026–27 prices (Big Rock's come from its online store). Mt. Jefferson, Quoggy Jo and Lonesome Pine aren't in the feed. None of the three has confirmed an opening, so they show "Not open yet". Mt. Jefferson is for sale and its own site blocks automated visits, so its $30 ticket is last season's and its hours come from an undated tourism listing. Lonesome Pine's $40/$30 rates are from its own rate card (New England Ski History also lists $40 for 2026–27), and its school-vacation dates are assumed.

The small community hills aren't in the conditions feed, so they show "Not open yet" with whatever hours and prices they've posted. Abenaki (tentative opening Dec 26) and Mt. Eustis have posted 2026–27 hours; the Kanc's hours are from its 2024–25 flyer and its rates aren't online. Red Hill and Pinnacle are membership clubs (Red Hill sells no lift tickets). Mount Prospect hasn't run since 2020–21 and Eaton Mountain didn't run in 2025–26. Neither has announced anything for 2026–27, so both show "Closed for the season"; they're listed in case they reopen.

That covers every mountain in scope (all of Maine, and New Hampshire on or east of I-93).

## Adding or updating a mountain
Edit `data/resorts.json`. Each resort has:
- `schedule`: rules applied in order, where a later matching rule replaces earlier ones for that date unless it has `"add": true`. Dates are `YYYY-MM-DD` or ranges `YYYY-MM-DD..YYYY-MM-DD`; `days` uses 0 = Sunday … 6 = Saturday.
- `deals`: dated or weekly specials, with optional `exclude` dates and `requires: "maine-resident"`. Mark a deal that covers only part of the day (a night or afternoon ticket) `partial: true`, so it isn't counted as a full-day price.
- `snocountryId` for automatic conditions, and `nws` grid coordinates for weather (looked up automatically if missing).

Review guides live in `data/reviews.json`, keyed by the same resort id. Each has a `summary` of two or three sentences (shown in the **Guides** tab and in the mountain's details), an optional `status` (`label` and `note`, for a mountain that isn't running), `bestFor` levels and a 0–3 `ability` rating per level, quick `stats` (the **Guides** tab draws each mountain from its `Vertical`), an optional terrain `mix`, the `kit` (beginner) and `amenities` checklists (`[true | false | null, "detail"]`, where `null` means no source says), the six `sections` (a short `verdict` plus `points`), `reviews` (`verdict`, `liked`, `disliked`, `basis`), and `sources`. Write them in your own words; `tests/reviews.test.mjs` checks every field and flags long quoted passages.

Season passes change every year. Update `data/passes.json` when next season's go on sale: one entry per pass, never several under one name, with a line per price (`ages`, or `who` with the ages it `fits`), its `members` with any note on how it works there, its `family` heading, `off` or `ends` when sales have stopped or will, the source pages, `season` and `checked`. The tests check every price line and that every member is a mountain in `data/resorts.json`.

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
`.github/workflows/site.yml` runs the tests, refreshes `data/conditions.json` (and once a day `data/prices.json`), commits them, and publishes the site to GitHub Pages. It runs on every push to `main`, four times a day on a schedule, and on demand (a manual run refreshes prices too unless you untick the box). GitHub Pages must be set to **Source: GitHub Actions** in the repository settings.
