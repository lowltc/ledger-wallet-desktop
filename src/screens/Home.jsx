import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BracketsIcon,
  BuyIcon,
  CartIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ReceiveIcon,
  SellIcon,
  SendIcon,
  SortIcon,
} from '../components/Icons';
import {
  fearAndGreed,
  iconFor,
  isStablecoin,
  localIconFor,
  marketById,
  remoteIconFor,
  topCryptoRows,
  topStablecoinRows,
  trending,
  unitCodeFor,
  displayNameFor,
} from '../data/market';
import { formatFiat, formatPercentage } from '../lib/format';
import stocks from '../data/stocks.json';
import { usePortfolio } from '../hidden/bridge';
import { accountValue, displayBalance } from '../hidden/model';
import { useMarketTick } from '../data/useMarket';
import { useWallet } from '../wallet/context';
import { fiatValue, formatAmount, marketFor, priceFor } from '../wallet/format';
import { useSettings } from '../settings/context';
import { hiddenTokenSet } from '../settings/store';
import { navigate } from '../router';
import { queueSwapIntent } from '../swap/intent';
import { Sheet } from '../wallet/ui';

const MOOD_LEVELS = {
  fearPlus: 'Fear+',
  fear: 'Fear',
  neutral: 'Neutral',
  greed: 'Greed',
  greedPlus: 'Greed+',
};

// The gauge is the shipped artwork verbatim: same viewBox, same path, same
// gradient, same needle geometry. The needle rides the 180-degree arc, so its
// angle is 180 * (1 - value/100) measured from the right-hand end.
const MOOD_CENTRE = 21.5814;
const MOOD_RADIUS = 19.5814;

function MoodCard({ onOpen }) {
  const value = fearAndGreed?.value ?? 0;
  const level = fearAndGreed?.level ?? 'neutral';
  const dir = level === 'fear' || level === 'fearPlus' ? 'down' : level === 'neutral' ? 'flat' : 'up';

  const angle = (Math.PI * (1 - value / 100));
  const needleX = MOOD_CENTRE + MOOD_RADIUS * Math.cos(angle);
  const needleY = MOOD_CENTRE - MOOD_RADIUS * Math.sin(angle);

  return (
    <button type="button" className="market-card" onClick={onOpen} aria-label="About the Fear and Greed index">
      <div className="market-card-icon">
        <svg width="48" height="48" viewBox="-2 -2 47 35" fill="none" aria-hidden="true">
          <path
            d="M3.37572 28.8056C2.48799 26.5704 2 24.1329 2 21.5814C2 10.7669 10.7669 2 21.5814 2C32.396 2 41.1629 10.7669 41.1629 21.5814C41.1629 24.1323 40.6751 26.5693 39.7877 28.8041"
            stroke="url(#mood-arc)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx={needleX} cy={needleY} r="4" fill="white" stroke="black" strokeWidth="1" />
          <text
            x="21.5814"
            y="23.5814"
            textAnchor="middle"
            dominantBaseline="middle"
            fill="currentColor"
            fontSize="14"
            fontWeight="600"
            fontFamily="Inter"
          >
            {value}
          </text>
          <defs>
            <linearGradient
              id="mood-arc"
              x1="2"
              y1="15.4028"
              x2="41.1629"
              y2="15.4028"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#F87274" />
              <stop offset="1" stopColor="#6EC85C" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div className="market-card-label">
        <div className="market-card-name">Mood</div>
        <div className="market-card-change" data-dir={dir}>
          {MOOD_LEVELS[level]}
        </div>
      </div>
    </button>
  );
}

// Coins outside the vendored set (the trending feed rotates) fall back to the
// artwork the feed ships with each row, which is what the shipped app loads.
function CoinImage({ market }) {
  const sources = () => [iconFor(market), remoteIconFor(market), localIconFor(market)].filter(Boolean);
  const [step, setStep] = useState(0);
  const list = sources();
  useEffect(() => setStep(0), [market.ticker]);
  return (
    <img
      src={list[Math.min(step, list.length - 1)]}
      alt=""
      draggable="false"
      onError={() => setStep((current) => (current < list.length - 1 ? current + 1 : current))}
    />
  );
}

