// Splash teardown, byte-for-byte the behaviour of the shipped preloader:
//   1. 200 ms after DOMContentLoaded, tell the main process the window can be shown.
//   2. appLoaded() reveals #react-root, adds .fade-out to #loader-container,
//      and removes the node 500 ms later.
const { contextBridge, ipcRenderer } = require('electron');

const params = new URLSearchParams(window.location.search);

const themes = {
  dark: { background: { default: '#131214' } },
  light: { background: { default: '#F9F9F9' } },
};

const requestedTheme = params.get('theme');
const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
const themeName = requestedTheme && requestedTheme !== 'null'
  ? requestedTheme
  : (systemPrefersDark ? 'dark' : 'light');
const theme = themes[themeName] || themes.dark;

ipcRenderer.send('set-background-color', theme.background.default);

window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    ipcRenderer.send('ready-to-show', {});
  }, 200);
});

function appLoaded() {
  const root = document.getElementById('react-root');
  const loader = document.getElementById('loader-container');
  if (!root || !loader) return;
  root.style.visibility = 'visible';
  loader.classList.add('fade-out');
  setTimeout(() => loader.remove(), 500);
}

contextBridge.exposeInMainWorld('api', {
  appDirname: params.get('appDirname') || '',
  appLoaded,
  reloadRenderer: () => ipcRenderer.invoke('reloadRenderer'),
  readAppState: () => ipcRenderer.invoke('app-state:read'),
  writeAppState: (patch) => ipcRenderer.invoke('app-state:write', patch),
  versions: () => ipcRenderer.invoke('app:versions'),
  clearCache: () => ipcRenderer.invoke('app:clear-cache'),
  saveLogs: () => ipcRenderer.invoke('app:save-logs'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  exchangeRates: () => ipcRenderer.invoke('app:exchange-rates'),
  appLock: {
    status: () => ipcRenderer.invoke('app-lock:status'),
    set: (password) => ipcRenderer.invoke('app-lock:set', password),
    verify: (password) => ipcRenderer.invoke('app-lock:verify', password),
    clear: (password) => ipcRenderer.invoke('app-lock:clear', password),
  },
  resetApp: () => ipcRenderer.invoke('app:reset'),
  readPortfolio: () => ipcRenderer.invoke('portfolio-state:read'),
  writePortfolio: (payload) => ipcRenderer.invoke('portfolio-state:write', payload),
  wallet: {
    status: () => ipcRenderer.invoke('wallet:status'),
    create: (pin) => ipcRenderer.invoke('wallet:create', { pin }),
    restore: (mnemonic, pin) => ipcRenderer.invoke('wallet:restore', { mnemonic, pin }),
    confirmBackup: () => ipcRenderer.invoke('wallet:confirm-backup'),
    unlock: (pin) => ipcRenderer.invoke('wallet:unlock', { pin }),
    lock: () => ipcRenderer.invoke('wallet:lock'),
    backup: (pin) => ipcRenderer.invoke('wallet:backup', { pin }),
    changePin: (oldPin, newPin) => ipcRenderer.invoke('wallet:change-pin', { oldPin, newPin }),
    wipe: (pin) => ipcRenderer.invoke('wallet:wipe', { pin }),
    accounts: () => ipcRenderer.invoke('wallet:accounts'),
    addAccount: (ticker, name) => ipcRenderer.invoke('wallet:add-account', { ticker, name }),
    removeAccount: (id) => ipcRenderer.invoke('wallet:remove-account', { id }),
    renameAccount: (id, name) => ipcRenderer.invoke('wallet:rename-account', { id, name }),
    addFunds: (id, amount) => ipcRenderer.invoke('wallet:add-funds', { id, amount }),
    clearFunds: (id) => ipcRenderer.invoke('wallet:clear-funds', { id }),
    refresh: (id) => ipcRenderer.invoke('wallet:refresh', { id }),
    history: (id) => ipcRenderer.invoke('wallet:history', { id }),
    estimate: (payload) => ipcRenderer.invoke('wallet:estimate', payload),
    send: (payload) => ipcRenderer.invoke('wallet:send', payload),
    supported: () => ipcRenderer.invoke('wallet:supported'),
    setAutoLock: (minutes) => ipcRenderer.invoke('wallet:set-autolock', { minutes }),
    onEvent: (listener) => {
      const channel = (_event, payload) => listener(payload);
      ipcRenderer.on('wallet:event', channel);
      return () => ipcRenderer.removeListener('wallet:event', channel);
    },
  },
  platform: process.platform,
});
