import React, { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon } from '../components/Icons';
import { navigate } from '../router';
import {
  CURRENCIES,
  LANGUAGES,
  REGIONS,
  THEMES,
  hiddenTokenSet,
  isHiddenToken,
  regionLocale,
  setSettings,
  setToggle,
  toggleHiddenToken,
} from '../settings/store';
import { useSettings } from '../settings/context';
import { useWallet } from '../wallet/context';
import { Button, CoinIcon, Field, Sheet, Spinner } from '../wallet/ui';

// Settings is a full-window route: the sidebar is absent, the page opens with a
// Back link and a 20px title, then a 944-wide panel whose tab strip sits on top
// of the row list. Geometry is measured from the live route.
const TABS = [
  { label: 'General', hash: '#/settings/display' },
  { label: 'Accounts', hash: '#/settings/accounts' },
  { label: 'About', hash: '#/settings/about' },
  { label: 'Help', hash: '#/settings/help' },
  { label: 'Experimental features', hash: '#/settings/experimental' },
];

function BackArrow() {
  return (
    <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" className="settings-back-icon">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.333 8h9.334m-6 3.333L3.333 8l3.334-3.333"
      />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg viewBox="0 0 16 16" height="16" width="16" aria-hidden="true" className="settings-link-icon">
      <path
        fill="currentColor"
        d="M12.19 2.75H10a.75.75 0 0 1 0-1.5h4a.75.75 0 0 1 .75.75v4a.75.75 0 1 1-1.5 0V3.81L7.197 9.865a.75.75 0 0 1-1.06-1.061l6.052-6.053zm-.94 5.917a.75.75 0 1 1 1.5 0v4c0 1.15-.933 2.083-2.083 2.083H3.333a2.083 2.083 0 0 1-2.083-2.083V5.333c0-1.15.933-2.083 2.083-2.083h4a.75.75 0 0 1 0 1.5h-4a.583.583 0 0 0-.583.583v8.334c0 .322.261.583.583.583h8.334a.583.583 0 0 0 .583-.583v-4z"
      />
    </svg>
  );
}

function Toggle({ on, onChange }) {
  return (
    <button type="button" className="settings-toggle-button" onClick={() => onChange(!on)}>
      <span className="settings-toggle" data-on={on || undefined}>
        <span className="settings-toggle-knob" />
      </span>
    </button>
  );
}

function Select({ value, muted, large, onClick }) {
  return (
    <button
      type="button"
      className={`settings-select${large ? ' is-large' : ''}`}
      onClick={onClick}
    >
      <span className={`settings-select-value${muted ? ' is-muted' : ''}`}>{value}</span>
      <span className="settings-select-chevron">
        <ChevronDownIcon />
      </span>
    </button>
  );
}