function TrendingCard({ market, onOpen }) {
  const change = market.priceChangePercentage24h;
  const dir = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  return (
    <button type="button" className="market-card" onClick={onOpen}>
      <div className="market-card-icon">
        <span className="market-card-icon-clip">
          <CoinImage market={market} />
        </span>
      </div>
      <div className="market-card-label">
        <div className="market-card-name">{String(market.ticker).toUpperCase()}</div>
        <div className="market-card-change" data-dir={dir}>
          {formatPercentage(change)}
        </div>
      </div>
    </button>
  );
}

function MoreCard({ onOpen }) {
  return (
    <button type="button" className="market-card market-card-more" onClick={onOpen}>
      <ChevronRightIcon />
      <div className="market-card-name">More</div>
    </button>
  );
}

function TableHead({ label, sortable, sortKey, sort, onSort }) {
  const right = label !== 'Name';
  const active = sort?.key === sortKey;
  const content = (
    <>
      {sortable ? (
        <span className="th-sort">
          <SortIcon />
        </span>
      ) : null}
      <span className="th-label">{label}</span>
    </>
  );

  if (!sortable) {
    return (
      <th scope="col">
        <div className={`th-inner${right ? ' th-inner-right' : ''}`}>{content}</div>
      </th>
    );
  }

  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}
    >
      <button
        type="button"
        className={`th-inner th-sortable${right ? ' th-inner-right' : ''}`}
        data-active={active || undefined}
        data-dir={active ? sort.dir : undefined}
        onClick={() => onSort(sortKey)}
      >
        {content}
      </button>
    </th>
  );
}

// A market row for every account, so a holding always has a table row even if
// the feed has not answered for it yet.
function rowsForAccounts(accounts, wantStable) {
  return accounts
    .filter((account) => isStablecoin(account.ticker) === wantStable)
    .map(
      (account) =>
        marketById(account.id) || {
          id: account.id,
          ticker: String(account.ticker).toLowerCase(),
          name: account.name,
          price: account.priceUsd,
          priceChangePercentage24h: 0,
          marketCapRank: 0,
        },
    );
}

