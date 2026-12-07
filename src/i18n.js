import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './i18n/en.json';

// The shipped app runs one locale per install and falls back to English for
// anything a translation table is missing. Same behaviour here.
const resources = { en: { translation: en } };

i18next.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
  keySeparator: '.',
  nsSeparator: false,
});

export default i18next;

/** Translate with an explicit fallback so a missing key never renders as a dotted path. */
export function t(key, fallback, options) {
  const value = i18next.t(key, { ...options, defaultValue: fallback });
  return value;
}
