import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatFiat } from '../lib/format';
import { swapAsset } from '../swap/model';
import { useSettings } from '../settings/context';
import { useWallet } from '../wallet/context';
import { Button, Field, Sheet } from '../wallet/ui';
import { formatAmount } from '../wallet/format';

export function earnRate(item) {
  const match = String(item?.rate || '').match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
  return match ? Number(match[1]) / 100 : 0;
}

function EarnIcon({ item, size = 32 }) {
  const [failed, setFailed] = useState(false);
  const ticker = String(item?.ticker || '?').toUpperCase();
  if (failed) {
    return (
      <span className="earnx-icon earnx-icon-letter" style={{ width: size, height: size }}>
        {ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      className="earnx-icon"
      style={{ width: size, height: size }}
      src={`../static/coins/earn/${item.ticker}.png`}
      alt=""
      draggable="false"
      onError={() => setFailed(true)}
    />
  );
}

function CatalogueBody({ items, onSelect }) {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => `${item.name} ${item.ticker}`.toLowerCase().includes(needle));
  }, [items, query]);

  return (
    <div>
      <label className="swapx-search">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
          <path
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.4"
            d="m11.667 11.667 2.666 2.666m-1.333-8A6.667 6.667 0 1 1 2.667 6.333a6.667 6.667 0 0 1 10.333 5.7Z"
          />
        </svg>
        <input
          type="text"
          value={query}
          autoFocus
          spellCheck={false}
          autoComplete="off"
          placeholder="Search earnable assets"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="earnx-catalogue">
        {rows.length === 0 ? <div className="swapx-empty">No earnable asset matches “{query}”.</div> : null}
        {rows.map((item) => (
          <button
            key={`${item.ticker}-${item.network || ''}-${item.name}`}
            type="button"
            className="earnx-row"
            onClick={() => onSelect(item)}
          >
            <EarnIcon item={item} size={32} />
            <span className="earnx-row-text">
              <span className="earnx-row-name">{item.name}</span>
              <span className="earnx-row-rate">
                {item.ticker}
                {item.network ? ` · ${item.network}` : ''}
              </span>
            </span>
            <span className="earnx-row-rate">{item.rate}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function EarnCatalogueSheet({ title, items, onSelect, onClose }) {
  return createPortal(
    <Sheet title={title} subtitle="Reward rates are provided by third parties and can change." onClose={onClose} width={460}>
      <CatalogueBody items={items} onSelect={onSelect} />
    </Sheet>,
    document.body,
  );
}

function requirementsFor(item) {
  const ticker = String(item.ticker || '').toUpperCase();
  if (ticker === 'ETH') return ['32 ETH for a native validator', 'Or any amount through a liquid staking provider'];
  if (ticker === 'SOL') return ['0.01 SOL minimum stake account', 'Delegation to a validator'];
  if (['USDT', 'USDC', 'DAI', 'USDS', 'USDE'].includes(ticker)) {
    return ['Stablecoin lending or reward programme', 'Provider account and KYC may be required'];
  }
  if (ticker === 'BTC') return ['Wrapped or lent Bitcoin through a provider', 'Custody terms vary by provider'];
  return ['Provider-dependent minimum', 'Network unbonding period may apply'];
}

export function EarnAssetSheet({ item, onClose, onSimulate }) {
  useSettings();
  const wallet = useWallet();
  const account = wallet.accounts.find((entry) => entry.ticker === item.ticker) || null;
  const supported = wallet.supported.some((entry) => entry.ticker === item.ticker);
  const asset = swapAsset(item.ticker);
  const balance = Number(account?.balance || 0);
  const balanceUsd = asset && Number.isFinite(balance) ? balance * asset.price : 0;
  const requirements = requirementsFor(item);

  const viewAccount = () => {
    onClose();
    wallet.openSheet('detail', { accountId: account.id });
  };
  const addAccount = () => {
    onClose();
    if (!wallet.hasWallet) wallet.openSheet('setup');
    else wallet.openSheet('add');
  };

  return createPortal(
    <Sheet title={item.name} subtitle={`${item.ticker}${item.network ? ` · ${item.network}` : ''}`} onClose={onClose} width={460}>
      <div className="earnx-hero">
        <span className="earnx-hero-rate">{item.rate}</span>
        <span className="earnx-hero-copy">
          Estimated variable reward. Rates are set by the provider, not guaranteed, and can change at any time.
        </span>
      </div>

      <div className="w-section-title">Your position</div>
      {account ? (
        <div className="earnx-balance">
          <span>
            {formatAmount(account.balance, 8)} {account.ticker}
          </span>
          <span>{formatFiat(balanceUsd)}</span>
        </div>
      ) : (
        <p className="earnx-copy">No {item.ticker} account in this wallet yet.</p>
      )}

      <div className="w-section-title">What you need</div>
      <ul className="earnx-requirements">
        {requirements.map((requirement) => (
          <li key={requirement}>{requirement}</li>
        ))}
      </ul>

      <div className="earnx-actions">
        {account ? (
          <Button onClick={viewAccount}>View {item.ticker} account</Button>
        ) : supported ? (
          <Button onClick={addAccount}>{wallet.hasWallet ? `Add ${item.ticker} account` : 'Set up your wallet'}</Button>
        ) : (
          <Button onClick={() => window.open('https://shop.ledger.com/pages/staking', '_blank')}>
            Find a {item.ticker} provider
          </Button>
        )}
        <Button variant="secondary" onClick={() => onSimulate(item)}>
          Simulate rewards
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Not now
        </Button>
      </div>

      <p className="earnx-calc-note">
        Opening a provider may require a separate account, identity checks and unbonding time. Ledger Wallet never takes
        custody of the deposited asset.
      </p>
    </Sheet>,
    document.body,
  );
}

function allEarnItems(crowd, stablecoins) {
  const rows = [];
  const seen = new Set();
  for (const item of [...crowd, ...stablecoins]) {
    const key = `${item.ticker}-${item.network || ''}-${item.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(item);
  }
  return rows;
}

export function EarnCalcSheet({ initialItem, crowd, stablecoins, onClose, onOpenAsset }) {
  useSettings();
  const items = useMemo(() => allEarnItems(crowd, stablecoins), [crowd, stablecoins]);
  const [tickerKey, setTickerKey] = useState(() => {
    const source = initialItem || items[0];
    return source ? `${source.ticker}-${source.network || ''}-${source.name}` : '';
  });
  const item = items.find((entry) => `${entry.ticker}-${entry.network || ''}-${entry.name}` === tickerKey) || items[0];
  const [amount, setAmount] = useState('');
  const [months, setMonths] = useState(12);

  const rate = earnRate(item);
  const value = Math.max(0, Number(String(amount).replace(',', '.')) || 0);
  const reward = value * rate * (months / 12);
  const asset = swapAsset(item?.ticker);
  const fiatPrice = asset?.price || 0;

  return createPortal(
    <Sheet title="Simulate rewards" subtitle="Estimate only. Rewards are simple, not compounded." onClose={onClose} width={460}>
      <div className="earnx-calc">
        <Field label="Asset">
          <select className="w-select" value={tickerKey} onChange={(event) => setTickerKey(event.target.value)}>
            {items.map((entry) => (
              <option key={`${entry.ticker}-${entry.network || ''}-${entry.name}`} value={`${entry.ticker}-${entry.network || ''}-${entry.name}`}>
                {entry.name} · {entry.rate}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Amount in ${item?.ticker || 'asset'}`}>
          <input
            className="w-input"
            type="text"
            inputMode="decimal"
            value={amount}
            placeholder="0"
            onChange={(event) => setAmount(event.target.value.replace(/[^0-9.,]/g, ''))}
          />
        </Field>
        <Field label="Holding period">
          <select className="w-select" value={months} onChange={(event) => setMonths(Number(event.target.value))}>
            <option value={1}>1 month</option>
            <option value={3}>3 months</option>
            <option value={6}>6 months</option>
            <option value={12}>1 year</option>
            <option value={24}>2 years</option>
          </select>
        </Field>

        <div className="earnx-calc-result">
          <span className="earnx-calc-value">
            {formatAmount(reward, 8)} {item?.ticker || ''}
          </span>
          <span className="earnx-calc-note">
            {formatFiat(reward * fiatPrice)} at today&apos;s price · {(rate * 100).toFixed(2)}% annual rate
          </span>
        </div>

        <div className="earnx-actions">
          <Button onClick={() => onOpenAsset(item)}>See how to earn {item?.ticker}</Button>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <p className="earnx-calc-note">
          The estimate ignores fees, slashing, lock-ups and rate changes. It is not a promise of return.
        </p>
      </div>
    </Sheet>,
    document.body,
  );
}

const INFO = {
  Rewards: {
    title: 'Rewards',
    body: 'Rewards come from the network or a third-party provider. Rates are variable, paid on the provider schedule, and can go down. Some products pay in the same asset; lending products may pay in a stablecoin.',
  },
  'Time Commitment': {
    title: 'Time Commitment',
    body: 'Native staking usually has an unbonding period. Liquid staking gives a transferable receipt token instead, but that token can trade below the underlying asset. Check the provider terms before depositing.',
  },
  Security: {
    title: 'Security',
    body: 'Your keys stay in this wallet. A staking or lending provider receives only the assets you deposit and the public address involved. Review the provider contract, audits and withdrawal rules before signing anything.',
  },
};

export function EarnInfoSheet({ label, onClose }) {
  const info = INFO[label] || INFO.Rewards;
  return createPortal(
    <Sheet title={info.title} onClose={onClose} width={440}>
      <p className="w-copy">{info.body}</p>
      <p className="earnx-calc-note">
        Ledger provides no financial advice or recommendation. Reward rates are supplied by third parties.
      </p>
    </Sheet>,
    document.body,
  );
}
