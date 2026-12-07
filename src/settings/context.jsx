import React, { useEffect, useSyncExternalStore } from 'react';
import {
  applySettings,
  getSettings,
  hydrateSettings,
  setSettings,
  setToggle,
  subscribeSettings,
} from './store';

export function useSettings() {
  const settings = useSyncExternalStore(subscribeSettings, getSettings, getSettings);
  return {
    settings,
    setSettings,
    setToggle,
    applySettings,
  };
}

const RATE_MAX_AGE = 6 * 60 * 60 * 1000;

async function refreshRates() {
  const settings = getSettings();
  if (settings.currency === 'USD') return;
  const fresh = Date.now() - Number(settings.ratesAt || 0) < RATE_MAX_AGE;
  if (fresh && settings.rates?.[settings.currency]) return;
  let payload = null;
  try {
    payload = await window.api?.exchangeRates?.();
  } catch {
    payload = null;
  }
  if (!payload?.rates || typeof payload.rates !== 'object') return;
  applySettings({ rates: payload.rates, ratesAt: payload.at || Date.now() });
  try {
    window.api?.writeAppState?.({ rates: payload.rates, ratesAt: payload.at || Date.now() });
  } catch {
    /* cache stays in memory */
  }
}

function resolvedTheme(theme) {
  if (theme !== 'system') return theme;
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

// Hydrates app.json once, keeps the document theme in sync, and refreshes the
// countervalue table when a non-USD currency is selected.
export default function SettingsProvider({ children }) {
  useEffect(() => {
    hydrateSettings().then(refreshRates).catch(() => {});
  }, []);

  const { settings } = useSettings();
  const theme = resolvedTheme(settings.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = settings.language || 'en-US';
  }, [settings.language]);

  useEffect(() => {
    refreshRates().catch(() => {});
  }, [settings.currency]);

  useEffect(() => {
    if (settings.theme !== 'system') return undefined;
    const query = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!query) return undefined;
    const onChange = () => {
      document.documentElement.dataset.theme = query.matches ? 'light' : 'dark';
    };
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, [settings.theme]);

  return children;
}
