import { STATE_VERSION, PIN, CURRENCY } from './config';
import { digest } from './crypto';
import { cloneAccounts, decimalsFor, seedAccounts } from './model';

// The single versioned file. Reads tolerate a missing or unreadable file and
// fall back to a fresh seed; writes are atomic in the main process.

const isShaped = (value) =>
  value &&
  typeof value === 'object' &&
  value.v === STATE_VERSION &&
  Array.isArray(value.accounts) &&
  value.accounts.length > 0;

export async function loadPortfolio(seedRows) {
  let raw = null;
  try {
    raw = await window.api?.readPortfolio?.();
  } catch {
    raw = null;
  }

  if (!isShaped(raw)) {
    return {
      v: STATE_VERSION,
      pinHash: await digest(PIN),
      currency: CURRENCY,
      snapshot: null,
      accounts: seedAccounts(seedRows),
    };
  }

  // Prices and display names always come from the current market table; the
  // stored file only carries balances, addresses and history.
  const byTicker = new Map(seedRows.map((row) => [row.ticker.toUpperCase(), row]));
  const accounts = raw.accounts.map((account) => {
    const row = byTicker.get(String(account.ticker).toUpperCase());
    if (!row) return account;
    return {
      ...account,
      name: row.name,
      priceUsd: Number(row.priceUsd) || account.priceUsd,
      decimals: account.decimals ?? decimalsFor(account.ticker),
      history: Array.isArray(account.history) ? account.history : [],
    };
  });

  return {
    v: STATE_VERSION,
    pinHash: typeof raw.pinHash === 'string' && raw.pinHash.length === 64
      ? raw.pinHash
      : await digest(PIN),
    currency: typeof raw.currency === 'string' ? raw.currency : CURRENCY,
    snapshot: raw.snapshot && Array.isArray(raw.snapshot.accounts)
      ? { accounts: cloneAccounts(raw.snapshot.accounts) }
      : null,
    accounts,
  };
}

export async function savePortfolio(state) {
  if (!state) return false;
  const payload = {
    v: STATE_VERSION,
    pinHash: state.pinHash,
    currency: state.currency,
    snapshot: state.snapshot,
    accounts: state.accounts,
  };
  try {
    return await window.api?.writePortfolio?.(payload);
  } catch {
    return false;
  }
}
