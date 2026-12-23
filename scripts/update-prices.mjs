// Refreshes data/prices.json: each date's adult one-day online price, read from each
// resort's own online store. Runs once a day from GitHub Actions (see .github/workflows/site.yml).
//
// Every store is tried on its own. If a store fails, is blocked, or returns too few dates,
// that resort keeps its last good prices (and its older "checked" date), so the site never
// loses prices because of one bad run. Dates before today are dropped.
//
// The stores are plain web shops, not public APIs, so the page layouts and endpoints can
// change without notice. Needs Playwright with Chromium:
//   npm install --no-save playwright && npx playwright install --with-deps chromium
// Usage: node scripts/update-prices.mjs [--only id,id] [--dry-run]

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const PRICES = new URL('data/prices.json', ROOT);
const RESORTS = new URL('data/resorts.json', ROOT);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MIN_DATES = 5; // fewer than this from a store counts as a failed read

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const dryRun = args.includes('--dry-run');

const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const TODAY = todayET();
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Boyne stores (Sunday River, Saddleback, Pleasant, Sugarloaf): one call returns the whole season. */
const boyne = (origin, productId, attributeValueIds) => async ({ ctx }) => {
  const page = await ctx.newPage();
  try {
    await page.goto(origin + '/', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    const res = await page.evaluate(async ([productId, ids, start, end]) => {
      const r = await fetch('/api/v1/product-variant', {
        method: 'POST',
        headers: { 'content-type': 'application/json-patch+json', accept: 'application/json' },
        body: JSON.stringify({ ProductAttributeValueIds: ids, ProductId: productId, StartDate: start + 'T00:00:00.000Z', EndDate: end + 'T00:00:00.000Z', WithPriceLists: true, WithInventory: false }),
      });
      return { status: r.status, body: await r.text() };
    }, [productId, attributeValueIds, TODAY, addDays(TODAY, 300)]);
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const rows = JSON.parse(res.body).Variants?.[0]?.DayPriceLists || [];
    // Price is the date's full (top-tier) price. Stores that sell in price tiers put the price
    // you'd pay right now, the cheapest tier still available, in InventoryPriceListLevelPrice.
    return Object.fromEntries(rows.map(x => [x.Date.slice(0, 10), x.InventoryPriceListLevelPrice > 0 ? x.InventoryPriceListLevelPrice : x.Price]));
  } finally { await page.close(); }
};

/** Vail stores (Attitash, Wildcat): one call per date, signed with the page's verification token. */
const vail = (origin) => async ({ ctx, resort }) => {
  const page = await ctx.newPage();
  try {
    let template = null, headers = null;
    page.on('request', r => {
      const h = r.headers();
      if (!template && /\/GetLiftTickets\//.test(r.url()) && h['__requestverificationtoken']) { template = r.url(); headers = h; }
    });
    await page.goto(origin + '/plan-your-trip/lift-access/tickets.aspx', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    for (let i = 0; i < 10 && !template; i++) await sleep(1000);
    if (!template) throw new Error('ticket page did not load its price request');
    const last = resort.season?.closing || addDays(TODAY, 150);
    const out = {};
    for (let d = TODAY; d <= last; d = addDays(d, 1)) {
      const url = template.replace(/GetLiftTickets\/\d{4}-\d\d-\d\d\//, `GetLiftTickets/${d}/`).replace(/_=\d+/, '_=' + Date.now());
      const res = await page.evaluate(async ([u, token, q]) => {
        const r = await fetch(u, { headers: { 'X-Requested-With': 'XMLHttpRequest', accept: 'application/json, text/javascript, */*; q=0.01', '__RequestVerificationToken': token, 'x-queueit-ajaxpageurl': q } });
        return { status: r.status, body: await r.text() };
      }, [url, headers['__requestverificationtoken'], headers['x-queueit-ajaxpageurl'] || '']);
      if (res.status === 200) {
        const t = (JSON.parse(res.body).LiftTickets || []).find(x => x.ProductDisplay === 'Adult Tickets' && x.NumberOfDays === 1);
        if (t?.Price) out[d] = t.Price;
      }
      await sleep(300);
    }
    return out;
  } finally { await page.close(); }
};

/** Black Mountain (Jackson) and Cannon: the store's monthly price calendar (adult). */
const entabeni = (endpoint, slug, storeUrl) => async () => {
  const out = {};
  const query = 'query EcommerceProductCalendarPrices($slug: String!, $forDate: String!) { ecommerce { calendarPrices(slug: $slug, forDate: $forDate) { displayPrice date soldOut } } }';
  for (let m = 0; m < 6; m++) {
    const first = new Date(TODAY.slice(0, 7) + '-01T12:00:00Z');
    first.setUTCMonth(first.getUTCMonth() + m);
    const forDate = first.toISOString().slice(0, 10).replaceAll('-', '/');
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: storeUrl, referer: storeUrl + '/', 'user-agent': UA },
      body: JSON.stringify({ operationName: 'EcommerceProductCalendarPrices', variables: { slug, forDate }, query }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    for (const c of (await r.json()).data?.ecommerce?.calendarPrices || []) if (!c.soldOut && c.displayPrice > 0) out[c.date] = c.displayPrice;
  }
  return out;
};

/** Waterville Valley: the store lists each date's tickets; read the adult 1-day (or night-only) price. */
const waterville = (sku) => async ({ resort }) => {
  const out = {};
  const last = resort.season?.closing || addDays(TODAY, 150);
  for (let d = TODAY; d <= last; d = addDays(d, 1)) {
    const r = await fetch('https://shop2.waterville.com/getitemsfordate.ajax', {
      method: 'POST',
      headers: { 'x-requested-with': 'XMLHttpRequest', 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', referer: 'https://shop2.waterville.com/lifttickets', 'user-agent': UA },
      body: `day=${d}&ticketname=tickets&slug=%2Flifttickets`,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const m = ((await r.json()).html || '').match(/'viewItemList', (\{.*?\})\);/s);
    const item = m && JSON.parse(m[1]).items.find(i => i.sku === sku);
    if (item?.amount > 0) out[d] = item.amount;
    await sleep(200);
  }
  return out;
};

/** Cranmore (accesso store): click through to the adult 1-day calendar and read each month it loads. */
const cranmore = async ({ ctx }) => {
  const page = await ctx.newPage();
  const out = {};
  page.on('response', async res => {
    if (!/getmpctcalendar/.test(res.url())) return;
    try {
      let days = JSON.parse(await res.text()).SERVICE?.DATES?.D || [];
      if (!Array.isArray(days)) days = [days];
      for (const d of days) {
        const ct = d.PS?.P?.CT;
        const p = +(ct?.DYNAMIC_PRICING?.total_amount ?? ct?.retail_amount);
        if (p > 0) out[d.date] = p;
      }
    } catch { /* not a calendar body */ }
  });
  const clickText = t => page.evaluate(t => {
    const els = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() === t);
    els.forEach(e => (e.closest('a,button,label,[ng-click],li') || e).click());
    return els.length;
  }, t);
  try {
    await page.goto('https://cranmoremtn.store.cranmore.com/packageList/keyword/Sub_Lift', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await sleep(4000);
    if (!await clickText('Single Day')) throw new Error('no "Single Day" option');
    await sleep(6000);
    if (!await clickText('1 Day Lift Ticket')) throw new Error('no "1 Day Lift Ticket" option');
    await sleep(2000);
    await clickText('Continue');
    await sleep(6000);
    const added = await page.evaluate(() => {
      const label = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /Adult \(Ages 19-65\)/.test(e.textContent));
      let box = label;
      for (let i = 0; i < 6 && box; i++) { if (box.querySelector('button,input')) break; box = box.parentElement; }
      const plus = box && [...box.querySelectorAll('button')].find(b => /increase|add|plus|\+/i.test((b.getAttribute('aria-label') || '') + b.textContent));
      if (plus) plus.click();
      return !!plus;
    });
    if (!added) throw new Error('could not pick an adult ticket');
    await sleep(2000);
    await clickText('Continue');
    await sleep(8000);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button,a,[role=button]')].find(e => /next/i.test(`${e.getAttribute('aria-label') || ''} ${e.getAttribute('title') || ''} ${e.className || ''}`));
        if (b) b.click();
      });
      await sleep(3500);
    }
    return out;
  } finally { await page.close(); }
};

// resort id -> { source shown on the site, sessions: { session name -> reader } }
// "Beginner" isn't a session: it's the date's beginner-area ticket (tickets.beginner in resorts.json).
export const STORES = {
  'sunday-river': { source: 'https://shop.sundayriver.com/l/tickets-and-passes/tickets-and-packs/c/lift-tickets-1?321=558&322=562', sessions: { Day: boyne('https://shop.sundayriver.com', 107, [558, 562]), Beginner: boyne('https://shop.sundayriver.com', 200, [1396]) } },
  saddleback: { source: 'https://shop.saddlebackmaine.com/s/lift-tickets', sessions: { Day: boyne('https://shop.saddlebackmaine.com', 473, [3629, 3636]) } },
  'pleasant-mountain': { source: 'https://shop.pleasantmountain.com/s/ticket-packs', sessions: { Day: boyne('https://shop.pleasantmountain.com', 25, [71, 73]), Night: boyne('https://shop.pleasantmountain.com', 25, [90, 73]), Beginner: boyne('https://shop.pleasantmountain.com', 68, [289, 1866]) } },
  loon: { source: 'https://shop.loonmtn.com/s/lift-ticket', sessions: { Day: boyne('https://shop.loonmtn.com', 121, [877, 882]), Beginner: boyne('https://shop.loonmtn.com', 191, [3927]) } },
  'bretton-woods': { source: 'https://store.brettonwoods.com/s/tickets', sessions: { Day: boyne('https://store.brettonwoods.com', 227, [1889, 1895]), Beginner: boyne('https://store.brettonwoods.com', 70, [556]) } },
  sugarloaf: { source: 'https://shop.sugarloaf.com/l/lift-ticket/full-mountain/c/sugarloaf-lift-ticket?1165=2876&1164=2871', sessions: { Day: boyne('https://shop.sugarloaf.com', 387, [2871, 2876]), Beginner: boyne('https://shop.sugarloaf.com', 642, [5236, 5235]) } },
  attitash: { source: 'https://www.attitash.com/plan-your-trip/lift-access/tickets.aspx', sessions: { Day: vail('https://www.attitash.com') } },
  wildcat: { source: 'https://www.skiwildcat.com/plan-your-trip/lift-access/tickets.aspx', sessions: { Day: vail('https://www.skiwildcat.com') } },
  'black-mountain-nh': { source: 'https://estore.blackmt.com/products/lift-tickets', sessions: { Day: entabeni('https://blackmt-estore.entabeni.systems/graphql', 'lift-tickets', 'https://estore.blackmt.com') } },
  cannon: { source: 'https://estore.cannonmt.com/products/1day-lift-tickets', sessions: { Day: entabeni('https://cannonmt-estore.entabeni.systems/graphql', '1day-lift-tickets', 'https://estore.cannonmt.com') } },
  'waterville-valley': { source: 'https://shop2.waterville.com/lifttickets', sessions: { Day: waterville('TIX_ADULT_1DAY') } },
  cranmore: { source: 'https://cranmoremtn.store.cranmore.com/packageList/keyword/Sub_Lift', sessions: { Day: cranmore } },
};

async function main() {
  const prices = JSON.parse(readFileSync(PRICES, 'utf8'));
  const resorts = Object.fromEntries(JSON.parse(readFileSync(RESORTS, 'utf8')).resorts.map(r => [r.id, r]));
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1200, height: 1400 } });
  const report = [];
  for (const [id, store] of Object.entries(STORES)) {
    if (only && !only.includes(id)) continue;
    const old = prices.resorts[id] || { source: store.source, sessions: {} };
    const next = { ...old, source: store.source, sessions: { ...old.sessions } };
    let fresh = 0;
    for (const [name, read] of Object.entries(store.sessions)) {
      const resort = resorts[id] || {};
      const last = resort.season?.closing;
      let got = {}, why = '';
      try { got = await read({ ctx, resort }); } catch (e) { why = e.message.split('\n')[0]; }
      const keep = Object.fromEntries(Object.entries(got).filter(([d, p]) => d >= TODAY && (!last || d <= last) && p > 0).sort());
      const n = Object.keys(keep).length;
      if (n >= MIN_DATES) { next.sessions[name] = keep; fresh++; report.push(`${id} ${name}: ${n} dates`); }
      else {
        report.push(`${id} ${name}: ${why ? `failed (${why})` : `only ${n} dates`}, kept last good prices`);
        next.sessions[name] = Object.fromEntries(Object.entries(old.sessions?.[name] || {}).filter(([d]) => d >= TODAY));
      }
    }
    next.checked = fresh ? TODAY : (old.checked || prices.checked);
    prices.resorts[id] = next;
  }
  await browser.close();
  // The file-level date is the newest store check; each resort keeps its own.
  prices.checked = Object.values(prices.resorts).map(r => r.checked).filter(Boolean).sort().at(-1) || prices.checked;
  console.log(report.join('\n'));
  const text = JSON.stringify(prices, null, 2) + '\n';
  if (dryRun) { console.log('(dry run, not written)'); return; }
  if (text !== readFileSync(PRICES, 'utf8')) { writeFileSync(PRICES, text); console.log('prices.json updated'); }
  else console.log('prices.json unchanged');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch(e => { console.error(e); process.exit(1); });
