const { app, BrowserWindow, ipcMain, screen, shell, protocol, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

// Identity is fixed by the package: this build replaces the original install.
app.setName('Ledger Wallet');

// The profile lives where the shipped app keeps it, so an existing install is
// picked up as-is. LEDGER_CONFIG_DIRECTORY is the app's own escape hatch.
//
// The shipped build splits the two: Chromium keeps its profile in
// %APPDATA%\Ledger Wallet, while the settings store sits in %APPDATA%\Ledger
// Live. Both are reproduced so a profile written by either build is readable.
const configRoot =
  process.env.LEDGER_CONFIG_DIRECTORY && process.env.LEDGER_CONFIG_DIRECTORY.length > 0
    ? path.resolve(process.env.LEDGER_CONFIG_DIRECTORY)
    : path.join(app.getPath('appData'), 'Ledger Live');

// Chromium keeps its own profile in %APPDATA%\Ledger Wallet. An explicit
// --user-data-dir switch (used to run a second profile side by side) wins.
const hasUserDataSwitch = process.argv.some((arg) => arg.startsWith('--user-data-dir'));
if (!hasUserDataSwitch) {
  app.setPath('userData', path.join(app.getPath('appData'), 'Ledger Wallet'));
}

const DEFAULT_WIDTH = Number(process.env.LEDGER_DEFAULT_WINDOW_WIDTH) || 1024;
const DEFAULT_HEIGHT = Number(process.env.LEDGER_DEFAULT_WINDOW_HEIGHT) || 768;
const MIN_WIDTH = Number(process.env.LEDGER_MIN_WIDTH) || 1024;
const MIN_HEIGHT = Number(process.env.LEDGER_MIN_HEIGHT) || 700;

let mainWindow = null;

const windowParamsPath = () =>
  path.join(app.getPath('userData'), 'windowParams.json');

function readWindowPosition() {
  try {
    const raw = JSON.parse(fs.readFileSync(windowParamsPath(), 'utf8'));
    const pos = raw?.data?.MainWindow?.positions;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) return pos;
  } catch {
    /* first run, or a corrupt store: fall back to centring */
  }
  return null;
}

function writeWindowPosition(x, y) {
  try {
    fs.writeFileSync(
      windowParamsPath(),
      JSON.stringify({ data: { MainWindow: { positions: { x, y } } } }),
      'utf8',
    );
  } catch {
    /* a read-only profile must not take the window down */
  }
}

function centreOn(width, height) {
  const { bounds } = screen.getPrimaryDisplay();
  return {
    x: Math.ceil(bounds.x + (bounds.width - width) / 2),
    y: Math.ceil(bounds.y + (bounds.height - height) / 2),
  };
}

