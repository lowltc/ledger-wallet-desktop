import snapshot from './market-snapshot.json';
import currencies from './currencies.json';

// A stablecoin list the way the shipped app groups them: the market API's
// category field is sparse, so the client keeps its own set.
const STABLECOIN_TICKERS = new Set([
  'USDT', 'USDC', 'DAI', 'TUSD', 'USDP', 'GUSD', 'PYUSD', 'FDUSD', 'USDS',
  'EURC', 'EURT', 'BUSD', 'USTC', 'USDD', 'FRAX', 'LUSD', 'SUSD', 'CRVUSD',
]);

// The frozen capture seeds the first paint; the live feed replaces it as soon
// as the first response lands, so a cold start never shows an empty table.
export const counterCurrency = snapshot.counterCurrency.toUpperCase();

export let globalMarket = snapshot.global;

export let fearAndGreed = snapshot.fearAndGreed;

export let trending = snapshot.trendingRows;

export let markets = snapshot.markets;

let byId = new Map(markets.map((market) => [market.id, market]));

let version = 0;
const listeners = new Set();

export function subscribeMarket(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function marketVersion() {
  return version;
}

export function applyMarketFeed({ markets: nextMarkets, trending: nextTrending, global: nextGlobal }) {
  if (Array.isArray(nextMarkets) && nextMarkets.length > 0) {
    markets = nextMarkets;
    byId = new Map(markets.map((market) => [market.id, market]));
  }
  if (Array.isArray(nextTrending) && nextTrending.length > 0) {
    trending = nextTrending;
  }
  if (nextGlobal && typeof nextGlobal === 'object') {
    globalMarket = nextGlobal;
  }
  version += 1;
  for (const listener of listeners) listener();
}

export function marketById(id) {
  return byId.get(id) || null;
}

/** True for the tickers the shipped app groups under Stablecoins. */
export const isStablecoin = (ticker) => STABLECOIN_TICKERS.has(String(ticker).toUpperCase());

const isStable = (market) => isStablecoin(market.ticker);

/** Top rows for the Crypto table: highest market cap, stablecoins excluded. */
export function topCryptoRows(count = 4) {
  return markets
    .filter((market) => !isStable(market))
    .sort((a, b) => a.marketCapRank - b.marketCapRank)
    .slice(0, count);
}

/** Top rows for the Stablecoins table. */
export function topStablecoinRows(count = 2) {
  return markets
    .filter(isStable)
    .sort((a, b) => a.marketCapRank - b.marketCapRank)
    .slice(0, count);
}

/** Currency metadata (unit code, magnitude, colour) keyed by ledger id. */
const currencyById = new Map(currencies.map((currency) => [currency.id, currency]));

export function currencyFor(marketId) {
  const market = byId.get(marketId);
  if (!market) return null;
  return currencyById.get(marketId) || currencyById.get(market.ticker) || null;
}

export function unitCodeFor(market) {
  const currency = currencyById.get(market.id);
  if (currency?.unitCode) return currency.unitCode;
  return String(market.ticker).toUpperCase();
}

// Display names come from the currency table the shipped app renders, not
// from the market feed: BNB reads "BNB Smart Chain" and XRP reads "XRPL".
const DISPLAY_NAMES = {
  bitcoin: 'Bitcoin',
  ethereum: 'Ethereum',
  binancecoin: 'BNB Smart Chain',
  bnb: 'BNB Smart Chain',
  ripple: 'XRPL',
  xrp: 'XRPL',
  tether: 'Tether USD',
  'usd-coin': 'USD Coin',
};

export function displayNameFor(market) {
  const currency = currencyById.get(market.id);
  return DISPLAY_NAMES[market.id] || currency?.name || market.name;
}

/** Coin icon: the shipped app loads its ticker mark from its own icon CDN. */
export function iconFor(market) {
  const ticker = String(market.ticker).toUpperCase();
  return `https://crypto-icons.ledger.com/${ticker}.png`;
}

/** Feed artwork, used when the CDN has no mark for the ticker. */
export function remoteIconFor(market) {
  return market.image || '';
}

/** Vendored copy, last resort when the network is not there. */
export function localIconFor(market) {
  const ticker = String(market.ticker).toUpperCase();
  return `../static/coins/${ticker}.png`;
}

export const snapshotCapturedAt = snapshot.capturedAt;
export const snapshotSource = snapshot.source;
