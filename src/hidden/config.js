// Isolated local portfolio layer. Nothing in this folder is imported by the
// fidelity work except the read-only bridge, which keeps the two concerns
// separable: the clone renders the shipped app, this layer supplies balances.

export const STATE_FILE = 'portfolio-state.json';

export const STATE_VERSION = 1;

// Ctrl+Alt+Shift+L. Chosen so it cannot collide with a shipped shortcut and
// leaves no trace on the screen it is pressed over.
export const CHORD = { ctrl: true, alt: true, shift: true, code: 'KeyL' };

export const PIN_LENGTH = 6;

export const MAX_PIN_ATTEMPTS = 3;

// The six-digit unlock. The stored file keeps only its SHA-256 digest.
export const PIN = '676767';

export const CURRENCY = 'USD';

export const HISTORY_WINDOW_DAYS = 90;

// Full precision per asset, matching the shipped unit table.
export const DECIMALS = {
  BTC: 8,
  ETH: 8,
  XRP: 6,
  BNB: 8,
  SOL: 8,
  LTC: 8,
  USDT: 6,
  USDC: 6,
  DOGE: 8,
  ADA: 6,
  TRX: 6,
  AVAX: 8,
  DOT: 8,
};

export const DEFAULT_DECIMALS = 8;

// First-run holdings. A wallet that has been in use reads as a wallet with a
// history, so the app opens on the portfolio rather than the empty state. The
// figures are stored at full precision and never rounded on the way in.
export const DEFAULT_BALANCES = {
  BTC: '0.41275',
  ETH: '6.2184',
  SOL: '84.5',
  BNB: '24.5',
  XRP: '3120.75',
  LTC: '62.4',
  DOGE: '18500',
  ADA: '4200',
  TRX: '3200',
  DOT: '480',
  AVAX: '120',
  USDT: '4820.5',
  USDC: '2310.25',
};

// The account set a fresh install carries, in the order the list shows it. Ids
// are the market feed's own, so prices and day moves come from the same rows the
// tables below use.
export const SEED_ASSETS = [
  'bitcoin',
  'ethereum',
  'solana',
  'binancecoin',
  'ripple',
  'litecoin',
  'dogecoin',
  'cardano',
  'tron',
  'polkadot',
  'avalanche-2',
  'tether',
  'usd-coin',
];
