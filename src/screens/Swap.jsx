import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSwapRail } from '../data/useSwapRail';
import swap from '../data/swap.json';
import { formatFiat } from '../lib/format';
import { useSettings } from '../settings/context';
import { AssetMark, AssetPickerSheet, QuoteSheet, SwapHistory } from '../swap/sheets';
import { normaliseSwapAmount, quoteSwap, swapAsset } from '../swap/model';
import { takeSwapIntent } from '../swap/intent';
import { Sheet } from '../wallet/ui';

// The Swap route hosts the same remote view as the Home column, but here it is
// laid out at its native 836x517 with the market rail beside the two cards.
// Every offset below was read off that renderer.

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

const InfoIcon = (p) => (
  <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" {...p}>
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M7.993 5.333a.165.165 0 0 0-.166.167.17.17 0 0 0 .166.167c.087 0 .167-.08.167-.167a.17.17 0 0 0-.173-.167M8 8v3.333M8 14c-3.32 0-6-2.686-6-6 0-3.32 2.686-6 6-6a6 6 0 1 1 0 12"
    />
  </svg>
);

const ExternalIcon = (p) => (
  <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" {...p}>
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m8 8 5-5M9.333 3H13v3.667M6 3H4.333C3.597 3 3 3.597 3 4.333v7.334C3 12.4 3.597 13 4.333 13h7.334C12.4 13 13 12.4 13 11.667V10"
    />
  </svg>
);

