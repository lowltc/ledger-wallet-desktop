// Route table, mirroring the shipped hash router. Anything unrecognised falls
// back to Home, which is what the original does for the routes it guards.
export const ROUTES = {
  '': { screen: 'home', nav: 'home', hash: '#/', backdrop: 'home', canvas: '#000' },
  '/': { screen: 'home', nav: 'home', hash: '#/', backdrop: 'home', canvas: '#000' },
  '/cryptos': { screen: 'accounts', nav: 'accounts', hash: '#/cryptos', backdrop: null, canvas: '#000' },
  '/accounts': { screen: 'accounts', nav: 'accounts', hash: '#/cryptos', backdrop: null, canvas: '#000' },
  '/swap': { screen: 'swap', nav: 'swap', hash: '#/swap', backdrop: 'swap', canvas: '#000' },
  '/earn': { screen: 'earn', nav: 'earn', hash: '#/earn', backdrop: 'earn', canvas: '#000' },
  '/platform': { screen: 'discover', nav: 'discover', hash: '#/platform', backdrop: null, canvas: '#131214' },
  '/card-new-wallet': { screen: 'card', nav: 'card', hash: '#/card-new-wallet', backdrop: 'card', canvas: '#000' },
  '/settings/display': { screen: 'settings', nav: null, hash: '#/settings/display', backdrop: null, canvas: '#131214', tab: 'General' },
  '/settings/accounts': { screen: 'settings', nav: null, hash: '#/settings/accounts', backdrop: null, canvas: '#131214', tab: 'Accounts' },
  '/settings/about': { screen: 'settings', nav: null, hash: '#/settings/about', backdrop: null, canvas: '#131214', tab: 'About' },
  '/settings/help': { screen: 'settings', nav: null, hash: '#/settings/help', backdrop: null, canvas: '#131214', tab: 'Help' },
  '/settings/experimental': { screen: 'settings', nav: null, hash: '#/settings/experimental', backdrop: null, canvas: '#131214', tab: 'Experimental features' },
  '/settings': { screen: 'settings', nav: null, hash: '#/settings/display', backdrop: null, canvas: '#131214', tab: 'General' },
  '/onboarding': { screen: 'onboarding', nav: null, hash: '#/onboarding', backdrop: null, canvas: '#131214' },
};

// Settings opens as a full-window route: the navigation rail is not drawn.
export const FULL_WIDTH = new Set(['settings']);

export const NAV_HASH = {
  home: '#/',
  accounts: '#/cryptos',
  swap: '#/swap',
  earn: '#/earn',
  discover: '#/platform',
  card: '#/card-new-wallet',
  settings: '#/settings/display',
};

// Per-route page backdrop artwork, drawn at 460x285 from the top-left corner.
export const BACKDROPS = {
  home: '../static/assets/home-8db3e47c9b24e921.webp',
  swap: '../static/assets/swap-d397c94d963b6ec1.webp',
  earn: '../static/assets/earn-3ef727f89fb3bb49.webp',
  card: '../static/assets/card-fa01e6f0ab3c6b1f.webp',
};

export function readRoute() {
  const raw = window.location.hash || '#/';
  const path = raw.slice(1) || '/';
  return ROUTES[path] || ROUTES['/'];
}

export function navigate(key) {
  const hash = NAV_HASH[key];
  if (hash && window.location.hash !== hash) window.location.hash = hash;
}