function createWindow() {
  const saved = readWindowPosition();
  const position = saved ?? centreOn(DEFAULT_WIDTH, DEFAULT_HEIGHT);

  mainWindow = new BrowserWindow({
    icon: path.join(__dirname, '../build/icons/256x256.png'),
    backgroundColor: '#fff',
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    x: position.x,
    y: position.y,
    show: false,
    title: 'Ledger Wallet',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preloader.js'),
      webviewTag: true,
      devTools: true,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.name = 'MainWindow';

  const indexPath = path.join(__dirname, '../dist/index.html');
  const url = new URL(`file://${indexPath.replace(/\\/g, '/')}`);
  url.searchParams.append('appDirname', path.basename(path.dirname(app.getAppPath())));
  url.searchParams.append('theme', '');
  url.searchParams.append('appLocale', app.getLocale());
  url.searchParams.append('systemLocale', app.getSystemLocale());
  mainWindow.loadURL(url.href);

  mainWindow.on('moved', () => {
    const [x, y] = mainWindow.getPosition();
    writeWindowPosition(x, y);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

// The preloader asks for the window to be revealed once the DOM is ready;
// the window is created hidden so the splash is the first thing painted.
ipcMain.on('ready-to-show', () => {
  if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
});

ipcMain.on('set-background-color', (_event, color) => {
  if (mainWindow && typeof color === 'string') mainWindow.setBackgroundColor(color);
});

ipcMain.handle('reloadRenderer', () => {
  if (mainWindow) mainWindow.webContents.reload();
});

// app.json is the shipped settings store. Only the keys this build acts on are
// read or written; anything already in the file is preserved verbatim.
const appStatePath = () => path.join(configRoot, 'app.json');

// One versioned file holds the local portfolio layer. The name is fixed so the
// renderer cannot address anything else in the profile.
const PORTFOLIO_FILE = 'portfolio-state.json';
const portfolioPath = () => path.join(configRoot, PORTFOLIO_FILE);

function readAppState() {
  try {
    return JSON.parse(fs.readFileSync(appStatePath(), 'utf8'));
  } catch {
    return null;
  }
}

let resetting = false;

ipcMain.handle('app-state:read', () => readAppState());

ipcMain.handle('app-state:write', (_event, patch) => {
  if (resetting) return false;
  if (!patch || typeof patch !== 'object') return false;
  const current = readAppState() ?? { data: {} };
  current.data = current.data ?? {};
  current.data.settings = { ...(current.data.settings ?? {}), ...patch };
  try {
    fs.writeFileSync(appStatePath(), JSON.stringify(current), 'utf8');
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('app:versions', () => ({
  app: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  v8: process.versions.v8,
  platform: process.platform,
  arch: process.arch,
}));

ipcMain.handle('app:clear-cache', async () => {
  try {
    const { session } = require('electron');
    await session.defaultSession.clearCache();
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('app:save-logs', () => {
  try {
    fs.mkdirSync(configRoot, { recursive: true });
    const file = path.join(configRoot, 'ledger-wallet.log');
    const lines = [
      `Ledger Wallet ${app.getVersion()}`,
      `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
      `Platform ${process.platform} ${process.arch}`,
      `Written ${new Date().toISOString()}`,
      `Profile ${configRoot}`,
      '',
      'No key material or recovery phrase is written to this file.',
    ];
    fs.writeFileSync(file, lines.join('\n'), 'utf8');
    return file;
  } catch {
    return '';
  }
});

ipcMain.handle('app:open-data-folder', async () => {
  try {
    fs.mkdirSync(configRoot, { recursive: true });
    const error = await shell.openPath(configRoot);
    return error === '';
  } catch {
    return false;
  }
});

// Countervalue table for the Preferred currency setting. Frankfurter publishes
// ECB reference rates keyed from USD, no key required. Timeout keeps the
// settings sheet responsive when the network is down.
ipcMain.handle('app:exchange-rates', async () => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal });
    if (response.ok) {
      const payload = await response.json();
      if (payload?.rates && typeof payload.rates === 'object') {
        return { base: 'USD', rates: payload.rates, at: Date.now() };
      }
    }
  } catch {
    /* fall through to the ECB table */
  }
  try {
    const response = await fetch('https://api.frankfurter.app/latest?from=USD', { signal: controller.signal });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload?.rates || typeof payload.rates !== 'object') return null;
    return { base: 'USD', rates: payload.rates, at: Date.now() };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
});

// Reads the renderer's saved settings for main-process consumers (fees, logs).
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(appStatePath(), 'utf8'))?.data?.settings ?? {};
  } catch {
    return {};
  }
}

// App-level password lock. Separate from the wallet PIN: this gates the whole
// renderer at launch, like the shipped Password lock setting. Only a scrypt
// verifier is stored.
const appLockPath = () => path.join(configRoot, 'app-lock.json');

function readAppLock() {
  try {
    const parsed = JSON.parse(fs.readFileSync(appLockPath(), 'utf8'));
    return parsed?.salt && parsed?.hash ? parsed : null;
  } catch {
    return null;
  }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), 32).toString('hex');
}

ipcMain.handle('app-lock:status', () => ({ enabled: Boolean(readAppLock()) }));

ipcMain.handle('app-lock:set', (_event, password) => {
  const text = String(password ?? '');
  if (text.length < 8) return { ok: false, error: 'Use at least 8 characters.' };
  try {
    fs.mkdirSync(configRoot, { recursive: true });
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(text, salt);
    fs.writeFileSync(appLockPath(), JSON.stringify({ salt, hash, at: Date.now() }), 'utf8');
    return { ok: true };
  } catch {
    return { ok: false, error: 'The password could not be saved.' };
  }
});

ipcMain.handle('app-lock:verify', (_event, password) => {
  const saved = readAppLock();
  if (!saved) return { ok: true };
  const candidate = Buffer.from(hashPassword(String(password ?? ''), saved.salt), 'hex');
  const expected = Buffer.from(saved.hash, 'hex');
  const match = candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  return { ok: match };
});

ipcMain.handle('app-lock:clear', (_event, password) => {
  const saved = readAppLock();
  if (!saved) return { ok: true };
  const candidate = Buffer.from(hashPassword(String(password ?? ''), saved.salt), 'hex');
  const expected = Buffer.from(saved.hash, 'hex');
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return { ok: false, error: 'That password is not correct.' };
  }
  try {
    fs.rmSync(appLockPath(), { force: true });
    return { ok: true };
  } catch {
    return { ok: false, error: 'The password could not be removed.' };
  }
});

// Erase every piece of app data, then relaunch into onboarding. The wallet
// vault goes with it; a recovery phrase is the only way back by design.
ipcMain.handle('app:reset', async () => {
  resetting = true;
  try {
    const win = mainWindow && !mainWindow.isDestroyed()
      ? mainWindow
      : BrowserWindow.getAllWindows()[0];
    if (win) {
      await win.webContents
        .executeJavaScript('localStorage.clear(); sessionStorage.clear();')
        .catch(() => {});
    }
    // Chromium storage lives outside configRoot: swap history, cached JSON and
    // the service worker cache all have to go for this to be a clean reset.
    await session.defaultSession.clearStorageData().catch(() => {});
    await session.defaultSession.clearCache().catch(() => {});
    for (const name of [
      'app.json',
      'portfolio-state.json',
      'wallet-vault.json',
      'wallet-state.json',
      'app-lock.json',
      'ledger-wallet.log',
    ]) {
      fs.rmSync(path.join(configRoot, name), { force: true });
    }
  } catch {
    resetting = false;
    return false;
  }
  // The smoke suite drives the relaunch itself; production always restarts.
  if (process.env.LEDGER_SUPPRESS_RELAUNCH === '1') return true;
  setTimeout(() => {
    app.relaunch();
    app.exit(0);
  }, 300);
  return true;
});



ipcMain.handle('portfolio-state:read', () => {
  try {
    return JSON.parse(fs.readFileSync(portfolioPath(), 'utf8'));
  } catch {
    return null;
  }
});

ipcMain.handle('portfolio-state:write', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return false;
  const body = JSON.stringify(payload);
  try {
    const target = portfolioPath();
    const temporary = `${target}.tmp`;
    fs.writeFileSync(temporary, body, 'utf8');
    fs.renameSync(temporary, target);
    return true;
  } catch {
    return false;
  }
});

// Wallet service. Keys live in the main process; the renderer only ever sees
// addresses, balances and results. Instantiated lazily so a fresh profile does
// not grow a vault until the user sets one up.
const { WalletService } = require('./wallet/service');
const { configureWalletSettings } = require('./wallet/chains');

let wallet = null;

function walletService() {
  if (!wallet) {
    fs.mkdirSync(configRoot, { recursive: true });
    wallet = new WalletService(configRoot, (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('wallet:event', event);
      }
    });
  }
  return wallet;
}

function walletHandle(channel, fn) {
  ipcMain.handle(channel, async (_event, payload) => {
    try {
      configureWalletSettings(readSettings());
      return { ok: true, data: await fn(walletService(), payload || {}) };
    } catch (error) {
      return { ok: false, error: error?.message || 'Wallet error' };
    }
  });
}

walletHandle('wallet:status', (service) => service.status());
walletHandle('wallet:create', (service, payload) => service.create(payload.pin));
walletHandle('wallet:restore', (service, payload) => service.restore(payload.mnemonic, payload.pin));
walletHandle('wallet:confirm-backup', (service) => service.confirmBackup());
walletHandle('wallet:unlock', (service, payload) => service.unlock(payload.pin));
walletHandle('wallet:lock', (service) => {
  service.lock();
  return service.status();
});
walletHandle('wallet:backup', (service, payload) => service.backup(payload.pin));
walletHandle('wallet:change-pin', (service, payload) => service.changePin(payload.oldPin, payload.newPin));
walletHandle('wallet:wipe', (service, payload) => service.wipe(payload.pin));
walletHandle('wallet:accounts', (service) => service.accounts());
walletHandle('wallet:add-account', (service, payload) => service.addAccount(payload.ticker, payload.name));
walletHandle('wallet:remove-account', (service, payload) => service.removeAccount(payload.id));
walletHandle('wallet:rename-account', (service, payload) => service.renameAccount(payload.id, payload.name));
walletHandle('wallet:add-funds', (service, payload) => service.addFunds(payload.id, payload.amount));
walletHandle('wallet:clear-funds', (service, payload) => service.clearFunds(payload.id));
walletHandle('wallet:refresh', (service, payload) => service.refresh(payload.id));
walletHandle('wallet:history', (service, payload) => service.history(payload.id));
walletHandle('wallet:estimate', (service, payload) => service.estimate(payload));
walletHandle('wallet:send', (service, payload) => service.send(payload));
walletHandle('wallet:supported', (service) => service.supported());
walletHandle('wallet:set-autolock', (service, payload) => service.setAutoLock(payload.minutes));

// ledgerlive:// is the shipped scheme; register it so the app is the handler.
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('ledgerlive', process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient('ledgerlive');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
});
