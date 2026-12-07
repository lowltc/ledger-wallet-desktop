// Thin envelope over the preload bridge. Every call resolves to data or throws
// with the message the service produced, so screens never unwrap IPC shapes.

const bridge = () => {
  if (!window.api?.wallet) throw new Error('Wallet bridge is unavailable.');
  return window.api.wallet;
};

async function call(method, ...args) {
  const result = await bridge()[method](...args);
  if (!result || result.ok !== true) throw new Error(result?.error || 'Wallet request failed.');
  return result.data;
}

export const walletApi = {
  status: () => call('status'),
  create: (pin) => call('create', pin),
  restore: (mnemonic, pin) => call('restore', mnemonic, pin),
  confirmBackup: () => call('confirmBackup'),
  unlock: async (pin) => {
    const result = await bridge().unlock(pin);
    if (result?.ok) return result;
    const reason = result?.reason === 'locked' ? 'locked' : 'pin';
    return { ok: false, reason, attemptsLeft: result?.attemptsLeft };
  },
  lock: () => call('lock'),
  backup: (pin) => bridge().backup(pin),
  changePin: (oldPin, newPin) => call('changePin', oldPin, newPin),
  wipe: (pin) => call('wipe', pin),
  accounts: () => call('accounts'),
  addAccount: (ticker, name) => call('addAccount', ticker, name),
  removeAccount: (id) => call('removeAccount', id),
  renameAccount: (id, name) => call('renameAccount', id, name),
  addFunds: (id, amount) => call('addFunds', id, amount),
  clearFunds: (id) => call('clearFunds', id),
  refresh: (id) => call('refresh', id),
  history: (id) => call('history', id),
  estimate: (payload) => call('estimate', payload),
  send: (payload) => call('send', payload),
  supported: () => call('supported'),
  setAutoLock: (minutes) => call('setAutoLock', minutes),
  onEvent: (listener) => window.api.wallet.onEvent(listener),
};