function Action({ label, onClick, disabled }) {
  return (
    <button type="button" className="settings-action" onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
}

function Row({ row, children, onExtra }) {
  return (
    <div className="settings-row">
      <div className="settings-row-text">
        <div className="settings-row-title">{row.title}</div>
        <div className="settings-row-sub">
          {row.sub}
          {row.extra ? (
            <>
              {' '}
              <button type="button" className="settings-inline-link" onClick={() => onExtra?.(row.extra)}>
                {row.extra}
              </button>
            </>
          ) : null}
        </div>
      </div>
      {children ? <div className="settings-row-control">{children}</div> : null}
    </div>
  );
}

const GENERAL = [
  { title: 'Ledger Sync', sub: 'Keep your portfolio up to date when switching computers or using a phone', control: { type: 'action', label: 'Manage' } },
  { title: 'Preferred currency', sub: 'Choose the currency shown next to your balance and operations.', control: { type: 'select', key: 'currency' } },
  { title: 'Display language', sub: 'Set the language displayed in Ledger Wallet.', control: { type: 'select', key: 'language' } },
  { title: 'Region', sub: 'Choose your region to update formats of dates, time and currencies.', control: { type: 'select', key: 'region' } },
  { title: 'Theme', sub: 'Select the theme.', control: { type: 'select', key: 'theme' } },
  {
    title: 'Password lock',
    sub: 'Set a password to secure the Ledger Wallet data on your computer, including account names, balances, transactions and public addresses.',
    control: { type: 'toggle', key: 'password', derived: 'appLock' },
  },
  {
    title: 'MEV Protection',
    sub: 'Enable MEV Protection for more reliable transactions.',
    extra: 'Privacy notice',
    control: { type: 'toggle', key: 'mev' },
  },
  { title: 'Bug reports', sub: 'Automatically send reports to help Ledger improve its products.', control: { type: 'toggle', key: 'reports' } },
  { title: 'App performance', sub: 'Enable Ledger to collect app usage to enhance the experience', control: { type: 'toggle', key: 'perf' } },
  {
    title: 'Personalized experience',
    sub: 'Enable Ledger to collect app usage to provide personalized contents',
    control: { type: 'toggle', key: 'personal' },
  },
];

const ACCOUNTS = [
  { title: 'Hide empty token accounts', sub: 'Hide token accounts with zero balance.', control: { type: 'toggle', key: 'hideEmpty' } },
  {
    title: 'Hide token transactions when value is 0',
    sub: 'Hiding token transactions without value can prevent some potential address poisoning attacks on Eth, Polygon, BSC, Tron...',
    control: { type: 'toggle', key: 'hideZero' },
  },
  {
    title: 'Do not ask again skip memo on send',
    sub: 'Disable the warning about skipping the memo when sending funds',
    control: { type: 'toggle', key: 'skipMemo' },
  },
  {
    title: 'Hidden tokens',
    sub: "You can hide an asset from its detail page using the options menu, or hide a token by going to the parent account then right-clicking on the token and selecting 'Hide token'.",
    control: { type: 'action', label: 'Manage' },
  },
  {
    title: 'Crypto assets',
    sub: 'Select a crypto asset to edit its settings.',
    control: { type: 'select', key: 'asset', muted: true, large: true },
  },
];

const ABOUT = [
  { title: 'Version', sub: 'Ledger Wallet 4.30.0', control: { type: 'action', label: 'Details' } },
  { title: 'Facebook', sub: 'Like our page', control: { type: 'link' } },
  { title: 'Twitter', sub: 'Follow us', control: { type: 'link' } },
  { title: 'Github', sub: 'Review our code', control: { type: 'link' } },
  { title: 'Terms of Use', sub: 'By using Ledger Wallet you are deemed to have accepted our Terms of Use.', control: { type: 'link' } },
  {
    title: 'Privacy Policy',
    sub: 'Refer to our Privacy Policy to learn what personal data we collect, why and how we use them.',
    control: { type: 'link' },
  },
];

const HELP = [
  { title: 'Ledger Support', sub: 'If you have a problem, get help using Ledger Wallet with your Ledger.', control: { type: 'link' } },
  { title: 'Ledger Academy', sub: 'Learn crypto', control: { type: 'link' } },
  { title: 'Ledger Status', sub: 'Check our system status', control: { type: 'link' } },
  { title: 'Clear cache', sub: 'Clear the Ledger Wallet cache to force resynchronization with the blockchain.', control: { type: 'action', label: 'Clear' } },
  { title: 'Save logs', sub: 'Saving Ledger Wallet logs may be needed for troubleshooting purposes.', control: { type: 'action', label: 'Save' } },
  {
    title: 'Troubleshoot networking',
    sub: 'Run a checklist to assess networking conditions for troubleshooting purposes.',
    control: { type: 'action', label: 'Troubleshoot' },
  },
  {
    title: 'Device setup',
    sub: 'Set up a new device or restore an existing device. Accounts and settings are kept.',
    control: { type: 'action', label: 'Launch' },
  },
  {
    title: 'View user data',
    sub: 'View the user data stored on your computer, including your accounts, caches and settings.',
    control: { type: 'action', label: 'View' },
  },
  {
    title: 'Repair your Ledger device',
    sub: 'Use this to restore your Ledger device if it froze during a firmware update.',
    control: { type: 'action', label: 'Repair' },
  },
  {
    title: 'Reset Ledger Wallet',
    sub: 'Erase all Ledger Wallet data stored on your computer, including your accounts, transaction histories and settings.',
    control: { type: 'action', label: 'Reset' },
  },
];

const EXPERIMENTAL = [
  { title: 'Developer mode', sub: 'Show developer and testnet apps in My Ledger.', control: { type: 'toggle', key: 'devMode' } },
  {
    title: 'Extended account search',
    sub: 'Scan for accounts with erroneous derivation paths. Please send potentially found assets to a regular account.',
    control: { type: 'toggle', key: 'extSearch' },
  },
  {
    title: 'Custom gap limit',
    sub: 'Custom gap limit for all accounts. Increasing this value above its default value (20) scans more unused public addresses for coins. Advanced users only, this may break compatibility when restoring your accounts.',
    control: { type: 'toggle', key: 'gapLimit' },
  },
  {
    title: 'My Ledger provider',
    sub: 'Changing the app provider in My Ledger may make it impossible to install or uninstall apps on your Ledger device.',
    control: { type: 'toggle', key: 'provider' },
  },
  {
    title: 'Deactivate EIP1559 minimum priority fee gate',
    sub: 'This will allow a transaction to be sent without any minimum priority fee expected. This may result in a transaction getting stuck in the mempool forever.',
    control: { type: 'toggle', key: 'eip1559' },
  },
  {
    title: 'Custom priority fee gate',
    sub: 'Customize the percentage of our estimated minimal priority fee allowed for an advanced EIP1559 transaction',
    control: { type: 'toggle', key: 'priorityGate' },
  },
  {
    title: 'Custom multiplier for the base fee',
    sub: 'Customize the multiplier used for the base fee composing the maxFeePerGas of the EIP1559 transaction',
    control: { type: 'toggle', key: 'baseMultiplier' },
  },
  {
    title: 'Enable network logs',
    sub: 'Enable network logs in the console (error logs are always enabled)',
    control: { type: 'toggle', key: 'networkLogs' },
  },
];

const TABLES = { General: GENERAL, Accounts: ACCOUNTS, About: ABOUT, Help: HELP, 'Experimental features': EXPERIMENTAL };

function ShieldNotice() {
  return (
    <div className="settings-notice-wrap">
      <div className="settings-notice">
        <span className="settings-notice-icon">
          <svg viewBox="0 0 28 32" height="32" width="28" aria-hidden="true">
            <defs>
              <filter
                id="shield-shadow"
                width="163.6%"
                height="153.8%"
                x="-31.8%"
                y="-23.1%"
                filterUnits="objectBoundingBox"
              >
                <feOffset dy="1" in="SourceAlpha" result="shadowOffsetOuter1" />
                <feGaussianBlur in="shadowOffsetOuter1" result="shadowBlurOuter1" stdDeviation="1.5" />
                <feColorMatrix
                  in="shadowBlurOuter1"
                  result="shadowMatrixOuter1"
                  values="0 0 0 0 0.418261054 0 0 0 0 0.418261054 0 0 0 0 0.418261054 0 0 0 0.116196784 0"
                />
                <feMerge>
                  <feMergeNode in="shadowMatrixOuter1" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <path
                id="shield-outline"
                d="M11 25.5806452s11-3.7741936 11-11.9516129V4.08870968L11 0 0 4.08870968v9.54032262c0 8.1774193 11 11.9516129 11 11.9516129z"
              />
            </defs>
            <g fill="none" fillRule="evenodd" filter="url(#shield-shadow)" transform="translate(3 2)">
              <g strokeLinecap="round" strokeLinejoin="round">
                <use fill="#FFF" stroke="#ea2e49" strokeWidth="1.5" xlinkHref="#shield-outline" />
                <path
                  stroke="#FFF"
                  strokeWidth="2"
                  d="M10.6754629 26.5265181c-.1002644-.0344015-.2759634-.0990392-.5164692-.1943297-.39391814-.1560737-.83107448-.3435638-1.3008837-.5629688-1.3411669-.6263368-2.68247439-1.3856899-3.93963025-2.2843167C1.24412544 20.85844-1 17.5860312-1 13.6290323V3.39356402l12-4.46041056 12 4.46041056V13.6290323c0 3.9569989-2.2441254 7.2294077-5.9184797 9.8558706-1.2571559.8986268-2.5984634 1.6579799-3.9396303 2.2843167-.4698092.219405-.9069656.4068951-1.3008837.5629688-.2405058.0952905-.4162048.1599282-.5164692.1943297L11 26.6378696l-.3245371-.1113515z"
                />
              </g>
              <path
                fill="#ea2e49"
                fillRule="nonzero"
                d="M14.4936649 8.7193017c-.3544349 0-.6426937.29661569-.6426937.66261516l-.0115902 2.97078244s.0011217.2071877-.1921725.2071877c-.1974068 0-.1919856-.2071877-.1919856-.2071877V8.06728684c0-.36580674-.28452-.64970207-.6391418-.64970207-.3549957 0-.6077362.28389533-.6077362.64970207v4.28521976s-.0216848.2095005-.2125488.2095005c-.1889945 0-.2033888-.2095005-.2033888-.2095005V7.35301931c0-.36561401-.2673217-.64334189-.6221304-.64334189-.3548088 0-.6243737.27772788-.6243737.64334189v4.99948729s-.0097208.200442-.2140443.200442c-.2007717 0-.2017064-.200442-.2017064-.200442V8.63854668c0-.36580674-.2777902-.5951587-.63241204-.5951587-.35499571 0-.61465292.22935196-.61465292.5951587v5.42793212s-.03477051.2413014-.37032465-.1572699c-.8604767-1.0209053-1.30931541-1.2238529-1.30931541-1.2238529s-.81673316-.412448-1.17845865.3322713c-.26208741.5400371.01551588.5691397.44416525 1.2323331.37911075.5872567 1.57831954 2.1318168 1.57831954 2.1318168s1.42241305 2.0687933 3.34189488 2.0687933c0 0 3.7595149.1653647 3.7595149-3.6694387l-.0130857-5.39921494c.0001869-.36599947-.2873241-.66261516-.6421328-.66261516"
              />
            </g>
          </svg>
        </span>
        <span className="settings-notice-text">
          These are experimental features we provide on an &quot;as is&quot; basis for our tech savvy community to test. They
          may change, break or be removed at any time. By enabling them, you agree to use them at your own risk.
        </span>
      </div>
    </div>
  );
}

const LINKS = {
  Facebook: 'https://www.facebook.com/ledger',
  Twitter: 'https://twitter.com/Ledger',
  Github: 'https://github.com/LedgerHQ',
  'Terms of Use': 'https://www.ledger.com/legal/terms-of-use',
  'Privacy Policy': 'https://www.ledger.com/legal/privacy-policy',
  'Ledger Support': 'https://support.ledger.com',
  'Ledger Academy': 'https://www.ledger.com/academy',
  'Ledger Status': 'https://status.ledger.com',
};

function openExternal(url) {
  if (url) window.open(url, '_blank', 'noreferrer');
}

function DetailsBody({ versions, devMode }) {
  if (!versions) return <div className="w-busy"><Spinner /> Reading build information…</div>;
  const rows = [
    ['Application', versions.app],
    ['Electron', versions.electron],
    ['Chromium', versions.chrome],
    ['Node', versions.node],
    ['V8', versions.v8],
    ['Platform', `${versions.platform} ${versions.arch}`],
    ['Developer mode', devMode ? 'Enabled' : 'Disabled'],
  ];
  return (
    <div>
      {rows.map(([label, value]) => (
        <div className="w-kv" key={label}>
          <span>{label}</span>
          <span className="w-kv-value">{value}</span>
        </div>
      ))}
    </div>
  );
}

function ChoiceBody({ options, value, onPick }) {
  return (
    <div className="w-choice-list">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="w-manage-row w-choice-row"
          data-active={option.value === value || undefined}
          onClick={() => onPick(option.value)}
        >
          <span>{option.label}</span>
          {option.value === value ? <span className="w-choice-check">✓</span> : null}
        </button>
      ))}
    </div>
  );
}

