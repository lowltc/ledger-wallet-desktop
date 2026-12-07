// Public wallet state. No key material lives here: accounts, addresses, cached
// balances and the local tail of each history are public data, and the whole
// file is rebuilt from the seed if it is lost.

const fs = require('node:fs');
const path = require('node:path');

const VERSION = 1;

// Local top-ups are tagged in the history so a reset can remove exactly the rows
// they created and nothing the network reported.
const FUND_PREFIX = 'local-fund:';

function blank() {
  return {
    v: VERSION,
    createdAt: new Date().toISOString(),
    backedUp: false,
    accounts: [],
    balances: {},
    credits: {},
    txs: {},
    settings: { autoLockMinutes: 5, currency: 'USD' },
  };
}

class WalletState {
  constructor(directory) {
    this.file = path.join(directory, 'wallet-state.json');
    this.data = this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!raw || raw.v !== VERSION || !Array.isArray(raw.accounts)) return blank();
      return {
        ...blank(),
        ...raw,
        balances: raw.balances && typeof raw.balances === 'object' ? raw.balances : {},
        credits: raw.credits && typeof raw.credits === 'object' ? raw.credits : {},
        txs: raw.txs && typeof raw.txs === 'object' ? raw.txs : {},
        settings: { ...blank().settings, ...(raw.settings || {}) },
      };
    } catch {
      return blank();
    }
  }

  save() {
    const temporary = `${this.file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(this.data), 'utf8');
    fs.renameSync(temporary, this.file);
  }

  reset() {
    this.data = blank();
    this.save();
  }

  destroy() {
    try {
      fs.unlinkSync(this.file);
    } catch {
      /* already gone */
    }
    this.data = blank();
  }

  get accounts() {
    return this.data.accounts;
  }

  account(id) {
    return this.data.accounts.find((entry) => entry.id === id) || null;
  }

  nextIndex(ticker) {
    const used = this.data.accounts
      .filter((entry) => entry.ticker === ticker)
      .map((entry) => entry.index);
    let index = 0;
    while (used.includes(index)) index += 1;
    return index;
  }

  addAccount(account) {
    this.data.accounts.push(account);
    this.save();
  }

  removeAccount(id) {
    this.data.accounts = this.data.accounts.filter((entry) => entry.id !== id);
    delete this.data.balances[id];
    delete this.data.credits[id];
    delete this.data.txs[id];
    this.save();
  }

  renameAccount(id, name) {
    const account = this.account(id);
    if (!account) return false;
    account.name = name;
    this.save();
    return true;
  }

  setBalance(id, balance) {
    this.data.balances[id] = { ...balance, updatedAt: Date.now() };
    this.save();
  }

  setHistory(id, rows) {
    this.data.txs[id] = rows;
    this.save();
  }

  addLocalTx(id, row) {
    this.data.txs[id] = [row, ...(this.data.txs[id] || []).filter((entry) => entry.txid !== row.txid)].slice(0, 200);
    this.save();
  }

  // Credit and its history rows land in one write, so the list and the balance
  // can never disagree after a crash.
  recordFunding(id, credit, rows) {
    if (credit && credit !== '0') this.data.credits[id] = credit;
    else delete this.data.credits[id];
    const batch = Array.isArray(rows) ? rows : [rows];
    const ids = new Set(batch.map((row) => row.txid));
    this.data.txs[id] = [
      ...batch,
      ...(this.data.txs[id] || []).filter((entry) => !ids.has(entry.txid)),
    ].slice(0, 200);
    this.save();
  }

  clearFunding(id) {
    delete this.data.credits[id];
    this.data.txs[id] = (this.data.txs[id] || []).filter(
      (entry) => !String(entry.txid || '').startsWith(FUND_PREFIX),
    );
    this.save();
  }
}

module.exports = { WalletState, VERSION, FUND_PREFIX };
