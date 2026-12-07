import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSettings } from '../settings/context';
import { formatFiat } from '../lib/format';
import { Sheet } from '../wallet/ui';
import {
  SWAP_ASSETS,
  clearSwapHistory,
  decimalText,
  quoteProviders,
  readSwapHistory,
  recordSwapHandoff,
  swapAsset,
  swapHistoryDate,
} from './model';

export function AssetMark({ asset, size = 32 }) {
  const [source, setSource] = useState(asset?.icon || '');
  const [failed, setFailed] = useState(false);
  if (!asset) return null;
  if (failed) {
    return (
      <span className="swapx-mark swapx-mark-letter" style={{ width: size, height: size }}>
        {asset.ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      className="swapx-mark"
      style={{ width: size, height: size }}
      src={source}
      alt=""
      draggable="false"
      onError={() => {
        if (asset.localIcon && source !== asset.localIcon) setSource(asset.localIcon);
        else setFailed(true);
      }}
    />
  );
}

function PickerBody({ selected, exclude, onSelect }) {
  useSettings();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return SWAP_ASSETS.filter((asset) => {
      if (exclude && asset.ticker === exclude) return false;
      if (!needle) return true;
      return `${asset.name} ${asset.ticker}`.toLowerCase().includes(needle);
    }).slice(0, 120);
  }, [query, exclude]);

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
          placeholder="Search assets"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            if (rows.length === 1) onSelect(rows[0]);
          }}
        />
      </label>
      <div className="swapx-asset-list" role="listbox" aria-label="Assets">
        {rows.length === 0 ? <div className="swapx-empty">No asset matches “{query}”.</div> : null}
        {rows.map((asset) => (
          <button
            key={asset.ticker}
            type="button"
            className="swapx-asset-row"
            data-selected={selected === asset.ticker || undefined}
            onClick={() => onSelect(asset)}
          >
            <AssetMark asset={asset} size={32} />
            <span className="swapx-asset-text">
              <span className="swapx-asset-name">{asset.name}</span>
              <span className="swapx-asset-ticker">{asset.ticker}</span>
            </span>
            <span className="swapx-asset-price">{formatFiat(asset.price)}</span>
            {selected === asset.ticker ? (
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
                <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="m3.5 8.5 3 3 6-7" />
              </svg>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AssetPickerSheet({ title = 'Choose asset', selected, exclude, onSelect, onClose }) {
  return createPortal(
    <Sheet title={title} subtitle="Pick the asset on this side of the swap." onClose={onClose} width={440}>
      <PickerBody selected={selected} exclude={exclude} onSelect={onSelect} />
    </Sheet>,
    document.body,
  );
}

export function QuoteSheet({ quote, onClose }) {
  const { settings } = useSettings();
  const providers = useMemo(() => quoteProviders(quote), [quote]);
  if (!quote) return null;
  return createPortal(
    <Sheet
      title="Swap quotes"
      subtitle={`${quote.from.ticker} → ${quote.to.ticker}`}
      onClose={onClose}
      width={480}
    >
      <div className="swapx-quote-head">
        <div>
          <div className="swapx-quote-label">You send</div>
          <div className="swapx-quote-amount">
            {quote.amountText} {quote.from.ticker}
          </div>
          <div className="swapx-quote-fiat">{formatFiat(quote.usd)}</div>
        </div>
        <span className="swapx-quote-arrow" aria-hidden="true">
          →
        </span>
        <div className="swapx-quote-right">
          <div className="swapx-quote-label">You receive (reference)</div>
          <div className="swapx-quote-amount">
            {quote.receiveText} {quote.to.ticker}
          </div>
          <div className="swapx-quote-fiat">after provider spread</div>
        </div>
      </div>

      <div className="swapx-kv">
        <span>Reference rate</span>
        <span>
          1 {quote.from.ticker} = {decimalText(quote.referenceRate, 8)} {quote.to.ticker}
        </span>
      </div>
      <div className="swapx-kv">
        <span>Reference spread</span>
        <span>
          {(quote.feeRate * 100).toFixed(2)}% · {formatFiat(quote.feeUsd)}
        </span>
      </div>

      <div className="w-section-title">Choose a provider</div>
      <div className="swapx-providers">
        {providers.map((provider) => (
          <a
            key={provider.id}
            className="swapx-provider"
            href={provider.url}
            target="_blank"
            rel="noreferrer"
            onClick={() => recordSwapHandoff(quote, provider)}
          >
            <span className="swapx-provider-main">
              <span className="swapx-provider-name">{provider.name}</span>
              <span className="swapx-provider-note">{provider.note}</span>
            </span>
            <span className="swapx-provider-open" aria-hidden="true">
              ↗
            </span>
          </a>
        ))}
      </div>
      <p className="swapx-fineprint">
        Ledger Wallet builds this reference quote from the market feed. The provider sets the final rate and handles
        settlement for {settings.currency}. Nothing is signed until you approve it in the provider flow.
      </p>
    </Sheet>,
    document.body,
  );
}

export function SwapHistory({ onRepeat }) {
  const [rows, setRows] = useState(() => readSwapHistory());
  const [confirming, setConfirming] = useState(false);

  const refresh = () => setRows(readSwapHistory());

  if (rows.length === 0) {
    return (
      <div className="swapx-history">
        <div className="swapx-history-empty">
          <span className="swapx-history-empty-title">No swaps yet</span>
          <span className="swapx-history-empty-copy">
            Quotes you open with a provider are listed here with the pair and amount, so you can pick the flow back up.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="swapx-history">
      <div className="swapx-history-head">
        <span>{rows.length} recent swap{rows.length === 1 ? '' : 's'}</span>
        {confirming ? (
          <span className="swapx-history-confirm">
            Clear all?
            <button
              type="button"
              onClick={() => {
                clearSwapHistory();
                setConfirming(false);
                refresh();
              }}
            >
              Yes
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              No
            </button>
          </span>
        ) : (
          <button type="button" className="swapx-history-clear" onClick={() => setConfirming(true)}>
            Clear
          </button>
        )}
      </div>
      {rows.map((row) => (
        <div className="swapx-history-row" key={row.id}>
          <div className="swapx-history-pair">
            <span className="swapx-history-tickers">
              {row.from} → {row.to}
            </span>
            <span className="swapx-history-amount">
              {row.amountText} {row.from}
            </span>
          </div>
          <div className="swapx-history-mid">
            <span>{row.provider?.name || 'Provider'}</span>
            <span>{swapHistoryDate(row.at)}</span>
          </div>
          <div className="swapx-history-end">
            <span className="swapx-history-receive">
              {row.receiveText} {row.to}
            </span>
            <button
              type="button"
              className="swapx-history-repeat"
              onClick={() =>
                onRepeat?.({
                  from: row.from,
                  to: row.to,
                  amount: row.amountText,
                })
              }
            >
              Repeat
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export { swapAsset };
