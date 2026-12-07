import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { displayNameFor, marketById, subscribeMarket, unitCodeFor } from '../data/market';
import { SEED_ASSETS } from './config';
import { loadPortfolio, savePortfolio } from './store';
import { cloneAccounts, totalFiat, weightedChange, withBalance, withFiatTotal, withTransfer } from './model';

// Read-only surface for the shipped screens: they never learn where the
// balances came from, only that a local portfolio exists.

const PortfolioContext = createContext(null);

function seedRows() {
  return SEED_ASSETS.map((id) => marketById(id))
    .filter(Boolean)
    .map((market) => ({
      id: market.id,
      ticker: String(unitCodeFor(market)).toUpperCase(),
      name: displayNameFor(market),
      priceUsd: Number(market.price) || 0,
    }));
}

export function PortfolioProvider({ children }) {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const timer = useRef(null);
  const stateRef = useRef(null);

  useEffect(() => {
    let alive = true;
    loadPortfolio(seedRows()).then((loaded) => {
      if (!alive) return;
      stateRef.current = loaded;
      setState(loaded);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Prices move with the feed. The stored balance never changes, so the fiat
  // figure tracks the same rate the visible tables use, minute by minute.
  useEffect(() => subscribeMarket(() => {
    const current = stateRef.current;
    if (!current) return;
    let moved = false;
    const accounts = current.accounts.map((account) => {
      const market = marketById(account.id);
      const price = Number(market?.price);
      if (!Number.isFinite(price) || price <= 0 || price === account.priceUsd) return account;
      moved = true;
      return { ...account, priceUsd: price };
    });
    if (!moved) return;
    const next = { ...current, accounts };
    stateRef.current = next;
    setState(next);
  }), []);

  // Writes are debounced so typing a balance does not hammer the disk.
  const commit = useCallback((next) => {
    stateRef.current = next;
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      savePortfolio(stateRef.current);
    }, 250);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const takeSnapshot = useCallback(() => {
    const current = stateRef.current;
    if (!current || current.snapshot) return;
    commit({ ...current, snapshot: { accounts: cloneAccounts(current.accounts) } });
  }, [commit]);

  const setBalance = useCallback((accountId, value) => {
    const current = stateRef.current;
    if (!current) return;
    takeSnapshot();
    const base = stateRef.current;
    commit({ ...base, accounts: withBalance(base.accounts, accountId, value) });
  }, [commit, takeSnapshot]);

  const setFiatValue = useCallback((value) => {
    const current = stateRef.current;
    if (!current) return;
    takeSnapshot();
    const base = stateRef.current;
    commit({ ...base, accounts: withFiatTotal(base.accounts, value) });
  }, [commit, takeSnapshot]);

  const transfer = useCallback((fromId, toId, amount) => {
    const current = stateRef.current;
    if (!current) return false;
    const applied = withTransfer(current.accounts, fromId, toId, amount);
    if (applied === current.accounts) return false;
    takeSnapshot();
    const base = stateRef.current;
    const committed = withTransfer(base.accounts, fromId, toId, amount);
    if (committed === base.accounts) return false;
    commit({ ...base, accounts: committed });
    return true;
  }, [commit, takeSnapshot]);

  const restore = useCallback(() => {
    const current = stateRef.current;
    if (!current || !current.snapshot) return;
    commit({ ...current, accounts: cloneAccounts(current.snapshot.accounts) });
  }, [commit]);

  const value = useMemo(() => {
    const accounts = state?.accounts ?? [];
    const total = totalFiat(accounts);
    return {
      state,
      ready: state !== null,
      accounts,
      total: total.toNumber(),
      change24h: weightedChange(accounts, (id) => marketById(id)?.priceChangePercentage24h),
      active: accounts.some((account) => Number(account.balance) > 0),
      open,
      setOpen,
      unlocked,
      setUnlocked,
      setBalance,
      setFiatValue,
      transfer,
      restore,
    };
  }, [state, open, unlocked, setBalance, setFiatValue, transfer, restore]);

  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  return useContext(PortfolioContext);
}
