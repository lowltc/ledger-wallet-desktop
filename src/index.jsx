import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './styles/tokens.css';
import './styles/app.css';
import './wallet/wallet.css';
import './styles/extras.css';
import './settings/theme.css';
import SettingsProvider from './settings/context';
import AuthGate from './settings/lock';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import SwapPanel from './components/SwapPanel';
import Home from './screens/Home';
import Accounts from './screens/Accounts';
import Swap from './screens/Swap';
import Earn from './screens/Earn';
import Discover from './screens/Discover';
import Card from './screens/Card';
import Settings from './screens/Settings';
import Onboarding from './screens/Onboarding';
import { BACKDROPS, FULL_WIDTH, navigate, readRoute } from './router';
import { startMarketFeed } from './data/market-live';
import { PortfolioProvider } from './hidden/bridge';
import Panel from './hidden/panel';
import { WalletProvider } from './wallet/context';
import WalletLayer from './wallet/layer';

const SCREENS = {
  home: Home,
  accounts: Accounts,
  swap: Swap,
  earn: Earn,
  discover: Discover,
  card: Card,
  settings: Settings,
};

// Home is the only route that keeps the swap surface docked beside the column.
const SPLIT = new Set(['home']);

// Routes whose content is a hosted surface: its own opaque frame keeps subpixel
// glyph rasterisation, so the column must not be composited here.
const LCD_ROUTES = new Set([]);

function App() {
  const [route, setRoute] = useState(readRoute);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.screen === 'onboarding') {
    return <Onboarding onComplete={() => { window.location.hash = '#/'; }} />;
  }

  const Screen = SCREENS[route.screen] || Home;
  const split = SPLIT.has(route.screen);
  const full = FULL_WIDTH.has(route.screen);
  const backdrop = route.backdrop ? BACKDROPS[route.backdrop] : null;
  return (
    <div
      className="shell"
      data-full={full ? 'true' : undefined}
      data-lcd={LCD_ROUTES.has(route.screen) ? 'true' : undefined}
      data-route={route.screen}
      style={{
        backgroundColor: route.canvas,
        backgroundImage: backdrop ? `url(${backdrop})` : 'none',
        backgroundSize: backdrop ? '460px 285px' : 'auto',
      }}
    >
      {full ? null : <Sidebar active={route.nav} onNavigate={navigate} />}
      <div className="main">
        <TopBar />
        <div className="content" data-split={split ? 'true' : 'false'}>
          <div className="column">
            <div className="scroller">
              <Screen tab={route.tab} />
            </div>
          </div>
          {split ? <SwapPanel /> : null}
        </div>
      </div>
    </div>
  );
}

const container = document.getElementById('react-root');
const root = createRoot(container);

// First run is decided by the same store key the shipped app reads, so an
// existing install opens on Home and a clean one opens on the welcome.
async function boot() {
  let completed = true;
  try {
    const state = await window.api?.readAppState?.();
    completed = state?.data?.settings?.hasCompletedOnboarding === true;
  } catch {
    completed = true;
  }

  const hash = window.location.hash || '#/';
  if (!completed && !hash.startsWith('#/onboarding')) {
    window.location.hash = '#/onboarding';
  } else if (completed && hash.startsWith('#/onboarding')) {
    window.location.hash = '#/';
  }

  startMarketFeed();

  root.render(
    <SettingsProvider>
      <AuthGate>
        <WalletProvider>
          <PortfolioProvider>
            <App />
            <Panel />
            <WalletLayer />
          </PortfolioProvider>
        </WalletProvider>
      </AuthGate>
    </SettingsProvider>,
  );

  // Reveal the window content and fade the splash out only once React has painted.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.api?.appLoaded?.();
    });
  });
}

boot();