function AssetRow({ market, holding }) {
  const unit = holding ? holding.ticker : unitCodeFor(market);
  const portfolio = usePortfolio();
  const wallet = useWallet();
  const account = holding || portfolio?.accounts?.find((entry) => entry.id === market.id) || null;
  const target = holding || account;
  const held = holding ? Number(holding.balance) > 0 : Number(account?.balance) > 0;
  // With no holding the shipped row reads 0 / $0.00 / 0.00%; a funded row
  // fills the same three cells from the account and the live rate.
  const change = held ? Number(market.priceChangePercentage24h) || 0 : 0;
  const dir = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';

  const openRow = () => {
    if (wallet.hasWallet && target?.id) wallet.openSheet('detail', { accountId: target.id });
    else wallet.openSheet('buysell', { mode: 'buy', ticker: unit });
  };

  return (
    <tr
      role="button"
      tabIndex={0}
      aria-label={`Open ${displayNameFor(market)}`}
      onClick={openRow}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openRow();
      }}
    >
      <td>
        <div className="asset-cell">
          <div className="asset-avatar">
            <CoinImage market={market} />
          </div>
          <div className="asset-meta">
            <div className="asset-name">{displayNameFor(market)}</div>
            <div className="asset-ticker">{unit}</div>
          </div>
        </div>
      </td>
      <td>
        <div className="cell-num">
          <div className="cell-num-col">
            <div className="cell-value">
              {held
                ? `${holding ? formatAmount(holding.balance, 8) : displayBalance(account)} ${unit}`
                : `0 ${unit}`}
            </div>
          </div>
        </div>
      </td>
      <td>
        <div className="cell-num">
          <div className="cell-num-col">
            <div className="cell-value">
              {held
                ? formatFiat(holding ? fiatValue(holding) : accountValue(account).toNumber())
                : '$0.00'}
            </div>
          </div>
        </div>
      </td>
      <td>
        <div className="cell-num">
          <div className="cell-num-col">
            <div className="cell-value">
              <span className="cell-trend" data-dir={dir}>
                {held ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%` : '0.00%'}
              </span>
            </div>
          </div>
        </div>
      </td>
    </tr>
  );
}

function AssetTable({ rows }) {
  const wallet = useWallet();
  const portfolio = usePortfolio();
  const [sort, setSort] = useState(null);

  const accountFor = (row) =>
    row.walletAccount
    || wallet.accounts.find((entry) => entry.id === row.id)
    || portfolio?.accounts?.find((entry) => entry.id === row.id)
    || null;

  const metric = (row, key) => {
    const account = accountFor(row);
    if (!account) return 0;
    if (key === 'balance') return Number(account.balance) || 0;
    if (key === 'value') return Number(fiatValue(account)) || 0;
    return fiatValue(account) > 0 ? Number(row.priceChangePercentage24h) || 0 : 0;
  };

  let sorted = rows;
  if (sort) {
    sorted = [...rows].sort((a, b) => {
      const delta = metric(a, sort.key) - metric(b, sort.key);
      return sort.dir === 'desc' ? -delta : delta;
    });
  }

  const onSort = (key) => {
    setSort((current) => {
      if (current?.key !== key) return { key, dir: 'desc' };
      return { key, dir: current.dir === 'desc' ? 'asc' : 'desc' };
    });
  };

  return (
    <div className="table-card">
      <table className="table">
        <colgroup>
          <col />
          <col />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr>
            <TableHead label="Name" />
            <TableHead label="Balance" sortable sortKey="balance" sort={sort} onSort={onSort} />
            <TableHead label="Value" sortable sortKey="value" sort={sort} onSort={onSort} />
            <TableHead label="1D Trend" sortable sortKey="trend" sort={sort} onSort={onSort} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((market) => (
            <AssetRow key={market.id} market={market} holding={market.walletAccount} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PromoCard({ icon, title, sub }) {
  return (
    <button type="button" className="promo-card">
      <div className="promo-inner">
        <div className="promo-icon">{icon}</div>
        <div className="promo-text">
          <div className="promo-title">{title}</div>
          <div className="promo-sub">{sub}</div>
        </div>
      </div>
    </button>
  );
}

const MARKET_FILTERS = [
  { id: 'trending', label: 'Trending' },
  { id: 'gainers', label: 'Top gainers' },
  { id: 'losers', label: 'Top losers' },
];

function HomeInfoSheet({ kind, onClose, onPickStock }) {
  if (kind === 'stocks') {
    return createPortal(
      <Sheet
        title="Tokenized stocks"
        subtitle="Swap into tokenized equities through a hosted provider."
        onClose={onClose}
        width={460}
      >
        <p className="w-copy">
          These tokens track public equities and trade on-chain. Pick one to open Swap with the receive side
          pre-filled, then choose a rate. Settlement and eligibility are set by the provider.
        </p>
        <div className="home-stock-list">
          {stocks.map((stock) => (
            <button type="button" className="home-stock-row" key={stock.label} onClick={() => onPickStock(stock.label)}>
              <img src={`../static/coins/stock-${stock.label}.png`} alt="" draggable="false" />
              <span>{stock.label}</span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
        </div>
        <p className="swapx-fineprint">
          Tokenized stocks are not bank deposits and may not be available in every region. A token can trade at a
          premium or discount to the underlying share.
        </p>
      </Sheet>,
      document.body,
    );
  }

  return createPortal(
    <Sheet title="Fear and Greed index" onClose={onClose} width={440}>
      <p className="w-copy">
        The index condenses market volatility, momentum, social activity and dominance into one number from 0 to
        100. Lower readings mean fear; higher readings mean greed.
      </p>
      <div className="home-mood-scale">
        <span>Extreme fear</span>
        <span>Neutral</span>
        <span>Extreme greed</span>
      </div>
      <p className="swapx-fineprint">
        A sentiment reading is not a forecast or a recommendation. It is shown from the market feed and can change
        without notice.
      </p>
    </Sheet>,
    document.body,
  );
}

const CHIP_ROWS = [
  stocks.slice(0, 20),
  stocks.slice(20),
];

// A wallet with a history opens on the portfolio: the total, its day move and
// the four actions, then the security card. Geometry read off the shipped
// connected Home (hero at y 156, 48px digits, 12px gap to the trend).
function PortfolioHero({ walletMode, total, change }) {
  const wallet = useWallet();
  const dir = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  const percent = `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
  const open = (type, extra) => wallet.openSheet(type, extra);

  return (
    <>
      <button
        type="button"
        className="hero-balance"
        aria-label="View portfolio analytics"
        onClick={() => open('manage')}
      >
        <span className="hero-balance-row">
          <span className="hero-balance-total">{formatFiat(total)}</span>
          <span className="hero-trend" data-dir={dir}>
            <span className="hero-trend-pct">{percent}</span>
            <span className="hero-trend-sep">·</span>
            <span className="hero-trend-today">
              Today
              <ChevronRightIcon className="hero-trend-chevron" />
            </span>
          </span>
        </span>
      </button>
      <div className="hero-actions">
        <button type="button" className="button-primary" onClick={() => open('receive')}>
          <ReceiveIcon />
          <span>Receive</span>
        </button>
        <button type="button" className="button-secondary" onClick={() => open('buysell', { mode: 'buy' })}>
          <BuyIcon />
          <span>Buy</span>
        </button>
        <button type="button" className="button-secondary" onClick={() => open('buysell', { mode: 'sell' })}>
          <SellIcon />
          <span>Sell</span>
        </button>
        <button type="button" className="button-secondary" onClick={() => open('send')}>
          <SendIcon />
          <span>Send</span>
        </button>
      </div>
      <span className="w-visually-hidden">{walletMode ? 'Wallet portfolio' : 'Portfolio'}</span>
    </>
  );
}

