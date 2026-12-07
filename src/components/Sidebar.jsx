import React from 'react';
import {
  HomeIcon,
  AccountsIcon,
  SwapIcon,
  EarnIcon,
  DiscoverIcon,
  CardIcon,
  SettingsIcon,
} from './Icons';

// Accounts is the wallet surface; it stays reachable so a fresh profile can
// start setup from the same route the shipped app uses once an account exists.
const ITEMS = [
  { key: 'home', label: 'Home', Icon: HomeIcon },
  { key: 'accounts', label: 'Accounts', Icon: AccountsIcon },
  { key: 'swap', label: 'Swap', Icon: SwapIcon },
  { key: 'earn', label: 'Earn', Icon: EarnIcon },
  { key: 'discover', label: 'Discover', Icon: DiscoverIcon },
  { key: 'card', label: 'Card', Icon: CardIcon },
];

// The shipped mark is a 280x100 Lottie composition painted into a 100x35
// canvas; these are the ten solid rectangles that canvas actually rasterises,
// read back pixel by pixel.
const LOGO_RECTS = [
  [30, 1, 15, 3],
  [30, 1, 3, 10],
  [53, 1, 14, 3],
  [64, 1, 3, 10],
  [30, 31, 15, 3],
  [30, 24, 3, 10],
  [53, 31, 14, 3],
  [64, 24, 3, 10],
  [44, 10, 3, 15],
  [44, 22, 10, 3],
];

function LogoMark() {
  return (
    <img
      className="sidebar-logo-mark"
      src="../static/assets/sidebar-logo.png"
      alt=""
      draggable="false"
    />
  );
}

export default function Sidebar({ active = 'home', onNavigate }) {
  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <LogoMark />
      </div>
      <div className="sidebar-nav-slot">
        <nav className="sidebar-nav">
          <div className="sidebar-group">
            {ITEMS.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                className="nav-item"
                data-active={key === active}
                aria-current={key === active ? 'page' : undefined}
                onClick={() => onNavigate?.(key)}
              >
                <Icon active={key === active} />
                <span className="nav-item-label">{label}</span>
              </button>
            ))}
          </div>
          <div className="sidebar-group sidebar-group-bottom">
            <button type="button" className="nav-item" onClick={() => onNavigate?.('settings')}>
              <SettingsIcon />
              <span className="nav-item-label">Settings</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
