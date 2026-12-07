import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { walletApi } from './api';

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const [status, setStatus] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [supported, setSupported] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);
  const statusRef = useRef(null);

  const loadAccounts = useCallback(async () => {
    try {
      const list = await walletApi.accounts();
      setAccounts(list);
      return list;
    } catch (cause) {
      setError(cause.message);
      return [];
    }
  }, []);

  const refresh = useCallback(async (id) => {
    if (!statusRef.current?.unlocked) return;
    setSyncing(true);
    try {
      await walletApi.refresh(id);
      await loadAccounts();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSyncing(false);
    }
  }, [loadAccounts]);

  const boot = useCallback(async () => {
    setLoading(true);
    try {
      const next = await walletApi.status();
      statusRef.current = next;
      setStatus(next);
      const list = await walletApi.supported();
      setSupported(list);
      await loadAccounts();
      if (next.unlocked) {
        walletApi.refresh().then(loadAccounts).catch(() => {});
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      setLoading(false);
    }
  }, [loadAccounts]);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    const off = walletApi.onEvent((event) => {
      if (event === 'locked') {
        setStatus((current) => {
          const next = current ? { ...current, unlocked: false } : current;
          statusRef.current = next;
          return next;
        });
      }
    });
    return off;
  }, []);

  const applyStatus = useCallback(async (next, { reload = true } = {}) => {
    statusRef.current = next;
    setStatus(next);
    if (reload && next?.unlocked) await loadAccounts();
    if (!next?.unlocked) setAccounts((current) => current);
    return next;
  }, [loadAccounts]);

  const unlock = useCallback(async (pin) => {
    const result = await walletApi.unlock(pin);
    if (!result.ok) {
      throw new Error(
        result.reason === 'locked'
          ? 'Too many attempts. Try again in a few minutes.'
          : 'That PIN is not correct.',
      );
    }
    await applyStatus(result.data?.status ?? result.status);
    walletApi.refresh().then(loadAccounts).catch(() => {});
    return result;
  }, [applyStatus, loadAccounts]);

  const create = useCallback(async (pin) => {
    const result = await walletApi.create(pin);
    await applyStatus(result.status);
    return result.mnemonic;
  }, [applyStatus]);

  const restore = useCallback(async (mnemonic, pin) => {
    const result = await walletApi.restore(mnemonic, pin);
    await applyStatus(result.status);
    return result.status;
  }, [applyStatus]);

  const confirmBackup = useCallback(async () => {
    const next = await walletApi.confirmBackup();
    await applyStatus(next, { reload: false });
    return next;
  }, [applyStatus]);

  const lock = useCallback(async () => {
    const next = await walletApi.lock();
    await applyStatus(next);
  }, [applyStatus]);

  const addAccount = useCallback(async (ticker, name) => {
    const account = await walletApi.addAccount(ticker, name);
    await loadAccounts();
    refresh(account.id);
    return account;
  }, [loadAccounts, refresh]);

  const removeAccount = useCallback(async (id) => {
    await walletApi.removeAccount(id);
    await loadAccounts();
  }, [loadAccounts]);

  const renameAccount = useCallback(async (id, name) => {
    await walletApi.renameAccount(id, name);
    await loadAccounts();
  }, [loadAccounts]);

  const openSheet = useCallback((type, props = {}) => setSheet({ type, ...props }), []);
  const closeSheet = useCallback(() => setSheet(null), []);

  const value = useMemo(() => ({
    status,
    ready: status !== null,
    unlocked: Boolean(status?.unlocked),
    hasWallet: Boolean(status?.exists),
    accounts,
    supported,
    loading,
    syncing,
    error,
    setError,
    sheet,
    openSheet,
    closeSheet,
    unlock,
    create,
    restore,
    confirmBackup,
    lock,
    refresh,
    loadAccounts,
    addAccount,
    removeAccount,
    renameAccount,
    reload: boot,
  }), [
    status, accounts, supported, loading, syncing, error, sheet,
    openSheet, closeSheet, unlock, create, restore, confirmBackup, lock,
    refresh, loadAccounts, addAccount, removeAccount, renameAccount, boot,
  ]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  return useContext(WalletContext);
}
