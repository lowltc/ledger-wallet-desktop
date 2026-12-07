import React, { useEffect, useRef, useState } from 'react';
import { EyeIcon, SearchIcon, SyncIcon, TransactionsIcon } from './Icons';
import { usePortfolio } from '../hidden/bridge';
import { markets, displayNameFor, unitCodeFor } from '../data/market';
import { useMarketTick } from '../data/useMarket';
import { useWallet } from '../wallet/context';
import { formatAmount } from '../wallet/format';
import { hiddenTokenSet } from '../settings/store';

// The shipped bar rotates the prompt every 7s while the search overlay is shut.
export const SEARCH_PLACEHOLDER_MS = 7000;

const PLACEHOLDERS = ['Search crypto', 'Search stablecoins', 'Search stocks', 'Search addresses'];

const AVATAR = '../static/assets/user-avatar.png';

function useReducedMotion() {
  const query = useRef(null);
  if (query.current === null) {
    query.current = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  }
  const [reduced, setReduced] = useState(() => query.current?.matches ?? false);
  useEffect(() => {
    const list = query.current;
    if (!list) return undefined;
    const onChange = (event) => setReduced(event.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

// Two labels overlap for the 400ms hand-off: the outgoing one slides up and out,
// the incoming one rises from below. The outgoing node is dropped on animationend.
function SearchPlaceholder({ visible, cycling }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const animate = !reduced && PLACEHOLDERS.length > 1;

  useEffect(() => {
    if (!animate || !cycling) return undefined;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % PLACEHOLDERS.length);
    }, SEARCH_PLACEHOLDER_MS);
    return () => clearInterval(timer);
  }, [animate, cycling]);

  const shown = useRef(index);
  const [outgoing, setOutgoing] = useState(null);
  if (shown.current !== index) {
    setOutgoing(shown.current);
    shown.current = index;
  }
  if (!animate && outgoing !== null) setOutgoing(null);

  const handoff = animate && outgoing !== null;

  return (
    <div
      aria-hidden="true"
      className={`search-placeholder${visible ? ' is-visible' : ''}`}
    >
      <span className={`search-placeholder-label${handoff ? ' is-entering' : ''}`} key={index}>
        <span className="search-placeholder-text">{PLACEHOLDERS[index]}</span>
      </span>
      {handoff ? (
        <span
          className="search-placeholder-label is-leaving"
          key={outgoing}
          onAnimationEnd={() => setOutgoing(null)}
        >
          <span className="search-placeholder-text">{PLACEHOLDERS[outgoing]}</span>
        </span>
      ) : null}
    </div>
  );
}

export default function TopBar() {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [discreet, setDiscreet] = useState(() => {
    try {
      return window.localStorage.getItem('discreet-mode') === '1';
    } catch {
      return false;
    }
  });
  const inputRef = useRef(null);
  const portfolio = usePortfolio();
  const wallet = useWallet();
  useMarketTick();
  const synced = Boolean(portfolio?.active) || Boolean(wallet.hasWallet);

  useEffect(() => {
    if (discreet) document.documentElement.dataset.discreet = 'on';
    else delete document.documentElement.dataset.discreet;
    try {
      window.localStorage.setItem('discreet-mode', discreet ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, [discreet]);

  const query = value.trim().toLowerCase();
  const hidden = hiddenTokenSet();
  const accountHits = query
    ? wallet.accounts.filter((account) => (
      !hidden.has(String(account.ticker).toUpperCase())
      && (
        account.name.toLowerCase().includes(query)
        || account.ticker.toLowerCase().includes(query)
        || account.address.toLowerCase().includes(query)
      )
    )).slice(0, 4)
    : [];
  const marketHits = query
    ? markets.filter((market) => (
      String(market.name).toLowerCase().includes(query)
      || String(market.ticker).toLowerCase().includes(query)
    )).slice(0, 6)
    : [];
  const showResults = open && query.length > 0;

  const pickAccount = (account) => {
    wallet.openSheet('detail', { accountId: account.id });
    setValue('');
    setOpen(false);
  };

  const pickMarket = (market) => {
    wallet.openSheet('buysell', { mode: 'buy', ticker: String(market.ticker).toUpperCase() });
    setValue('');
    setOpen(false);
  };

  const synchronise = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      if (!wallet.hasWallet) wallet.openSheet('setup');
      else if (!wallet.unlocked) wallet.openSheet('unlock');
      else await wallet.refresh();
    } finally {
      window.setTimeout(() => setSyncing(false), 700);
    }
  };

  return (
    <nav className="topbar">
      <div className="search-slot">
        <div className="search" onClick={() => inputRef.current?.focus()}>
          <SearchIcon />
          <input
            ref={inputRef}
            type="text"
            placeholder=""
            spellCheck={false}
            autoComplete="off"
            value={value}
            aria-label="Search assets"
            data-testid="topbar-search-input"
            onChange={(event) => setValue(event.target.value)}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 130)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setValue('');
                setOpen(false);
                inputRef.current?.blur();
              }
            }}
          />
        </div>
        <SearchPlaceholder visible={value.length === 0} cycling={!open} />

        {showResults ? (
          <div className="topbar-search-pop" role="listbox" aria-label="Search results">
            {accountHits.map((account) => (
              <button
                type="button"
                role="option"
                aria-selected="false"
                className="topbar-search-row"
                key={account.id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickAccount(account)}
              >
                <img src={`../static/coins/${account.ticker}.png`} alt="" draggable="false" />
                <span className="topbar-search-meta">
                  <span className="topbar-search-name">{account.name}</span>
                  <span className="topbar-search-sub">
                    {formatAmount(account.balance, 8)} {account.ticker}
                  </span>
                </span>
                <span className="topbar-search-tag">Account</span>
              </button>
            ))}
            {marketHits.map((market) => (
              <button
                type="button"
                role="option"
                aria-selected="false"
                className="topbar-search-row"
                key={market.id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickMarket(market)}
              >
                <span className="topbar-search-meta">
                  <span className="topbar-search-name">{displayNameFor(market)}</span>
                  <span className="topbar-search-sub">{unitCodeFor(market)}</span>
                </span>
                <span className="topbar-search-tag">Buy</span>
              </button>
            ))}
            {accountHits.length === 0 && marketHits.length === 0 ? (
              <div className="topbar-search-empty">No asset matches “{value.trim()}”</div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="topbar-right">
        {synced ? (
          <button
            type="button"
            className={`icon-button${syncing ? ' is-spinning' : ''}`}
            aria-label="Synchronize"
            onClick={synchronise}
            disabled={syncing}
          >
            <SyncIcon />
          </button>
        ) : null}
        <button
          type="button"
          className="icon-button"
          aria-label="Discreet mode"
          aria-pressed={discreet}
          data-on={discreet || undefined}
          onClick={() => setDiscreet((current) => !current)}
        >
          <EyeIcon />
        </button>
        <button
          type="button"
          className="pill-button"
          onClick={() => wallet.openSheet(wallet.hasWallet ? 'activity' : 'setup')}
        >
          <TransactionsIcon />
          <span>Transactions</span>
        </button>
        <button
          type="button"
          className="avatar-button"
          aria-label="Account"
          onClick={() => wallet.openSheet(wallet.hasWallet ? 'manage' : 'setup')}
        >
          <img src={AVATAR} alt="" />
        </button>
      </div>
    </nav>
  );
}
