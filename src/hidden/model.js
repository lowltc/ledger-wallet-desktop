import BigNumber from 'bignumber.js';
import { DECIMALS, DEFAULT_BALANCES, DEFAULT_DECIMALS, HISTORY_WINDOW_DAYS } from './config';

// Pure portfolio maths. Every function returns new objects; nothing here
// touches the disk, the network, or the chain.

const HEX = '0123456789abcdef';

export function decimalsFor(ticker) {
  return DECIMALS[String(ticker).toUpperCase()] ?? DEFAULT_DECIMALS;
}

// Deterministic per-account address: same id, same string on every launch, shaped
// like the chain it belongs to. A wallet that renames its addresses between starts
// is not a wallet.
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function digestOf(seed) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    state ^= seed.charCodeAt(index);
    state = Math.imul(state, 16777619) >>> 0;
  }
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state;
  };
}

function draw(next, alphabet, length) {
  let out = '';
  for (let index = 0; index < length; index += 1) out += alphabet[next() % alphabet.length];
  return out;
}

const ADDRESS_SHAPE = {
  BTC: (next) => `bc1q${draw(next, BECH32, 38)}`,
  LTC: (next) => `ltc1q${draw(next, BECH32, 38)}`,
  XRP: (next) => `r${draw(next, BASE58, 33)}`,
  SOL: (next) => draw(next, BASE58, 44),
  DOGE: (next) => `D${draw(next, BASE58, 33)}`,
  ADA: (next) => `addr1${draw(next, BECH32, 53)}`,
  DOT: (next) => `1${draw(next, BASE58, 47)}`,
  TRX: (next) => `T${draw(next, BASE58, 33)}`,
};

function peerAddress(seed, ticker) {
  const next = digestOf(`${seed}:${ticker}`);
  const shape = ADDRESS_SHAPE[String(ticker).toUpperCase()];
  if (shape) return shape(next);
  return `0x${draw(next, HEX, 40)}`;
}

// The shipped account list clips to five characters at each end.
export function shortAddress(address) {
  const text = String(address ?? '');
  if (text.length <= 13) return text;
  return `${text.slice(0, 5)}...${text.slice(-5)}`;
}

function quantise(value, decimals) {
  const amount = new BigNumber(value);
  if (!amount.isFinite() || amount.lte(0)) return new BigNumber(0);
  return new BigNumber(amount.toFixed(decimals, BigNumber.ROUND_DOWN));
}

export function accountValue(account) {
  const balance = new BigNumber(account.balance || 0);
  const price = new BigNumber(account.priceUsd || 0);
  if (!balance.isFinite() || !price.isFinite()) return new BigNumber(0);
  return balance.times(price);
}

export function totalFiat(accounts) {
  return accounts.reduce((sum, account) => sum.plus(accountValue(account)), new BigNumber(0));
}

// The hero's 24-hour figure: each holding's own day change, weighted by what
// that holding is worth. Same rates the tables below it read.
export function weightedChange(accounts, changeFor) {
  let value = new BigNumber(0);
  let weighted = new BigNumber(0);
  for (const account of accounts) {
    const change = Number(changeFor(account.id));
    if (!Number.isFinite(change)) continue;
    const holding = accountValue(account);
    if (!holding.gt(0)) continue;
    value = value.plus(holding);
    weighted = weighted.plus(holding.times(change));
  }
  if (!value.gt(0)) return 0;
  return weighted.div(value).toNumber();
}

export function displayBalance(account) {
  const value = new BigNumber(account.balance || 0);
  const fixed = value.toFixed(account.decimals ?? decimalsFor(account.ticker), BigNumber.ROUND_DOWN);
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
}

export function seedAccounts(rows) {
  return rows.map((row) => {
    const ticker = String(row.ticker).toUpperCase();
    const opening = new BigNumber(DEFAULT_BALANCES[ticker] ?? 0);
    return {
      id: row.id,
      ticker,
      name: row.name,
      decimals: decimalsFor(ticker),
      priceUsd: Number(row.priceUsd) || 0,
      balance: opening.toFixed(decimalsFor(ticker), BigNumber.ROUND_DOWN),
      address: peerAddress(row.id, ticker),
      history: [],
    };
  });
}