function PasswordBody({ mode, onDone, onCancel }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [current, setCurrent] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (mode === 'enable') {
      if (first.length < 8) { setError('Use at least 8 characters.'); return; }
      if (first !== second) { setError('The passwords do not match.'); return; }
    }
    setBusy(true);
    try {
      if (mode === 'enable') {
        const result = await window.api.appLock.set(first);
        if (!result?.ok) throw new Error(result?.error || 'The password could not be saved.');
      } else {
        const result = await window.api.appLock.clear(current);
        if (!result?.ok) throw new Error(result?.error || 'That password is not correct.');
      }
      onDone();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {mode === 'enable' ? (
        <>
          <p className="w-copy">The password is required every time Ledger Wallet opens on this computer.</p>
          <Field label="New password">
            <input className="w-input" type="password" autoComplete="new-password" value={first} onChange={(event) => setFirst(event.target.value)} />
          </Field>
          <Field label="Confirm password">
            <input className="w-input" type="password" autoComplete="new-password" value={second} onChange={(event) => setSecond(event.target.value)} />
          </Field>
        </>
      ) : (
        <>
          <p className="w-copy">Enter the current password to turn the lock off.</p>
          <Field label="Password">
            <input className="w-input" type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
          </Field>
        </>
      )}
      {error ? <div className="w-error">{error}</div> : null}
      <div className="w-stack">
        <Button type="submit" disabled={busy || (mode === 'enable' ? !first : !current)}>
          {busy ? <Spinner /> : (mode === 'enable' ? 'Enable password lock' : 'Turn off password lock')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function AssetBody({ ticker, wallet }) {
  useSettings();
  const hidden = isHiddenToken(ticker);
  const accounts = wallet.accounts.filter((account) => account.ticker === ticker);
  const supported = wallet.supported.find((asset) => asset.ticker === ticker);
  return (
    <div>
      <div className="w-asset-head">
        <CoinIcon ticker={ticker} size={44} />
        <div>
          <div className="w-asset-title">{supported?.name || ticker}</div>
          <div className="w-asset-subtitle">{ticker} · {accounts.length} account{accounts.length === 1 ? '' : 's'}</div>
        </div>
      </div>
      <div className="w-kv"><span>Visibility</span><span className="w-kv-value">{hidden ? 'Hidden' : 'Visible'}</span></div>
      <p className="w-copy">
        {hidden
          ? 'This asset is hidden from the portfolio and account lists. You can restore it at any time.'
          : 'Hide this asset from the portfolio and account lists. Balances remain on the blockchain and the key is unaffected.'}
      </p>
      <div className="w-stack">
        <Button variant={hidden ? 'primary' : 'secondary'} onClick={() => toggleHiddenToken(ticker)}>
          {hidden ? 'Show asset' : 'Hide asset'}
        </Button>
      </div>
    </div>
  );
}

function HiddenTokensBody({ wallet }) {
  const { settings } = useSettings();
  const hidden = hiddenTokenSet();
  const assets = wallet.supported.length > 0 ? wallet.supported : [];
  return (
    <div>
      <p className="w-copy">Hidden assets stay out of the portfolio, account lists and search results. Nothing on the blockchain changes.</p>
      <div className="w-choice-list">
        {assets.map((asset) => {
          const isHidden = hidden.has(asset.ticker);
          return (
            <button
              key={asset.ticker}
              type="button"
              className="w-manage-row w-choice-row"
              onClick={() => toggleHiddenToken(asset.ticker)}
            >
              <span className="w-choice-asset"><CoinIcon ticker={asset.ticker} size={24} /> {asset.name}</span>
              <span className="w-choice-state">{isHidden ? 'Hidden' : 'Visible'}</span>
            </button>
          );
        })}
      </div>
      <p className="w-fineprint">{settings.hiddenTokens.length} hidden asset{settings.hiddenTokens.length === 1 ? '' : 's'}.</p>
    </div>
  );
}

function SyncBody({ onClose }) {
  const { settings } = useSettings();
  const [busy, setBusy] = useState(false);
  const enabled = Boolean(settings.syncEnabled);
  const last = settings.syncAt ? new Date(settings.syncAt).toLocaleString(regionLocale()) : 'Never';

  const toggle = (value) => setSettings({ syncEnabled: value });
  const syncNow = () => {
    setBusy(true);
    window.setTimeout(() => {
      setSettings({ syncAt: Date.now() });
      setBusy(false);
    }, 500);
  };

  return (
    <div>
      <div className="w-kv"><span>Ledger Sync</span><span className="w-kv-value">{enabled ? 'Enabled' : 'Disabled'}</span></div>
      <div className="w-kv"><span>Last sync</span><span className="w-kv-value">{last}</span></div>
      <p className="w-copy">
        Sync keeps account names and portfolio totals consistent between this computer and your other Ledger Wallet
        installations. Keys and recovery phrases are never part of a sync.
      </p>
      <label className="w-check">
        <input type="checkbox" checked={enabled} onChange={(event) => toggle(event.target.checked)} />
        <span>Sync this wallet</span>
      </label>
      <div className="w-stack">
        <Button onClick={syncNow} disabled={!enabled || busy}>{busy ? <Spinner /> : 'Sync now'}</Button>
        <Button variant="secondary" onClick={() => setSettings({ syncEnabled: false, syncAt: 0 })}>Delete sync data</Button>
        <Button variant="ghost" onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}

function ResetBody({ onClose }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setBusy(true);
    setError('');
    try {
      const ok = await window.api.resetApp();
      if (!ok) throw new Error('The data could not be erased. Close other instances and try again.');
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="w-copy">
        This removes the encrypted wallet vault, account lists, transaction history, password lock and settings from
        this computer. The blockchain is untouched. Without your recovery phrase the wallet cannot be restored.
      </p>
      <Field label="Type RESET to confirm">
        <input
          className="w-input"
          type="text"
          value={text}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {error ? <div className="w-error">{error}</div> : null}
      <div className="w-stack">
        <Button variant="danger" onClick={reset} disabled={text !== 'RESET' || busy}>
          {busy ? <Spinner /> : 'Reset Ledger Wallet'}
        </Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </div>
  );
}

function ConfigBody({ mode, onClose }) {
  const { settings } = useSettings();
  const initial = mode === 'gapLimit'
    ? settings.gapLimitValue
    : mode === 'priorityGate'
      ? settings.priorityGateValue
      : mode === 'baseMultiplier'
        ? settings.baseMultiplierValue
        : settings.myLedgerProvider;
  const [value, setValueState] = useState(initial);
  const [error, setError] = useState('');

  const save = () => {
    setError('');
    if (mode === 'gapLimit') {
      const number = Number(value);
      if (!Number.isInteger(number) || number < 1 || number > 1000) { setError('Use a whole number between 1 and 1000.'); return; }
      setSettings({ gapLimitValue: String(number) });
    } else if (mode === 'priorityGate') {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0 || number > 100) { setError('Use a percentage between 0 and 100.'); return; }
      setSettings({ priorityGateValue: String(number) });
    } else if (mode === 'baseMultiplier') {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 1 || number > 10) { setError('Use a multiplier between 1 and 10.'); return; }
      setSettings({ baseMultiplierValue: String(number) });
    } else {
      if (!/^https?:\/\//.test(value.trim())) { setError('Enter an https endpoint.'); return; }
      setSettings({ myLedgerProvider: value.trim() });
    }
    setToggle(mode, true);
    onClose();
  };

  const labels = {
    gapLimit: ['Gap limit', 'Number of unused addresses scanned while looking for accounts.'],
    priorityGate: ['Minimum priority fee', 'Percentage of the estimated priority fee a transaction may use.'],
    baseMultiplier: ['Base fee multiplier', 'Multiplier applied to the base fee when composing maxFeePerGas.'],
    provider: ['My Ledger provider', 'Application catalogue endpoint used by device setup.'],
  };
  const [label, hint] = labels[mode];

  return (
    <div>
      <p className="w-copy">{hint}</p>
      <Field label={label}>
        <input
          className="w-input"
          type={mode === 'provider' ? 'url' : 'number'}
          value={value}
          spellCheck={false}
          onChange={(event) => setValueState(event.target.value)}
        />
      </Field>
      {error ? <div className="w-error">{error}</div> : null}
      <div className="w-stack">
        <Button onClick={save}>Save</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </div>
  );
}

export default function Settings({ tab = 'General' }) {
  const rows = TABLES[tab] ?? GENERAL;
  const wallet = useWallet();
  const { settings } = useSettings();
  const [modal, setModal] = useState(null);
  const [appLock, setAppLock] = useState({ enabled: false, loaded: false });
  const appLockRef = useRef(appLock);
  appLockRef.current = appLock;

  useEffect(() => {
    let alive = true;
    window.api?.appLock?.status?.().then((status) => {
      if (alive) setAppLock({ enabled: Boolean(status?.enabled), loaded: true });
    }).catch(() => {
      if (alive) setAppLock({ enabled: false, loaded: true });
    });
    return () => { alive = false; };
  }, []);

  const setSheet = (next) => setModal(next);

  const toggleValue = (row) => {
    if (row.control.derived === 'appLock') return appLock.enabled;
    return Boolean(settings.toggles[row.control.key]);
  };

  const onToggle = (row, value) => {
    const key = row.control.key;
    if (row.control.derived === 'appLock') {
      setModal({ title: value ? 'Turn on password lock' : 'Turn off password lock', body: null, password: value ? 'enable' : 'disable' });
      return;
    }
    if (value && ['gapLimit', 'provider', 'priorityGate', 'baseMultiplier'].includes(key)) {
      setModal({ title: row.title, body: <ConfigBody mode={key} onClose={() => setModal(null)} /> });
      return;
    }
    setToggle(key, value);
  };

  const valueFor = (row) => {
    switch (row.control.key) {
      case 'currency':
        return CURRENCIES.find((entry) => entry.code === settings.currency)?.label || 'US Dollar - USD';
      case 'language':
        return LANGUAGES.find((entry) => entry.code === settings.language)?.label || 'English';
      case 'region':
        return REGIONS.find((entry) => entry.code === settings.region)?.label || 'United States (English)';
      case 'theme':
        return THEMES.find((entry) => entry.code === settings.theme)?.label || 'Dark';
      case 'asset':
        return 'Select crypto asset';
      default:
        return '';
    }
  };

  const openChoices = (row) => {
    const key = row.control.key;
    if (key === 'asset') {
      const assets = wallet.supported.map((asset) => ({ value: asset.ticker, label: `${asset.name} · ${asset.ticker}` }));
      setModal({
        title: 'Crypto assets',
        options: assets,
        value: '',
        onPick: (ticker) => setModal({ title: 'Asset settings', body: <AssetBody ticker={ticker} wallet={wallet} /> }),
      });
      return;
    }
    const source = key === 'currency' ? CURRENCIES : key === 'language' ? LANGUAGES : key === 'region' ? REGIONS : THEMES;
    const options = key === 'currency'
      ? source.map((entry) => ({ value: entry.code, label: entry.label }))
      : key === 'language'
        ? source.map((entry) => ({ value: entry.code, label: entry.label }))
        : key === 'region'
          ? source.map((entry) => ({ value: entry.code, label: entry.label }))
          : source.map((entry) => ({ value: entry.code, label: entry.label }));
    setModal({
      title: row.title,
      options,
      value: settings[key],
      onPick: (value) => {
        setSheet(null);
        setSettings({ [key]: value });
      },
    });
  };

  const showDetails = async () => {
    setModal({ title: 'Version details', body: <DetailsBody versions={null} devMode={settings.toggles.devMode} /> });
    const versions = await window.api?.versions?.().catch(() => null);
    setModal({ title: 'Version details', body: <DetailsBody versions={versions} devMode={settings.toggles.devMode} /> });
  };

  const clearCache = async () => {
    setModal({ title: 'Clear cache', body: <div className="w-busy"><Spinner /> Clearing…</div> });
    const ok = await window.api?.clearCache?.().catch(() => false);
    setModal({
      title: 'Clear cache',
      body: (
        <p className="w-copy">
          {ok
            ? 'The cache was cleared. Accounts and balances will resynchronise on the next refresh.'
            : 'The cache could not be cleared. Close other instances and try again.'}
        </p>
      ),
    });
  };

  const saveLogs = async () => {
    setModal({ title: 'Save logs', body: <div className="w-busy"><Spinner /> Writing…</div> });
    const file = await window.api?.saveLogs?.().catch(() => '');
    setModal({
      title: 'Save logs',
      body: (
        <p className="w-copy">
          {file
            ? <>Logs written to <span className="w-mono">{file}</span></>
            : 'The log file could not be written.'}
        </p>
      ),
    });
  };

  const troubleshoot = async () => {
    setModal({ title: 'Troubleshoot networking', body: <div className="w-busy"><Spinner /> Testing endpoints…</div> });
    let reachable = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch('https://api.coingecko.com/api/v3/ping', { signal: controller.signal });
      clearTimeout(timer);
      reachable = response.ok;
    } catch {
      reachable = false;
    }
    setModal({
      title: 'Troubleshoot networking',
      body: (
        <div>
          <div className="w-kv">
            <span>Market feed</span>
            <span className="w-kv-value">{reachable ? 'Reachable' : 'Unreachable'}</span>
          </div>
          <p className="w-copy" style={{ marginTop: 12 }}>
            {reachable
              ? 'Outbound HTTPS is working. A chain-specific provider may still be rate-limited; retry the account refresh in a minute.'
              : 'No outbound HTTPS. Check the system proxy, firewall and DNS before refreshing accounts.'}
          </p>
        </div>
      ),
    });
  };

  const runAction = (title) => {
    switch (title) {
      case 'Ledger Sync':
        setModal({ title: 'Ledger Sync', body: <SyncBody onClose={() => setModal(null)} /> });
        return;
      case 'Hidden tokens':
        setModal({ title: 'Hidden tokens', body: <HiddenTokensBody wallet={wallet} /> });
        return;
      case 'Version':
        showDetails();
        return;
      case 'Clear cache':
        clearCache();
        return;
      case 'Save logs':
        saveLogs();
        return;
      case 'Troubleshoot networking':
        troubleshoot();
        return;
      case 'Device setup':
        wallet.openSheet(wallet.hasWallet ? 'manage' : 'setup');
        return;
      case 'View user data':
        window.api?.openDataFolder?.();
        return;
      case 'Repair your Ledger device':
        openExternal('https://support.ledger.com');
        return;
      case 'Reset Ledger Wallet':
        setModal({ title: 'Reset Ledger Wallet', body: <ResetBody onClose={() => setModal(null)} /> });
        return;
      default:
        return;
    }
  };

  const closePassword = () => setModal(null);
  const passwordDone = () => {
    const enabled = modal?.password === 'enable';
    setAppLock({ enabled, loaded: true });
    setToggle('password', enabled);
    setModal(null);
  };

  const openExtra = (label) => {
    if (label === 'Privacy notice') {
      setModal({
        title: 'MEV Protection privacy notice',
        body: (
          <div>
            <p className="w-copy">
              When MEV Protection is on, Ethereum transactions are signed locally and relayed through a protected
              endpoint instead of the public mempool. The relay sees the signed transaction and your IP address. It
              does not see your recovery phrase or PIN, which never leave this device.
            </p>
            <p className="w-copy">
              Turning the setting off broadcasts through the configured public RPC, where pending transactions and
              sandwich attempts are visible to everyone.
            </p>
          </div>
        ),
      });
    }
  };

  return (
    <div className="settings-page">
      <button type="button" className="settings-back" onClick={() => navigate('home')}>
        <BackArrow />
        <span>Back</span>
      </button>

      <h1 className="settings-title">Settings</h1>

      <div className="settings-panel">
        <div className="settings-tabs">
          {TABS.map(({ label, hash }) => (
            <button
              key={label}
              type="button"
              className="settings-tab"
              data-active={label === tab || undefined}
              onClick={() => {
                if (window.location.hash !== hash) window.location.hash = hash;
              }}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="settings-body">
          {tab === 'Experimental features' ? <ShieldNotice /> : null}
          <div className="settings-rows">
            {rows.map((row) => (
              <Row key={row.title} row={row} onExtra={openExtra}>
                {row.control?.type === 'action' ? (
                  <Action label={row.control.label} onClick={() => runAction(row.title)} />
                ) : null}
                {row.control?.type === 'select' ? (
                  <Select
                    value={valueFor(row)}
                    muted={row.control.muted}
                    large={row.control.large}
                    onClick={() => openChoices(row)}
                  />
                ) : null}
                {row.control?.type === 'toggle' ? (
                  <Toggle on={toggleValue(row)} onChange={(value) => onToggle(row, value)} />
                ) : null}
                {row.control?.type === 'link' ? (
                  <button
                    type="button"
                    className="settings-link-button"
                    aria-label={row.title}
                    onClick={() => openExternal(LINKS[row.title])}
                  >
                    <ExternalLinkIcon />
                  </button>
                ) : null}
              </Row>
            ))}
          </div>
        </div>
      </div>

      {modal ? (
        <Sheet
          title={modal.title}
          onClose={() => setModal(null)}
          width={modal.password ? 420 : modal.options ? 420 : 460}
        >
          {modal.password ? (
            <PasswordBody mode={modal.password} onDone={passwordDone} onCancel={closePassword} />
          ) : modal.options ? (
            <ChoiceBody
              options={modal.options}
              value={modal.value}
              onPick={(value) => modal.onPick?.(value)}
            />
          ) : modal.body}
          {!modal.password && !modal.options ? (
            <div className="w-stack">
              <Button variant="secondary" onClick={() => setModal(null)}>Close</Button>
            </div>
          ) : null}
        </Sheet>
      ) : null}
    </div>
  );
}
