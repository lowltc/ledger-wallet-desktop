import React, { useMemo, useState } from 'react';
import { ChevronDownIcon, GlobeIcon, SearchIcon } from '../components/Icons';
import cards from '../data/discover.json';

// Discover: the live-app catalogue. Card order, copy and paint come from the
// running original; one card carries a gradient rather than the hairline border.
const FEATURED = 'Ledger Recover';

const CATEGORIES = ['ALL', 'EARNING', 'BUY & SELL', 'DEFI', 'TOOLS'];

function categoryFor(card) {
  const text = `${card.title} ${card.body} ${card.domain}`.toLowerCase();
  if (/(stake|staking|earn|yield|liquid|reward|lend|lido|lombard|kelp|stader|p2p|figment|kiln|chorus|coinbase)/.test(text)) {
    return 'EARNING';
  }
  if (/(buy|sell|ramp|onramp|on-ramp|banxa|sardine|transak|guardarian|bity|btc direct|stackinsat|moonpay|alchemy|crypto\.com|noah)/.test(text)) {
    return 'BUY & SELL';
  }
  if (/(swap|exchange|dex|defi|revoke|walletconnect|zerion|1inch|velora|midas|portfolio)/.test(text)) {
    return 'DEFI';
  }
  return 'TOOLS';
}

function cardUrl(card) {
  if (card.domain === 'Provided by Coincover') return 'https://www.ledger.com/recover';
  const domain = String(card.domain || '').trim();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return 'https://www.ledger.com';
  return `https://${domain}`;
}

export default function Discover() {
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (category !== 'ALL' && categoryFor(card) !== category) return false;
      if (!needle) return true;
      return `${card.title} ${card.domain} ${card.body}`.toLowerCase().includes(needle);
    });
  }, [category, query]);

  return (
    <div className="page discover-page">
      <div className="route-head">
        <h1 className="page-title">Discover</h1>
      </div>

      <div className="discover-body">
        <div className="discover-browse-row">
          <span className="discover-browse-mark">
            <GlobeIcon />
          </span>
          <span className="discover-browse-label">Browse</span>
        </div>

        <div className="discover-filters">
          <label className="discover-search">
            <span className="discover-search-icon">
              <SearchIcon />
            </span>
            <input
              type="text"
              spellCheck={false}
              autoComplete="off"
              placeholder="Search..."
              aria-label="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="discover-categories">
            <span className="discover-categories-label">Categories</span>
            <button
              type="button"
              className="discover-select"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="discover-select-value">{category}</span>
              <span className="discover-select-chevron">
                <ChevronDownIcon />
              </span>
            </button>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  className="discover-menu-scrim"
                  aria-label="Close categories"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="discover-select-menu" role="listbox" aria-label="Categories">
                  {CATEGORIES.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      className="discover-select-option"
                      role="option"
                      aria-selected={entry === category}
                      data-active={entry === category || undefined}
                      onClick={() => {
                        setCategory(entry);
                        setMenuOpen(false);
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

        {visible.length === 0 ? (
          <div className="discover-empty">
            <span className="discover-empty-title">No live apps matched</span>
            <span className="discover-empty-copy">Try a different search term or category.</span>
            <button
              type="button"
              className="discover-empty-reset"
              onClick={() => {
                setQuery('');
                setCategory('ALL');
              }}
            >
              Reset filters
            </button>
          </div>
        ) : null}

        <div className="discover-grid">
          {visible.map((card) => (
            <button
              key={card.title}
              type="button"
              className="discover-card"
              data-featured={card.title === FEATURED || undefined}
              onClick={() => window.open(cardUrl(card), '_blank', 'noopener,noreferrer')}
              title={`Open ${card.domain}`}
            >
              <div className="discover-card-head">
                <span className="discover-card-icon" data-letter={card.letter ? 'true' : undefined}>
                  {card.icon ? <img src={card.icon} alt="" draggable="false" /> : null}
                  {card.letter ? <span className="discover-card-letter">{card.letter}</span> : null}
                </span>
                <span className="discover-card-meta">
                  <span className="discover-card-title">{card.title}</span>
                  <span className="discover-card-domain">{card.domain}</span>
                </span>
              </div>
              <div className="discover-card-body">
                <span>{card.body}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
