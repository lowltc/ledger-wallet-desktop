// Live data for the Swap route's right-hand rail.
//
// The rail is served by the hosted swap app, and that app reads two public
// endpoints: one returns the trending assets with their 24h change, the other
// returns the stablecoin interest rates. Both are fetched here on the same
// one-minute cadence as the market feed, so the rail never shows a stale list.
//
// If a fetch fails the last good snapshot stays in place and the caller falls
// back to the measured values in swap.json.

const TRENDING_BASE =
  'https://dada.api.ledger.com/v1/assets?transaction=swap&minRank=100';

const PERIODS = {
  '1D': { sortKey: 'priceChangePercentage24h', changeKey: 'priceChangePercentage24h' },
  '1W': { sortKey: 'priceChangePercentage7d', changeKey: 'priceChangePercentage7d' },
  '1M': { sortKey: 'priceChangePercentage30d', changeKey: 'priceChangePercentage30d' },
};

const APY_URL = 'https://dada.api.ledger.com/v1/assets?additionalData=apy';

const ICON_INDEX_URL = 'https://crypto-icons.ledger.com/index.json';
const ICON_BASE = 'https://crypto-icons.ledger.com/';

const REFRESH_MS = 60_000;

// The two stablecoins the rail lists, by the currency id the rate table uses.
const STABLECOINS = [
  { id: 'usd-coin', name: 'USD Coin', ticker: 'USDC', currencyId: 'ethereum/erc20/usd__coin' },
  { id: 'tether', name: 'Tether USD', ticker: 'USDT', currencyId: 'ethereum/erc20/usd_tether__erc20_' },
];

let snapshot = null;
let iconIndex = null;
let timer = null;
let period = '1D';
const snapshots = new Map();
const inflightByPeriod = new Map();
const listeners = new Set();

function notify() {
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      /* a broken subscriber must not stop the feed */
    }
  }
}

async function loadIconIndex() {
  if (iconIndex) return iconIndex;
  try {
    const response = await fetch(ICON_INDEX_URL);
    if (!response.ok) return null;
    iconIndex = await response.json();
  } catch {
    iconIndex = null;
  }
  return iconIndex;
}

// The icon index is keyed by currency id, not ticker. Try every network id the
// asset lists, then the ticker. The hosted rail falls back to a letter avatar
// when none of them resolve, which is what staked derivatives get.
function iconFor(asset, index) {
  if (!index) return null;
  const assetsIds = asset.assetsIds || {};
  const candidates = [
    ...Object.values(assetsIds),
    asset.ticker,
    String(asset.ticker || '').toLowerCase(),
  ];
  for (const candidate of candidates) {
    const entry = index[candidate];
    if (entry && entry.icon) return ICON_BASE + entry.icon;
  }
  return null;
}

function marketFor(markets, asset, changeKey) {
  const assetsIds = asset.assetsIds || {};
  const candidates = [asset.id, ...Object.values(assetsIds)];
  for (const candidate of candidates) {
    const market = markets[candidate];
    if (market && Number.isFinite(market[changeKey])) return market;
  }
  return null;
}

function rateFor(interestRates, currencyId) {
  const entry = interestRates && interestRates[currencyId];
  const rate = entry && Number(entry.rate);
  return Number.isFinite(rate) ? rate : null;
}

async function fetchRail(targetPeriod = period) {
  const spec = PERIODS[targetPeriod] || PERIODS['1D'];
  const trendingUrl =
    `${TRENDING_BASE}&sortKey=${spec.sortKey}&sortOrder=desc&pageSize=10&additionalData=marketTrend`;
  const [trendingResponse, apyResponse] = await Promise.all([
    fetch(trendingUrl),
    fetch(APY_URL),
  ]);
  if (!trendingResponse.ok || !apyResponse.ok) throw new Error('swap feed unavailable');

  const trending = await trendingResponse.json();
  const apy = await apyResponse.json();
  const index = await loadIconIndex();

  const order = trending.currenciesOrder?.metaCurrencyIds ?? [];
  const assets = trending.cryptoAssets ?? {};
  const markets = trending.markets ?? {};

  const rows = [];
  for (const id of order) {
    const asset = assets[id];
    if (!asset) continue;
    const market = marketFor(markets, asset, spec.changeKey);
    if (!market) continue;
    rows.push({
      id,
      ticker: asset.ticker,
      name: asset.name,
      change: market[spec.changeKey],
      icon: iconFor(asset, index),
    });
    // The hosted rail lists five trending assets; the endpoint returns ten.
    if (rows.length === 5) break;
  }

  const stablecoins = STABLECOINS.map((coin) => ({
    id: coin.id,
    ticker: coin.ticker,
    name: coin.name,
    apy: rateFor(apy.interestRates, coin.currencyId),
    icon: iconFor(
      { ticker: coin.ticker, assetsIds: { [coin.currencyId]: coin.currencyId } },
      index,
    ),
  }));

  if (rows.length === 0) throw new Error('swap feed returned no rows');
  return { trending: rows, stablecoins, at: Date.now(), period: targetPeriod };
}

async function refresh(targetPeriod = period) {
  if (inflightByPeriod.has(targetPeriod)) return inflightByPeriod.get(targetPeriod);
  const task = (async () => {
    try {
      const next = await fetchRail(targetPeriod);
      snapshots.set(targetPeriod, next);
      if (targetPeriod === period) {
        snapshot = next;
        notify();
      }
    } catch {
      /* keep the previous snapshot; the caller has a measured fallback */
    } finally {
      inflightByPeriod.delete(targetPeriod);
    }
  })();
  inflightByPeriod.set(targetPeriod, task);
  return task;
}

export function setSwapPeriod(next) {
  if (!PERIODS[next] || next === period) {
    if (next === period && !snapshots.has(next)) refresh(next);
    return;
  }
  period = next;
  snapshot = snapshots.get(next) || null;
  notify();
  refresh(next);
}

export function startSwapFeed() {
  if (timer !== null) return;
  refresh(period);
  timer = setInterval(() => refresh(period), REFRESH_MS);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => refresh(period));
  }
}

export function stopSwapFeed() {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

export function getSwapRail() {
  return snapshot;
}

export function subscribeSwapRail(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
