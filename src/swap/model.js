// Shared swap model. Quotes are reference quotes built from the market table
// already on screen; execution is handed off to a hosted provider because a
// cross-chain swap cannot be signed as one transaction on one chain.
//
// Everything here is pure except the history helpers, which keep a small
// localStorage ledger of provider hand-offs so the History tab has real rows.

import { displayNameFor, iconFor, localIconFor, marketById, markets } from '../data/market';
import { regionLocale } from '../settings/store';

const WALLET_TICKERS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'LTC', 'DOGE', 'AVAX', 'USDT', 'USDC', 'TRX'];

const EVM_TICKERS = new Set(['ETH', 'BNB', 'AVAX', 'USDT', 'USDC']);
const SOL_TICKERS = new Set(['SOL']);

function collectAssets() {
  const seen = new Set();
  const rows = [];
  const sorted = [...markets].sort((a, b) => (a.marketCapRank || 1e9) - (b.marketCapRank || 1e9));
  for (const market of sorted) {
    const ticker = String(market.ticker || '').toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    if (!market.price || !Number.isFinite(Number(market.price))) continue;
    // Feed ids include pairs and synthetic basket tokens; the picker only wants
    // plain ticker marks.
    if (!/^[A-Z0-9]{2,12}$/.test(ticker)) continue;
    seen.add(ticker);
    rows.push({
      id: market.id,
      ticker,
      name: displayNameFor(market),
      price: Number(market.price),
      image: market.image || '',
      icon: iconFor(market),
      localIcon: localIconFor(market),
    });
    if (rows.length >= 600) break;
  }
  // Wallet assets are always offered even if the market capture is stale.
  for (const ticker of WALLET_TICKERS) {
    if (seen.has(ticker)) continue;
    const market = markets.find((entry) => String(entry.ticker).toUpperCase() === ticker);
    if (!market) continue;
    seen.add(ticker);
    rows.unshift({
      id: market.id,
      ticker,
      name: displayNameFor(market),
      price: Number(market.price) || 0,
      image: market.image || '',
      icon: iconFor(market),
      localIcon: localIconFor(market),
    });
  }
  return rows;
}

export const SWAP_ASSETS = collectAssets();

const byTicker = new Map(SWAP_ASSETS.map((asset) => [asset.ticker, asset]));
const byId = new Map(SWAP_ASSETS.map((asset) => [asset.id, asset]));

export function swapAsset(ticker) {
  return byTicker.get(String(ticker || '').toUpperCase()) || null;
}

export function swapAssetById(id) {
  return byId.get(id) || null;
}

export function normaliseSwapAmount(value) {
  const raw = String(value ?? '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const first = raw.indexOf('.');
  if (first === -1) return raw;
  return raw.slice(0, first + 1) + raw.slice(first + 1).replace(/\./g, '');
}

export function decimalText(value, maximum = 8) {
  if (!Number.isFinite(Number(value))) return '0';
  const fixed = Number(value).toFixed(maximum).replace(/0+$/, '').replace(/\.$/, '');
  return fixed === '' || fixed === '-' ? '0' : fixed;
}

export function quoteSwap({ from, to, amount }) {
  const source = swapAsset(from);
  const target = swapAsset(to);
  const value = Number(amount);
  if (!source || !target || source.ticker === target.ticker) return null;
  if (!Number.isFinite(value) || value <= 0) return null;
  if (!(source.price > 0) || !(target.price > 0)) return null;
  const referenceRate = source.price / target.price;
  // Hosted swap desks price in a spread. Keeping one explicit number here means
  // the UI never implies the reference rate is executable.
  const feeRate = 0.0075;
  const receive = value * referenceRate * (1 - feeRate);
  return {
    from: source,
    to: target,
    amount: value,
    amountText: decimalText(value, 8),
    receive,
    receiveText: decimalText(receive, 8),
    referenceRate,
    feeRate,
    feeUsd: value * source.price * feeRate,
    usd: value * source.price,
    at: Date.now(),
  };
}

function providerLinks(quote) {
  const from = quote.from.ticker.toLowerCase();
  const to = quote.to.ticker.toLowerCase();
  const amount = encodeURIComponent(quote.amountText);
  const links = [];

  if (EVM_TICKERS.has(quote.from.ticker) && EVM_TICKERS.has(quote.to.ticker)) {
    links.push({
      id: 'one-inch',
      name: '1inch',
      note: 'On-chain DEX aggregator · Ethereum mainnet · wallet signature required',
      url: `https://app.1inch.io/#/1/simple/swap/${quote.from.ticker}/${quote.to.ticker}/${amount}`,
    });
  }
  if (SOL_TICKERS.has(quote.from.ticker) || SOL_TICKERS.has(quote.to.ticker)) {
    links.push({
      id: 'jupiter',
      name: 'Jupiter',
      note: 'Solana DEX aggregator · wallet signature required',
      url: `https://jup.ag/swap/${quote.from.ticker}-${quote.to.ticker}`,
    });
  }

  links.push(
    {
      id: 'simpleswap',
      name: 'SimpleSwap',
      note: 'Hosted exchange · no account · floating or fixed rate',
      url: `https://simpleswap.io/?from=${from}&to=${to}&amount=${amount}`,
    },
    {
      id: 'changenow',
      name: 'ChangeNOW',
      note: 'Hosted exchange · no account · KYC may apply',
      url: `https://changenow.io/exchange?from=${from}&to=${to}&amount=${amount}`,
    },
  );

  return links;
}

export function quoteProviders(quote) {
  return quote ? providerLinks(quote) : [];
}

const HISTORY_KEY = 'ledger-wallet-swap-history-v1';
const HISTORY_EVENT = 'ledger-wallet-swap-history';

function safeParse(text) {
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readSwapHistory() {
  try {
    return safeParse(window.localStorage.getItem(HISTORY_KEY));
  } catch {
    return [];
  }
}

function writeSwapHistory(rows) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(rows.slice(0, 40)));
    window.dispatchEvent(new CustomEvent(HISTORY_EVENT));
  } catch {
    /* a locked-down profile simply does not keep history */
  }
}

export function subscribeSwapHistory(listener) {
  window.addEventListener(HISTORY_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(HISTORY_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function recordSwapHandoff(quote, provider) {
  if (!quote || !provider) return null;
  const row = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
    from: quote.from.ticker,
    to: quote.to.ticker,
    fromName: quote.from.name,
    toName: quote.to.name,
    amountText: quote.amountText,
    receiveText: quote.receiveText,
    usd: quote.usd,
    provider: { id: provider.id, name: provider.name, url: provider.url },
  };
  const next = [row, ...readSwapHistory()].slice(0, 40);
  writeSwapHistory(next);
  return row;
}

export function clearSwapHistory() {
  writeSwapHistory([]);
}

export function swapHistoryDate(timestamp) {
  if (!timestamp) return '';
  return new Date(Number(timestamp)).toLocaleString(regionLocale(), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export { WALLET_TICKERS };
