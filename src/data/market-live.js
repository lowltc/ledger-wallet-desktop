import { applyMarketFeed } from './market';

// Live market feed. The endpoints and query shape are the ones the shipped
// renderer calls: /v3/markets paged 50 at a time for the list, and the same
// route sorted by 24h performance for the trending strip.

const BASE = 'https://countervalues.live.ledger.com';
const PAGE_SIZE = 50;
const PAGES = 12;
const REFRESH_MS = 60_000;
const TRENDING_LIMIT = 11;

const COUNTER = 'usd';

let timer = null;
let inFlight = false;

function shape(row) {
  return {
    id: row.id,
    ticker: row.ticker,
    name: row.name,
    image: row.image,
    marketCap: row.marketCap,
    marketCapRank: row.marketCapRank ?? row.marketCapRankWithoutRehypothecated,
    price: row.price,
    priceChange24h: row.priceChange24h,
    priceChangePercentage1h: row.priceChangePercentage1h,
    priceChangePercentage24h: row.priceChangePercentage24h,
    priceChangePercentage7d: row.priceChangePercentage7d,
    priceChangePercentage30d: row.priceChangePercentage30d,
    priceChangePercentage1y: row.priceChangePercentage1y,
    sparkline: Array.isArray(row.sparkline) ? row.sparkline : [],
  };
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function fetchPage(page) {
  const url = `${BASE}/v3/markets?to=${COUNTER}&page=${page}&pageSize=${PAGE_SIZE}&limit=${PAGE_SIZE}`;
  const rows = await fetchJson(url);
  return Array.isArray(rows) ? rows : [];
}

async function fetchTrending() {
  const ids = await fetchJson(`${BASE}/v3/currencies/trending`);
  if (!Array.isArray(ids)) return [];
  const wanted = ids
    .filter((entry) => entry && entry.supported !== false)
    .slice(0, TRENDING_LIMIT)
    .map((entry) => entry.id);
  if (wanted.length === 0) return [];
  const url = `${BASE}/v3/markets?to=${COUNTER}&ids=${wanted.join(',')}&pageSize=${PAGE_SIZE}`;
  const rows = await fetchJson(url);
  if (!Array.isArray(rows)) return [];
  // The feed answers in market-cap order; the strip keeps the trending rank.
  const byId = new Map(rows.map((row) => [row.id, row]));
  return wanted.map((id) => byId.get(id)).filter(Boolean);
}

async function fetchGlobal() {
  const url = `${BASE}/v3/global?to=${COUNTER}`;
  const body = await fetchJson(url);
  return body && typeof body === 'object' ? body : null;
}

async function refresh() {
  if (inFlight) return;
  inFlight = true;
  try {
    const [pages, trendingRows, global] = await Promise.all([
      Promise.all(Array.from({ length: PAGES }, (_, index) => fetchPage(index).catch(() => []))),
      fetchTrending().catch(() => []),
      fetchGlobal().catch(() => null),
    ]);

    const seen = new Set();
    const rows = [];
    for (const page of pages) {
      for (const row of page) {
        if (!row?.id || seen.has(row.id)) continue;
        seen.add(row.id);
        rows.push(shape(row));
      }
    }
    if (rows.length === 0) return;

    rows.sort((a, b) => (a.marketCapRank ?? 1e9) - (b.marketCapRank ?? 1e9));

    applyMarketFeed({
      markets: rows,
      trending: trendingRows.map(shape),
      global,
    });
  } catch {
    /* a failed poll keeps the previous rows on screen */
  } finally {
    inFlight = false;
  }
}

export function startMarketFeed() {
  if (timer) return;
  refresh();
  timer = setInterval(refresh, REFRESH_MS);
}

export function stopMarketFeed() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