// Received transfers spread across the trailing window, newest first. The tail
// row absorbs the rounding remainder so the rows add up to the balance exactly.
export function makeHistory(account, now = Date.now()) {
  const total = quantise(account.balance, account.decimals);
  if (total.lte(0)) return [];

  const count = 3 + Math.floor(Math.random() * 5);
  const weights = Array.from({ length: count }, () => 0.2 + Math.random());
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) => total.times(weight).div(weightSum));

  const head = shares
    .slice(0, -1)
    .map((share) => quantise(share, account.decimals));
  const settled = head.reduce((sum, share) => sum.plus(share), new BigNumber(0));
  const tail = quantise(total.minus(settled), account.decimals);

  const amounts = [...head, tail].filter((amount) => amount.gt(0));
  const span = HISTORY_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  return amounts
    .map((amount, index) => ({
      id: `${account.id}:${now}:${index}`,
      direction: 'in',
      amount: amount.toFixed(account.decimals, BigNumber.ROUND_DOWN),
      at: now - Math.floor(((index + 0.5) / amounts.length) * span) - Math.floor(Math.random() * 3600000),
      peer: peerAddress(account.id + ':' + index + ':' + amount, account.ticker),
    }))
    .sort((a, b) => b.at - a.at);
}

export function withBalance(accounts, accountId, value, now = Date.now()) {
  return accounts.map((account) => {
    if (account.id !== accountId) return account;
    const amount = quantise(value, account.decimals);
    const next = { ...account, balance: amount.toFixed(account.decimals, BigNumber.ROUND_DOWN) };
    return { ...next, history: makeHistory(next, now) };
  });
}

// Locked fiat: the largest holding absorbs the difference so the total lands on
// the requested figure without touching the other accounts.
export function withFiatTotal(accounts, target, now = Date.now()) {
  const wanted = new BigNumber(target);
  if (!wanted.isFinite() || wanted.lt(0)) return accounts;

  let anchor = null;
  let anchorValue = new BigNumber(-1);
  for (const account of accounts) {
    if (!(account.priceUsd > 0)) continue;
    const value = accountValue(account);
    if (value.gt(anchorValue)) {
      anchor = account;
      anchorValue = value;
    }
  }
  if (!anchor) return accounts;

  const others = totalFiat(accounts.filter((account) => account.id !== anchor.id));
  const remainder = wanted.minus(others);
  if (remainder.lt(0)) return accounts;

  const balance = remainder.div(anchor.priceUsd);
  return withBalance(accounts, anchor.id, balance, now);
}

export function withTransfer(accounts, fromId, toId, amount, now = Date.now()) {
  if (fromId === toId) return accounts;
  const source = accounts.find((account) => account.id === fromId);
  const target = accounts.find((account) => account.id === toId);
  if (!source || !target) return accounts;

  const moved = quantise(amount, source.decimals);
  if (moved.lte(0)) return accounts;
  if (moved.gt(new BigNumber(source.balance))) return accounts;

  const at = now;
  return accounts.map((account) => {
    if (account.id === fromId) {
      const balance = new BigNumber(account.balance).minus(moved);
      return {
        ...account,
        balance: balance.toFixed(account.decimals, BigNumber.ROUND_DOWN),
        history: [
          {
            id: `${account.id}:${at}:out`,
            direction: 'out',
            amount: moved.toFixed(account.decimals, BigNumber.ROUND_DOWN),
            at,
            peer: target.address,
          },
          ...account.history,
        ],
      };
    }
    if (account.id === toId) {
      const credited = quantise(moved, account.decimals);
      const balance = new BigNumber(account.balance).plus(credited);
      return {
        ...account,
        balance: balance.toFixed(account.decimals, BigNumber.ROUND_DOWN),
        history: [
          {
            id: `${account.id}:${at}:in`,
            direction: 'in',
            amount: credited.toFixed(account.decimals, BigNumber.ROUND_DOWN),
            at,
            peer: source.address,
          },
          ...account.history,
        ],
      };
    }
    return account;
  });
}

export function cloneAccounts(accounts) {
  return accounts.map((account) => ({ ...account, history: account.history.map((row) => ({ ...row })) }));
}