function SecurityCard({ onOpen }) {
  return (
    <button type="button" className="security-card" onClick={onOpen}>
      <span className="security-card-text">
        <span className="security-card-title">More security. More control</span>
        <span className="security-card-sub">Learn more about security features.</span>
      </span>
      <span className="security-card-media">
        <img src="../static/security-banner.webp" alt="" draggable="false" />
        <span className="security-card-shade" />
      </span>
    </button>
  );
}

export default function Home() {
  useMarketTick();
  const portfolio = usePortfolio();
  const wallet = useWallet();
  const { settings } = useSettings();
  const walletMode = Boolean(wallet.hasWallet);
  const connected = walletMode || Boolean(portfolio?.active);

  // Hidden assets and empty token accounts follow the Accounts settings.
  const hidden = hiddenTokenSet();
  const visibleAccounts = wallet.accounts.filter((account) => {
    if (hidden.has(String(account.ticker).toUpperCase())) return false;
    if (settings.toggles.hideEmpty && isStablecoin(account.ticker) && Number(account.balance) === 0) return false;
    return true;
  });

  // With a real wallet the two tables are its accounts, priced by the same
  // market rows the rest of the app reads. Without one the local portfolio
  // keeps the connected Home populated.
  const walletRows = visibleAccounts.map((account) => {
    const market = marketFor(account.ticker);
    return {
      ...(market || {
        id: account.id,
        ticker: String(account.ticker).toLowerCase(),
        name: account.name,
        price: priceFor(account.ticker),
        priceChangePercentage24h: 0,
        marketCapRank: 0,
      }),
      id: account.id,
      walletAccount: account,
    };
  });

  const walletTotal = visibleAccounts.reduce((sum, account) => sum + fiatValue(account), 0);
  const walletChange = walletTotal > 0
    ? visibleAccounts.reduce((sum, account) => {
      const move = Number(marketFor(account.ticker)?.priceChangePercentage24h);
      return sum + (Number.isFinite(move) ? fiatValue(account) * move : 0);
    }, 0) / walletTotal
    : 0;

  const cryptoRows = walletMode
    ? walletRows.filter((row) => !isStablecoin(row.ticker))
    : (connected ? rowsForAccounts(portfolio.accounts, false) : topCryptoRows(4));
  const stableRows = walletMode
    ? walletRows.filter((row) => isStablecoin(row.ticker))
    : (connected ? rowsForAccounts(portfolio.accounts, true) : topStablecoinRows(2));

  const openBuy = (ticker) => wallet.openSheet('buysell', { mode: 'buy', ticker });

  const [marketMode, setMarketMode] = useState('trending');
  const [marketMenu, setMarketMenu] = useState(false);
  const [infoSheet, setInfoSheet] = useState(null);
  const marketLabel = MARKET_FILTERS.find((entry) => entry.id === marketMode)?.label || 'Trending';
  const marketStrip = marketMode === 'trending'
    ? trending
    : [...trending].sort((a, b) => {
      const aChange = Number(a.priceChangePercentage24h) || 0;
      const bChange = Number(b.priceChangePercentage24h) || 0;
      return marketMode === 'gainers' ? bChange - aChange : aChange - bChange;
    });

  const openStockSwap = (ticker) => {
    queueSwapIntent({ to: String(ticker).toUpperCase() });
    setInfoSheet(null);
    navigate('swap');
  };

  return (
    <div className="page">
      <div className="hero">
        <div className="hero-head">
          <h1 className="page-title">Home</h1>
        </div>
        {connected ? (
          <PortfolioHero
            walletMode={walletMode}
            total={walletMode ? walletTotal : portfolio.total}
            change={walletMode ? walletChange : portfolio.change24h}
          />
        ) : (
          <>
            <span className="hero-title">Your secure crypto wallet</span>
            <div className="hero-actions">
              <button type="button" className="button-primary" onClick={() => wallet.openSheet('setup')}>
                <BracketsIcon />
                <span>Connect</span>
              </button>
              <button
                type="button"
                className="button-secondary"
                onClick={() => window.open('https://www.ledger.com/', '_blank', 'noreferrer')}
              >
                <CartIcon />
                <span>Buy a Ledger</span>
              </button>
            </div>
          </>
        )}
        <div className="divider" />
      </div>

      {connected ? <SecurityCard onOpen={() => wallet.openSheet('manage')} /> : null}

      <section className="section">
        <div className="section-head">
          <div className="section-title-row">
            <h2 className="section-title">Market</h2>
            <span className="section-chevron">
              <ChevronRightIcon />
            </span>
          </div>
          <div className="section-filter-wrap">
            <button
              type="button"
              className="section-filter"
              aria-haspopup="listbox"
              aria-expanded={marketMenu}
              onClick={() => setMarketMenu((open) => !open)}
            >
              {marketLabel}
              <ChevronDownIcon />
            </button>
            {marketMenu ? (
              <>
                <button
                  type="button"
                  className="home-menu-scrim"
                  aria-label="Close market filter"
                  onClick={() => setMarketMenu(false)}
                />
                <div className="home-filter-menu" role="listbox" aria-label="Market filter">
                  {MARKET_FILTERS.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={entry.id === marketMode}
                      data-active={entry.id === marketMode || undefined}
                      onClick={() => {
                        setMarketMode(entry.id);
                        setMarketMenu(false);
                      }}
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
        <div className="market-strip">
          <div className="market-scroll">
            <div className="market-row">
              <MoodCard onOpen={() => setInfoSheet('mood')} />
              {marketStrip.map((market) => (
                <TrendingCard
                  key={market.id}
                  market={market}
                  onOpen={() => openBuy(String(market.ticker).toUpperCase())}
                />
              ))}
              <MoreCard onOpen={() => navigate('discover')} />
            </div>
          </div>
          <div className="market-strip-fade" />
        </div>
      </section>

      <div className="page-block">
        <section className="section">
          <div className="section-head">
            <div className="section-title-row">
              <h2 className="section-title">Crypto</h2>
            </div>
          </div>
          <AssetTable rows={cryptoRows} />
        </section>

        <section className="section">
          <div className="section-head">
            <div className="section-title-row">
              <h2 className="section-title">Stablecoins</h2>
            </div>
          </div>
          <AssetTable rows={stableRows} />
        </section>

        <section className="stocks">
          <div className="stocks-head">
            <div className="stocks-head-row">
              <div className="stocks-title-row">
                <h2 className="section-title">Stocks</h2>
              </div>
              <button type="button" className="explore-all" onClick={() => setInfoSheet('stocks')}>
                <span>Explore all</span>
              </button>
            </div>
          </div>
          <div className="market-strip">
            <div className="chip-scroll">
              <div className="chip-rows">
                {CHIP_ROWS.map((row, index) => (
                  <div className="chip-row" key={index}>
                    {row.map((stock) => (
                      <button
                        type="button"
                        className="chip"
                        key={stock.label}
                        onClick={() => openStockSwap(stock.label)}
                      >
                        <img src={`../static/coins/stock-${stock.label}.png`} alt="" draggable="false" />
                        <span>{stock.label}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {infoSheet ? (
        <HomeInfoSheet
          kind={infoSheet}
          onClose={() => setInfoSheet(null)}
          onPickStock={openStockSwap}
        />
      ) : null}
    </div>
  );
}
