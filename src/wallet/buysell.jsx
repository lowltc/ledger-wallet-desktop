import React, { useMemo, useState } from 'react';
import { useWallet } from './context';
import { Button, CoinIcon, Sheet } from './ui';
import { formatAmount, shortAddress } from './format';
import { useSettings } from '../settings/context';

// On-ramp and off-ramp hand off to the same class of hosted provider the shipped
// app embeds. The wallet supplies the receive address; the provider performs
// KYC and settlement. Nothing is simulated locally.

const PROVIDERS = [
  {
    id: 'moonpay',
    name: 'MoonPay',
    note: 'Card and bank transfer · KYC required',
    url: (mode, ticker, address, fiat) => {
      const params = new URLSearchParams({ currencyCode: ticker.toLowerCase(), walletAddress: address });
      if (fiat.amount) {
        params.set('baseCurrencyAmount', fiat.amount);
        params.set('baseCurrencyCode', fiat.currency.toLowerCase());
      }
      return mode === 'buy'
        ? `https://buy.moonpay.com?${params.toString()}`
        : `https://sell.moonpay.com?baseCurrencyCode=${ticker.toLowerCase()}`;
    },
  },
  {
    id: 'ramp',
    name: 'Ramp',
    note: 'Card and bank transfer · KYC required',
    url: (mode, ticker, address, fiat) => {
      const params = new URLSearchParams({ asset: ticker, userAddress: address });
      if (fiat.amount) {
        params.set('fiatValue', fiat.amount);
        params.set('fiatCurrency', fiat.currency.toUpperCase());
      }
      return mode === 'buy'
        ? `https://ramp.network/buy?${params.toString()}`
        : `https://ramp.network/sell?asset=${ticker}`;
    },
  },
];

export default function BuySellSheet({ mode = 'buy', ticker, accountId }) {
  const { accounts, closeSheet, openSheet } = useWallet();
  const { settings } = useSettings();
  const [selected, setSelected] = useState(
    accountId || accounts.find((account) => account.ticker === ticker)?.id || accounts[0]?.id || '',
  );
  const account = useMemo(
    () => accounts.find((entry) => entry.id === selected) || accounts[0] || null,
    [accounts, selected],
  );
  const [amount, setAmount] = useState('');

  if (!account) {
    return (
      <Sheet title={mode === 'buy' ? 'Buy crypto' : 'Sell crypto'} onClose={closeSheet}>
        <p className="w-copy">Add an account first so a provider has somewhere to deliver the funds.</p>
        <Button onClick={() => { closeSheet(); openSheet('add'); }}>Add account</Button>
      </Sheet>
    );
  }

  return (
    <Sheet
      title={mode === 'buy' ? 'Buy crypto' : 'Sell crypto'}
      subtitle="Provided by a third party. The wallet only supplies the address."
      onClose={closeSheet}
      width={480}
    >
      <label className="w-field">
        <span className="w-field-label">Deliver to</span>
        <select className="w-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
          {accounts.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name} — {formatAmount(entry.balance, 8)} {entry.ticker}
            </option>
          ))}
        </select>
      </label>

      <div className="w-review-account">
        <CoinIcon ticker={account.ticker} size={40} />
        <div>
          <div className="w-review-name">{account.ticker}</div>
          <div className="w-review-balance w-mono">{shortAddress(account.address, 10, 10)}</div>
        </div>
      </div>

      <label className="w-field">
        <span className="w-field-label">Amount in {settings.currency} (optional)</span>
        <input
          className="w-input"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
          placeholder="100"
        />
      </label>

      <div className="w-section-title">Providers</div>
      <div className="w-manage-list">
        {PROVIDERS.map((provider) => (
          <a
            key={provider.id}
            className="w-manage-row w-provider-row"
            href={provider.url(mode, account.ticker, account.address, { amount, currency: settings.currency })}
            target="_blank"
            rel="noreferrer"
          >
            <span>
              <span className="w-manage-name">{provider.name}</span>
              <span className="w-manage-sub">{provider.note}</span>
            </span>
            <span className="w-manage-chevron">›</span>
          </a>
        ))}
      </div>

      <p className="w-fineprint">
        The provider delivers {account.ticker} to the address above. First transfers should be verified with a small
        amount. The app never sees card details or identity documents.
      </p>
    </Sheet>
  );
}
