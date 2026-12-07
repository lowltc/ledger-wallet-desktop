// Shared settings store. Values live in app.json under data.settings and are
// read by the formatter on every call, so a currency or locale change reaches
// balances, prices, dates and market tables without threading props.

export const CURRENCIES = [
  { code: 'USD', label: 'US Dollar - USD' },
  { code: 'EUR', label: 'Euro - EUR' },
  { code: 'GBP', label: 'British Pound - GBP' },
  { code: 'JPY', label: 'Japanese Yen - JPY' },
  { code: 'CHF', label: 'Swiss Franc - CHF' },
  { code: 'CAD', label: 'Canadian Dollar - CAD' },
  { code: 'AUD', label: 'Australian Dollar - AUD' },
  { code: 'CNY', label: 'Chinese Yuan - CNY' },
  { code: 'INR', label: 'Indian Rupee - INR' },
  { code: 'KRW', label: 'South Korean Won - KRW' },
  { code: 'SGD', label: 'Singapore Dollar - SGD' },
  { code: 'BRL', label: 'Brazilian Real - BRL' },
  { code: 'NGN', label: 'Nigerian Naira - NGN' },
  { code: 'ZAR', label: 'South African Rand - ZAR' },
];

export const LANGUAGES = [
  { code: 'en-US', label: 'English' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'es-ES', label: 'Español' },
  { code: 'pt-BR', label: 'Português' },
  { code: 'it-IT', label: 'Italiano' },
  { code: 'ja-JP', label: '日本語' },
  { code: 'ko-KR', label: '한국어' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'ru-RU', label: 'Русский' },
  { code: 'tr-TR', label: 'Türkçe' },
];

export const REGIONS = [
  { code: 'US', locale: 'en-US', label: 'United States (English)' },
  { code: 'GB', locale: 'en-GB', label: 'United Kingdom (English)' },
  { code: 'FR', locale: 'fr-FR', label: 'France (French)' },
  { code: 'DE', locale: 'de-DE', label: 'Germany (German)' },
  { code: 'ES', locale: 'es-ES', label: 'Spain (Spanish)' },
  { code: 'BR', locale: 'pt-BR', label: 'Brazil (Portuguese)' },
  { code: 'JP', locale: 'ja-JP', label: 'Japan (Japanese)' },
  { code: 'KR', locale: 'ko-KR', label: 'South Korea (Korean)' },
  { code: 'CN', locale: 'zh-CN', label: 'China (Chinese)' },
  { code: 'IN', locale: 'en-IN', label: 'India (English)' },
  { code: 'AU', locale: 'en-AU', label: 'Australia (English)' },
  { code: 'CA', locale: 'en-CA', label: 'Canada (English)' },
];

export const THEMES = [
  { code: 'dark', label: 'Dark' },
  { code: 'light', label: 'Light' },
  { code: 'system', label: 'System' },
];

export const TOGGLE_DEFAULTS = {
  password: false,
  mev: true,
  reports: true,
  perf: true,
  personal: true,
  hideEmpty: false,
  hideZero: true,
  skipMemo: false,
  devMode: false,
  extSearch: false,
  gapLimit: false,
  provider: false,
  eip1559: false,
  priorityGate: false,
  baseMultiplier: false,
  networkLogs: false,
};

export const DEFAULT_SETTINGS = {
  currency: 'USD',
  language: 'en-US',
  region: 'US',
  theme: 'dark',
  toggles: { ...TOGGLE_DEFAULTS },
  hiddenTokens: [],
  syncEnabled: false,
  syncAt: 0,
  gapLimitValue: '20',
  priorityGateValue: '50',
  baseMultiplierValue: '2',
  myLedgerProvider: '',
  rates: {},
  ratesAt: 0,
};

let state = { ...DEFAULT_SETTINGS, toggles: { ...TOGGLE_DEFAULTS } };
let hydrated = false;
const listeners = new Set();

export function getSettings() {
  return state;
}

export function subscribeSettings(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

export function applySettings(patch) {
  if (!patch || typeof patch !== 'object') return;
  const next = { ...state, ...patch };
  next.toggles = { ...state.toggles, ...(patch.toggles ?? {}) };
  state = next;
  notify();
}

export function persistSettings(patch) {
  applySettings(patch);
  try {
    window.api?.writeAppState?.(patch);
  } catch {
    /* the profile is read-only; the session still runs */
  }
}

export function setSettings(patch) {
  persistSettings(patch);
}

export function setToggle(key, value) {
  persistSettings({ toggles: { ...state.toggles, [key]: value } });
}

export async function hydrateSettings() {
  if (hydrated) return;
  hydrated = true;
  let saved = null;
  try {
    const app = await window.api?.readAppState?.();
    saved = app?.data?.settings ?? null;
  } catch {
    saved = null;
  }
  if (!saved || typeof saved !== 'object') return;
  const patch = {};
  for (const key of ['currency', 'language', 'region', 'theme', 'hiddenTokens', 'syncEnabled', 'syncAt', 'gapLimitValue', 'priorityGateValue', 'baseMultiplierValue', 'myLedgerProvider', 'rates', 'ratesAt']) {
    if (saved[key] !== undefined) patch[key] = saved[key];
  }
  if (saved.toggles && typeof saved.toggles === 'object') patch.toggles = saved.toggles;
  applySettings(patch);
}

export function languageLocale() {
  return LANGUAGES.find((entry) => entry.code === state.language)?.code || 'en-US';
}

export function regionLocale() {
  return REGIONS.find((entry) => entry.code === state.region)?.locale || 'en-US';
}

export function currencyRate(code = state.currency) {
  if (code === 'USD') return 1;
  const rate = Number(state.rates?.[code]);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
}

export function convertFromUsd(value, code = state.currency) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 0;
  return amount * currencyRate(code);
}

export function currencyLabel(code = state.currency) {
  return CURRENCIES.find((entry) => entry.code === code)?.label || `US Dollar - ${code}`;
}

export function hiddenTokenSet() {
  return new Set(state.hiddenTokens.map((entry) => String(entry).toUpperCase()));
}

export function isHiddenToken(ticker) {
  return hiddenTokenSet().has(String(ticker).toUpperCase());
}

export function toggleHiddenToken(ticker) {
  const code = String(ticker).toUpperCase();
  const current = hiddenTokenSet();
  if (current.has(code)) current.delete(code);
  else current.add(code);
  persistSettings({ hiddenTokens: [...current] });
}
