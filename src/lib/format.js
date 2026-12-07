// Number formatting that mirrors `formatCurrencyUnit` from the shipped renderer:
//   - separators are probed from the locale, never assumed
//   - significant digits are capped (6 dynamic / 8 static)
//   - rounding is ROUND_FLOOR, not half-up
// Currency display follows the Preferred currency setting; every stored value
// remains USD so switching currency never mutates the underlying data.

import {
  convertFromUsd,
  currencyRate,
  getSettings,
  languageLocale,
} from '../settings/store';

export const DEFAULT_LOCALE = 'en-EN';

const separatorCache = new Map();

export function getSeparators(locale = languageLocale()) {
  if (separatorCache.has(locale)) return separatorCache.get(locale);
  const probe = (10000.2).toLocaleString(locale);
  const digits = (1.1).toLocaleString(locale).replace(/\d/g, '');
  const decimal = digits[0] || '.';
  const group = probe.replace(/[0-9]/g, '')[0] || ',';
  const found = { decimal, group };
  separatorCache.set(locale, found);
  return found;
}

const roundFloor = (value, decimals) => {
  const f = 10 ** decimals;
  return Math.floor(value * f + Number.EPSILON * Math.sign(value) * 0) / f;
};

/**
 * Truncate to `digits` significant digits without rounding up.
 * 0.000123456789 at 6 digits -> 0.000123456
 */
export function toSignificant(value, digits) {
  if (value === 0 || !Number.isFinite(value)) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.max(0, digits - 1 - magnitude);
  return roundFloor(value, decimals);
}

export function formatAmount(value, { locale = languageLocale(), digits = 6 } = {}) {
  const { decimal, group } = getSeparators(locale);
  const truncated = toSignificant(value, digits);
  const fixed = truncated.toFixed(Math.max(0, (String(truncated).split('.')[1] || '').length));
  const [whole, fraction] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return fraction ? `${grouped}${decimal}${fraction}` : grouped;
}

/** Countervalues render as `$0.00` — Intl with the active currency, not a hand-rolled symbol. */
export function formatFiat(value, { locale, currency } = {}) {
  const settings = getSettings();
  const requested = currency || settings.currency;
  const known = requested === 'USD' || Number(settings.rates?.[requested]) > 0;
  const target = known ? requested : 'USD';
  const amount = currency ? Number(value) : convertFromUsd(value, target);
  return new Intl.NumberFormat(locale || languageLocale(), {
    style: 'currency',
    currency: target,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

/** `0 BTC` — amount plus unit code, matching the balance column. */
export function formatUnit(value, unitCode, opts) {
  return `${formatAmount(value, opts)} ${unitCode}`;
}

/** `+4.22%` / `-9.36%` / `0.00%` */
export function formatPercentage(value, { locale = languageLocale(), signed = true } = {}) {
  const { decimal } = getSeparators(locale);
  const abs = Math.abs(value).toFixed(2).replace('.', decimal);
  if (!signed) return `${abs}%`;
  if (value > 0) return `+${abs}%`;
  if (value < 0) return `-${abs}%`;
  return `${abs}%`;
}

/** Prices keep more precision than balances when the value is small. */
export function formatPrice(value, opts) {
  const digits = Math.abs(value) >= 1 ? 2 : 6;
  return formatFiat(toSignificant(value, digits), opts);
}

export function activeRate() {
  return currencyRate();
}
