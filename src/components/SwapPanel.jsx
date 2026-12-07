import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatFiat } from '../lib/format';
import { useSettings } from '../settings/context';
import { AssetMark, AssetPickerSheet, QuoteSheet } from '../swap/sheets';
import { normaliseSwapAmount, quoteSwap, swapAsset } from '../swap/model';

// The right-hand Swap surface is served by the app's own remote webview. Every
// offset below was read off that renderer at 373x603 and mapped 1:1 into the
// card, so the numbers are measured rather than eyeballed.

const SwapArrowsIcon = (p) => (
  <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" {...p}>
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m2.667 5.333 2-2 2 2m-2-2v9.334m8.667-2-2 2-2-2m2 2V3.333"
    />
  </svg>
);

const ChevronDown = (p) => (
  <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" {...p}>
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M5.333 6.667 8 9.333l2.667-2.666"
    />
  </svg>
);

function AmountInput({ value, onChange }) {
  const spanRef = useRef(null);
  const [width, setWidth] = useState(43);

  useLayoutEffect(() => {
    const span = spanRef.current;
    if (!span) return;
    // 43px is the floor the shipped field holds for an empty amount.
    setWidth(Math.max(43, Math.ceil(span.getBoundingClientRect().width) + 2));
  }, [value]);

  return (
    <div className="swap-amount-wrap">
      <span className="swap-amount-ghost" ref={spanRef} aria-hidden="true">
        {value || '0'}
      </span>
      <input
        className="swap-amount-input"
        style={{ width }}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder="0"
        onChange={(event) => onChange(normaliseSwapAmount(event.target.value))}
        aria-label="Amount"
      />
    </div>
  );
}

function AssetButton({ ticker, onClick, label = 'Choose asset' }) {
  const asset = ticker ? swapAsset(ticker) : null;
  return (
    <button type="button" className="swap-asset-button" onClick={onClick}>
      {asset ? <AssetMark asset={asset} size={20} /> : null}
      <span>{asset ? asset.ticker : label}</span>
      <ChevronDown />
    </button>
  );
}

export default function SwapPanel() {
  useSettings();
  const [send, setSend] = useState('');
  const [fromTicker, setFromTicker] = useState('');
  const [toTicker, setToTicker] = useState('');
  const [picker, setPicker] = useState(null);
  const [quoteOpen, setQuoteOpen] = useState(false);

  const quote = useMemo(
    () => quoteSwap({ from: fromTicker, to: toTicker, amount: send }),
    [fromTicker, toTicker, send],
  );
  const receive = quote?.receiveText || '';
  const fiat = quote ? formatFiat(quote.usd) : formatFiat(0);

  const flip = () => {
    if (!fromTicker && !toTicker) return;
    setFromTicker(toTicker);
    setToTicker(fromTicker);
    setSend(quote ? quote.receiveText : '');
  };

  const choose = (asset) => {
    if (picker === 'from') setFromTicker(asset.ticker);
    else if (picker === 'to') setToTicker(asset.ticker);
    setPicker(null);
  };

  return (
    <div className="swap-column">
      <div className="swap-card">
        <div className="swap-head">
          <h1 className="swap-heading">Swap</h1>
        </div>

        <div className="swap-body">
          <div className="swap-fields">
            <div className="swap-field swap-field-send">
              <div className="swap-row swap-row-label">
                <span className="swap-label">Send</span>
              </div>
              <div className="swap-row swap-row-amount">
                <div className="swap-amount-slot">
                  <AmountInput value={send} onChange={setSend} />
                </div>
                <div className="swap-asset-slot">
                  <AssetButton ticker={fromTicker} onClick={() => setPicker('from')} />
                </div>
              </div>
              <div className="swap-row swap-row-fiat">
                <div className="swap-fiat">
                  <span className="swap-fiat-icon">
                    <SwapArrowsIcon />
                  </span>
                  <span className="swap-fiat-value">{fiat}</span>
                </div>
              </div>
              <button type="button" className="swap-flip" aria-label="Swap direction" onClick={flip}>
                <SwapArrowsIcon />
              </button>
            </div>

            <div className="swap-field swap-field-receive">
              <div className="swap-row swap-row-label">
                <span className="swap-label">Receive</span>
              </div>
              <div className="swap-row swap-row-amount">
                <div className="swap-amount-slot">
                  <span className="swap-amount-static">{receive || '0'}</span>
                </div>
                <div className="swap-asset-slot">
                  <AssetButton ticker={toTicker} onClick={() => setPicker('to')} />
                </div>
              </div>
              <div className="swap-row swap-row-fiat" />
            </div>
          </div>

          <div className="swap-submit-wrap">
            <button
              type="button"
              className="swap-submit"
              data-ready={quote ? 'true' : 'false'}
              disabled={!quote}
              onClick={() => setQuoteOpen(true)}
            >
              <span>View quotes</span>
            </button>
          </div>
        </div>
      </div>

      {picker ? (
        <AssetPickerSheet
          title={picker === 'from' ? 'You send' : 'You receive'}
          selected={picker === 'from' ? fromTicker : toTicker}
          exclude={picker === 'from' ? toTicker : fromTicker}
          onSelect={choose}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {quoteOpen && quote ? <QuoteSheet quote={quote} onClose={() => setQuoteOpen(false)} /> : null}
    </div>
  );
}
