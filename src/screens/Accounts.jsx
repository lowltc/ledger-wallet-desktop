import React, { useMemo, useState } from 'react';
import { AccountsIcon, PlusIcon, SearchIcon } from '../components/Icons';
import { formatFiat } from '../lib/format';
import { usePortfolio } from '../hidden/bridge';
import { accountValue, displayBalance, shortAddress as demoShortAddress } from '../hidden/model';
import { useWallet } from '../wallet/context';
import { formatAmount, fiatValue, shortAddress } from '../wallet/format';
import { useSettings } from '../settings/context';
import { hiddenTokenSet } from '../settings/store';

// The shipped Accounts route in a profile with no accounts: a toolbar over a
// centred empty state. Every value here is read from the live DOM. With a local
// wallet the same toolbar sits over the seed-derived accounts; without one the
// local portfolio keeps the route populated and Add account opens wallet setup.
export default function Accounts() {
  const portfolio = usePortfolio();
  const wallet = useWallet();
  const { settings } = useSettings();
  const [query, setQuery] = useState('');

  const walletMode = Boolean(wallet.hasWallet);
  const hidden = hiddenTokenSet();
  const visibleAccounts = wallet.accounts.filter((account) => {
    if (hidden.has(String(account.ticker).toUpperCase())) return false;
    if (settings.toggles.hideEmpty && ['USDT', 'USDC'].includes(String(account.ticker).toUpperCase()) && Number(account.balance) === 0) return false;
    return true;
  });
  const source = walletMode
    ? visibleAccounts.map((account) => ({
      id: account.id,
      name: account.name,
      ticker: account.ticker,
      address: account.address,
      balance: account.balance,
      fiat: fiatValue(account),
      live: true,
    }))
    : (portfolio?.active ? portfolio.accounts : []).map((account) => ({
      id: account.id,
      name: account.name,
      ticker: account.ticker,
      address: account.address,
      balance: Number(account.balance) > 0 ? displayBalance(account) : account.balance,
      fiat: accountValue(account).toNumber(),
      live: false,
    }));

  const needle = query.trim().toLowerCase();
  const rows = useMemo(() => source.filter((account) => {
    if (!needle) return true;
    return (
      account.name.toLowerCase().includes(needle)
      || String(account.ticker).toLowerCase().includes(needle)
      || String(account.address).toLowerCase().includes(needle)
    );
  }), [source, needle]);

  const openAdd = () => wallet.openSheet('add');

  return (
    <div className="page accounts-page">
      <div className="route-head">
        <h1 className="page-title">Accounts</h1>
      </div>

      <div className="accounts-body">
        <div className="accounts-toolbar">
          <div className="accounts-toolbar-left">
            <div className="accounts-search-slot">
              <div className="accounts-search">
                <SearchIcon />
                <input
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="Search by name, address"
                  aria-label="Search by name, address"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            </div>
          </div>
          <button type="button" className="accounts-add" onClick={openAdd}>
            <PlusIcon />
            <span>Add account</span>
          </button>
        </div>

        {rows.length > 0 ? (
          <div className="accounts-list">
            {rows.map((account) => (
              <button
                type="button"
                className="accounts-list-row accounts-list-button"
                key={account.id}
                onClick={() => {
                  if (walletMode) wallet.openSheet('detail', { accountId: account.id });
                }}
              >
                <span className="accounts-list-avatar">
                  <img src={`../static/coins/${account.ticker}.png`} alt="" draggable="false" />
                </span>
                <span className="accounts-list-meta">
                  <span className="accounts-list-name">{account.name}</span>
                  <span className="accounts-list-address">
                    {walletMode ? shortAddress(account.address) : demoShortAddress(account.address)}
                  </span>
                </span>
                <span className="accounts-list-amounts">
                  <span className="accounts-list-balance">
                    {walletMode ? formatAmount(account.balance, 8) : account.balance} {account.ticker}
                  </span>
                  <span className="accounts-list-fiat">
                    {formatFiat(account.fiat)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : walletMode && needle ? (
          <div className="accounts-empty">
            <div className="accounts-empty-icon">
              <SearchIcon />
            </div>
            <p className="accounts-empty-title">No accounts match “{query.trim()}”</p>
          </div>
        ) : walletMode ? (
          <div className="accounts-empty">
            <div className="accounts-empty-icon">
              <AccountsIcon />
            </div>
            <p className="accounts-empty-title">No crypto address yet</p>
            <button type="button" className="accounts-empty-cta" onClick={openAdd}>
              Add your first account
            </button>
          </div>
        ) : (
          <div className="accounts-empty">
            <div className="accounts-empty-icon">
              <AccountsIcon />
            </div>
            <p className="accounts-empty-title">No crypto address yet</p>
            <button type="button" className="accounts-empty-cta" onClick={() => wallet.openSheet('setup')}>
              Set up a wallet
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
