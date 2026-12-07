import BigNumber from 'bignumber.js';
import { marketById } from '../data/market';
import { getSeparators } from '../lib/format';
import { languageLocale, regionLocale } from '../settings/store';

// Wallet tickers map to the market feed ids the rest of the app already reads,
// so a wallet balance and the visible market table always price from one row.
const MARKET_ID = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  LTC: 'litecoin',
  DOGE: 'dogecoin',
  AVAX: 'avalanche-2',
  USDT: 'tether',
  USDC: 'usd-coin',
  TRX: 'tron',
};

export function marketFor(ticker) {
  return marketById(MARKET_ID[String(ticker).toUpperCase()]) || null;
}

export function priceFor(ticker) {
  const price = Number(marketFor(ticker)?.price);
  return Number.isFinite(price) ? price : 0;
}

export function fiatValue(account) {
  if (!account?.balance) return 0;
  const amount = new BigNumber(account.balance);
  if (!amount.isFinite()) return 0;
  return amount.times(priceFor(account.ticker)).toNumber();
}

export function formatAmount(text, decimals = 8) {
  if (text === null || text === undefined || text === '') return '—';
  const value = new BigNumber(text);
  if (!value.isFinite()) return '—';
  const fixed = value.toFixed(Math.min(decimals, 8), BigNumber.ROUND_DOWN);
  const trimmed = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  if (trimmed === '' || trimmed === '-') return '0';
  const { decimal } = getSeparators(languageLocale());
  return decimal === '.' ? trimmed : trimmed.replace('.', decimal);
}

export function shortAddress(address, head = 6, tail = 6) {
  const text = String(address || '');
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function relativeTime(timestamp) {
  if (!timestamp) return '';
  const locale = regionLocale();
  const diff = Date.now() - Number(timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  if (diff < minute) return format.format(-Math.max(1, Math.floor(diff / 1000)), 'second');
  if (diff < hour) return format.format(-Math.floor(diff / minute), 'minute');
  if (diff < day) return format.format(-Math.floor(diff / hour), 'hour');
  if (diff < 7 * day) return format.format(-Math.floor(diff / day), 'day');
  return new Date(Number(timestamp)).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export const TICKER_MARKET_ID = MARKET_ID;