function AmountInput({ value, onChange }) {
  const ghostRef = useRef(null);
  const [width, setWidth] = useState(43);

  useLayoutEffect(() => {
    const ghost = ghostRef.current;
    if (!ghost) return;
    setWidth(Math.max(43, Math.ceil(ghost.getBoundingClientRect().width) + 2));
  }, [value]);

  return (
    <div className="swap-amount-wrap">
      <span className="swap-amount-ghost" ref={ghostRef} aria-hidden="true">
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

function AssetButton({ ticker, onClick }) {
  const asset = ticker ? swapAsset(ticker) : null;
  return (
    <button type="button" className="swap-asset-button" onClick={onClick}>
      {asset ? <AssetMark asset={asset} size={20} /> : null}
      <span>{asset ? asset.ticker : 'Choose asset'}</span>
      <ChevronDown />
    </button>
  );
}

function percentText(value) {
  const rounded = Math.round(value * 100) / 100;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(2)}%`;
}

function rateText(value) {
  if (!Number.isFinite(value)) return null;
  return `${(value * 100).toFixed(2)}% APY`;
}

function RowIcon({ item }) {
  const local = `../static/coins/swap/${item.ticker}.png`;
  const preferred = item.icon || local;
  const [src, setSrc] = useState(preferred);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setSrc(preferred);
    setMissing(false);
  }, [preferred]);

  // The hosted rail draws a letter avatar when an asset has no mark of its own,
  // which is the case for staked and wrapped derivatives.
  if (missing) {
    return (
      <span className="swapr-row-letter">
        {String(item.ticker || '?').slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      draggable="false"
      onError={() => {
        if (src !== local) setSrc(local);
        else setMissing(true);
      }}
    />
  );
}

function MarketRow({ item, trailing }) {
  return (
    <div className="swapr-row">
      <div className="swapr-row-main">
        <span className="swapr-row-icon">
          <RowIcon item={item} />
        </span>
        <span className="swapr-row-name">{item.name}</span>
      </div>
      <div className="swapr-row-end">{trailing}</div>
    </div>
  );
}

const RAIL_INFO = {
  stablecoins: {
    title: 'Stablecoin rewards',
    body: 'Rates come from the hosted swap app and are supplied by the reward provider. They are variable, not guaranteed, and can change without notice. A reward rate is not a recommendation to hold a stablecoin.',
  },
  trending: {
    title: 'Trending assets',
    body: 'This list is ranked by price change over the selected interval from the hosted market feed. A short-term move is not a signal or a recommendation. Prices can fall as fast as they rise.',
  },
};

function RailInfoSheet({ kind, onClose }) {
  const info = RAIL_INFO[kind] || RAIL_INFO.trending;
  return createPortal(
    <Sheet title={info.title} onClose={onClose} width={440}>
      <p className="w-copy">{info.body}</p>
      <p className="swapx-fineprint">{swap.disclaimer}</p>
    </Sheet>,
    document.body,
  );
}

export default function Swap() {
  useSettings();
  const [period, setPeriod] = useState('1D');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [railInfo, setRailInfo] = useState(null);
  const rail = useSwapRail(period);
  const [tab, setTab] = useState('Swap');
  const [send, setSend] = useState('');
  const [fromTicker, setFromTicker] = useState('');
  const [toTicker, setToTicker] = useState('');
  const [picker, setPicker] = useState(null);
  const [quoteOpen, setQuoteOpen] = useState(false);

  useEffect(() => {
    const intent = takeSwapIntent();
    if (!intent) return;
    if (intent.from) setFromTicker(String(intent.from).toUpperCase());
    if (intent.to) setToTicker(String(intent.to).toUpperCase());
    if (intent.amount) setSend(normaliseSwapAmount(intent.amount));
    if (intent.tab) setTab(intent.tab);
  }, []);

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

  const repeat = (row) => {
    setFromTicker(row.from);
    setToTicker(row.to);
    setSend(row.amount);
    setTab('Swap');
  };

  // The measured values in swap.json are the offline fallback: they are what
  // the hosted rail showed when the layout was read.
  const stablecoins = rail?.stablecoins?.length
    ? rail.stablecoins.map((coin) => ({
        ...coin,
        rate: rateText(coin.apy) ?? swap.stablecoins.find((s) => s.id === coin.id)?.rate ?? '',
      }))
    : swap.stablecoins;

  const trending = rail?.trending?.length
    ? rail.trending
    : swap.trending.map((item) => ({ ...item, change: item.fallback }));
  const awaitingPeriod = period !== '1D' && !rail;

  return (
    <div className="page swap-page">
      <div className="route-head">
        <h1 className="page-title">Swap</h1>
      </div>
      <div className="swap-canvas">
        <div className="swap-tabs-slot">
          <div className="swap-tabs">
            {swap.tabs.map((label) => (
              <button
                key={label}
                type="button"
                className="swap-tab"
                data-active={label === tab}
                onClick={() => setTab(label)}
              >
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="swapr-view">
          <div className="swapr-spacer" />
          <div className="swapr-row-cols">
            <section className="swapr-col">
              {tab === 'History' ? (
                <SwapHistory onRepeat={repeat} />
              ) : (
                <>
                  <div className="swapr-cards">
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

                  <div className="swap-submit-wrap swapr-submit">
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
                </>
              )}
            </section>

            <section className="swapr-col swapr-col-right">
              <div className="swapr-rail">
                <div className="swapr-block">
                  <div className="swapr-head">
                    <div className="swapr-head-group">
                      <h2 className="swapr-title">Stablecoins</h2>
                      <button
                        type="button"
                        className="swapr-info"
                        aria-label="About stablecoin rewards"
                        onClick={() => setRailInfo('stablecoins')}
                      >
                        <InfoIcon />
                      </button>
                    </div>
                  </div>
                  {stablecoins.map((item) => (
                    <MarketRow
                      key={item.id}
                      item={item}
                      trailing={<span className="swapr-chip">{item.rate}</span>}
                    />
                  ))}
                </div>

                <div className="swapr-block">
                  <div className="swapr-head swapr-head-trending">
                    <div className="swapr-head-group">
                      <h2 className="swapr-title">Trending Assets</h2>
                      <button
                        type="button"
                        className="swapr-info"
                        aria-label="About trending assets"
                        onClick={() => setRailInfo('trending')}
                      >
                        <InfoIcon />
                      </button>
                    </div>
                    <div className="swapr-period-wrap">
                      <button
                        type="button"
                        className="swapr-period"
                        aria-haspopup="listbox"
                        aria-expanded={periodOpen}
                        onClick={() => setPeriodOpen((open) => !open)}
                      >
                        <span>{period}</span>
                        <ChevronDown />
                      </button>
                      {periodOpen ? (
                        <>
                          <button
                            type="button"
                            className="swapr-menu-scrim"
                            aria-label="Close period menu"
                            onClick={() => setPeriodOpen(false)}
                          />
                          <div className="swapr-period-menu" role="listbox" aria-label="Trending period">
                            {['1D', '1W', '1M'].map((entry) => (
                              <button
                                key={entry}
                                type="button"
                                role="option"
                                aria-selected={entry === period}
                                data-active={entry === period || undefined}
                                onClick={() => {
                                  setPeriod(entry);
                                  setPeriodOpen(false);
                                }}
                              >
                                {entry}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {trending.map((item) => (
                    <MarketRow
                      key={item.id}
                      item={item}
                      trailing={
                        <span
                          className="swapr-change"
                          data-dir={!awaitingPeriod && item.change < 0 ? 'down' : 'up'}
                        >
                          {awaitingPeriod ? '—' : percentText(item.change)}
                        </span>
                      }
                    />
                  ))}
                  <p className="swapr-disclaimer">{swap.disclaimer}</p>
                </div>
              </div>
            </section>
          </div>

          <div className="swapr-feedback">
            <a href={swap.feedback.href} target="_blank" rel="noreferrer">
              <span>{swap.feedback.label}</span>
              <ExternalIcon />
            </a>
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
      {railInfo ? <RailInfoSheet kind={railInfo} onClose={() => setRailInfo(null)} /> : null}
    </div>
  );
}
