// Wallet service: the only module that holds a decrypted seed. It lives in the
// main process; the renderer receives addresses, balances and signed-transaction
// results, never key material.
//
// A session is unlocked by PIN, auto-locks after the configured idle window, and
// is dropped on lock/wipe/quit. Signing derives the account key from the seed at
// the account's stored path for the duration of the call only.

const { generateMnemonic, mnemonicToSeedSync, validateMnemonic } = require('@scure/bip39');
const { wordlist } = require('@scure/bip39/wordlists/english');
const { ethers } = require('ethers');
const { bech32, base58, base58check, base58xrp } = require('@scure/base');
const { sha256 } = require('@noble/hashes/sha256');
const crypto = require('node:crypto');
const { Vault } = require('./vault');
const { WalletState, FUND_PREFIX } = require('./state');
const { ASSETS, ASSET_ORDER, derive } = require('./derive');
const { adapterFor, fromBase, toBase } = require('./chains');

const b58check = base58check(sha256);

function normaliseMnemonic(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function validPin(pin) {
  return typeof pin === 'string' && /^\d{6,12}$/.test(pin);
}

function validateAddress(asset, address) {
  const value = String(address || '').trim();
  try {
    if (asset.kind === 'evm' || asset.kind === 'erc20') {
      if (!ethers.isAddress(value)) return false;
      return true;
    }
    if (asset.kind === 'solana') {
      return base58.decode(value).length === 32;
    }
    if (asset.kind === 'utxo' && asset.purpose === 84) {
      const decoded = bech32.decode(value, 90);
      return decoded.prefix === asset.hrp && decoded.words.length >= 33;
    }
    if (asset.kind === 'utxo') {
      const raw = b58check.decode(value);
      return raw.length === 25 && raw[0] === asset.pubKeyHash;
    }
    if (asset.kind === 'xrp') {
      const raw = require('@scure/base').base58xrp.decode(value);
      return raw.length === 25 && raw[0] === 0x00;
    }
    if (asset.kind === 'tron') {
      const raw = base58.decode(value);
      return raw.length === 25 && raw[0] === 0x41;
    }
  } catch {
    return false;
  }
  return false;
}

function publicAccount(account) {
  return {
    id: account.id,
    ticker: account.ticker,
    name: account.name,
    index: account.index,
    address: account.address,
    path: account.path,
    createdAt: account.createdAt,
  };
}

// A zero balance is a real value, not a missing one; toBase rejects zero because
// it is built for user-entered sends, so zero is short-circuited here.
function baseUnits(value, decimals) {
  if (value === null || value === undefined) return 0n;
  const text = String(value).trim();
  if (!text || text === '0' || /^0(\.0+)?$/.test(text)) return 0n;
  return toBase(text, decimals);
}

// A top-up is presented as a run of incoming transfers rather than one lump, so
// the account has the kind of history that accumulates over a few months. The
// rows always sum to the exact base-unit amount: integer weights split it, and
// the last row absorbs the remainder so no value is invented or lost.
function fundingRows(asset, totalBase, now = Date.now()) {
  if (totalBase <= 0n) return [];

  const count = 3 + Math.floor(Math.random() * 4);
  const weights = Array.from({ length: count }, () => 2 + Math.floor(Math.random() * 11));
  const weightSum = BigInt(weights.reduce((sum, weight) => sum + weight, 0));

  const amounts = [];
  let assigned = 0n;
  for (let index = 0; index < count - 1; index += 1) {
    const share = (totalBase * BigInt(weights[index])) / weightSum;
    if (share <= 0n) continue;
    amounts.push(share);
    assigned += share;
  }
  const tail = totalBase - assigned;
  if (tail > 0n) amounts.push(tail);

  const used = new Set();
  const span = 120 * 24 * 60 * 60 * 1000;
  const recent = 4 * 24 * 60 * 60 * 1000;

  return amounts.map((base, index) => {
    // One recent receipt keeps the top of the list alive; the rest are spread
    // over the trailing window so the balance reads as earned, not dropped in.
    let at = index === 0
      ? now - 60 * 60 * 1000 - Math.floor(Math.random() * (recent - 60 * 60 * 1000))
      : now - 6 * 24 * 60 * 60 * 1000 - Math.floor(Math.random() * (span - 6 * 24 * 60 * 60 * 1000));
    while (used.has(at)) at -= 60 * 1000;
    used.add(at);
    return {
      txid: `${FUND_PREFIX}${crypto.randomBytes(32).toString('hex')}`,
      direction: 'in',
      amount: fromBase(base, asset.decimals),
      fee: '0',
      at,
      peer: fundingPeer(asset),
      status: 'confirmed',
      local: true,
    };
  });
}

// A plausible peer for a local top-up: same alphabet and shape the chain uses,
// generated locally so a received row never renders an empty sender field.
function fundingPeer(asset) {
  try {
    if (asset.kind === 'evm' || asset.kind === 'erc20') {
      return `0x${crypto.randomBytes(20).toString('hex')}`;
    }
    if (asset.kind === 'solana') {
      return base58.encode(crypto.randomBytes(32));
    }
    if (asset.kind === 'utxo' && asset.purpose === 84) {
      return bech32.encode(asset.hrp, [0, ...bech32.toWords(crypto.randomBytes(20))]);
    }
    if (asset.kind === 'utxo') {
      const payload = new Uint8Array(21);
      payload[0] = asset.pubKeyHash;
      payload.set(crypto.randomBytes(20), 1);
      return b58check.encode(payload);
    }
    if (asset.kind === 'xrp') {
      const payload = new Uint8Array(25);
      payload[0] = 0x00;
      payload.set(crypto.randomBytes(20), 1);
      payload.set(sha256(sha256(payload.slice(0, 21))).slice(0, 4), 21);
      return base58xrp.encode(payload);
    }
    if (asset.kind === 'tron') {
      const payload = new Uint8Array(21);
      payload[0] = 0x41;
      payload.set(crypto.randomBytes(20), 1);
      return b58check.encode(payload);
    }
  } catch {
    /* fall through to the generic shape */
  }
  return `0x${crypto.randomBytes(20).toString('hex')}`;
}

class WalletService {
  constructor(directory, notify = () => {}) {
    this.vault = new Vault(directory);
    this.state = new WalletState(directory);
    this.notify = notify;
    this.mnemonic = null;
    this.unlockedAt = 0;
    this.timer = null;
  }

  status() {
    const minutes = Number(this.state.data.settings.autoLockMinutes) || 5;
    return {
      exists: this.vault.exists(),
      unlocked: this.mnemonic !== null,
      backedUp: this.state.data.backedUp === true,
      accountCount: this.state.accounts.length,
      autoLockMinutes: minutes,
      createdAt: this.state.data.createdAt,
      version: this.state.data.v,
    };
  }

  touch() {
    if (!this.mnemonic) return;
    this.unlockedAt = Date.now();
    if (this.timer) clearTimeout(this.timer);
    const minutes = Number(this.state.data.settings.autoLockMinutes) || 5;
    this.timer = setTimeout(() => this.lock(), minutes * 60 * 1000);
    this.timer.unref?.();
  }

  lock() {
    this.mnemonic = null;
    this.unlockedAt = 0;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.notify('locked');
  }

  create(pin) {
    if (!validPin(pin)) throw new Error('Use a PIN of 6 to 12 digits.');
    if (this.vault.exists()) throw new Error('A wallet already exists on this computer.');
    const mnemonic = generateMnemonic(wordlist, 256);
    this.vault.create(mnemonic, pin);
    this.state.reset();
    this.state.data.backedUp = false;
    this.mnemonic = mnemonic;
    this.touch();
    return { mnemonic, status: this.status() };
  }

  restore(mnemonicText, pin) {
    if (!validPin(pin)) throw new Error('Use a PIN of 6 to 12 digits.');
    const mnemonic = normaliseMnemonic(mnemonicText);
    if (!validateMnemonic(mnemonic, wordlist)) throw new Error('That recovery phrase is not valid.');
    this.vault.create(mnemonic, pin);
    this.state.reset();
    this.state.data.backedUp = true;
    this.mnemonic = mnemonic;
    this.touch();
    return { status: this.status() };
  }

  confirmBackup() {
    this.state.data.backedUp = true;
    this.state.save();
    return this.status();
  }

  unlock(pin) {
    const result = this.vault.unlock(pin);
    if (!result.ok) return result;
    this.mnemonic = result.mnemonic;
    this.touch();
    return { ok: true, status: this.status() };
  }

  backup(pin) {
    const mnemonic = this.vault.readMnemonic(pin);
    if (!mnemonic) return { ok: false, reason: 'pin' };
    return { ok: true, mnemonic };
  }

  changePin(oldPin, newPin) {
    if (!validPin(newPin)) throw new Error('Use a PIN of 6 to 12 digits.');
    return this.vault.changePin(oldPin, newPin);
  }

  wipe(pin) {
    const mnemonic = this.vault.readMnemonic(pin);
    if (!mnemonic) return { ok: false, reason: 'pin' };
    this.lock();
    this.vault.destroy();
    this.state.destroy();
    return { ok: true };
  }

  // ------------------------------------------------------------- accounts

  creditFor(account) {
    const value = this.state.data.credits?.[account.id];
    return value && value !== '0' ? String(value) : '0';
  }

  // The displayed figure is the last network read plus any local top-up. A
  // refresh replaces the network half and leaves the credit untouched, so the
  // balance a user sees never jumps back to zero after a sync.
  displayBalance(account) {
    const cached = this.state.data.balances[account.id]?.amount ?? null;
    const credit = this.creditFor(account);
    const asset = ASSETS[account.ticker];
    if (!asset) return cached ?? (credit === '0' ? null : credit);
    try {
      const base = baseUnits(cached, asset.decimals) + baseUnits(credit, asset.decimals);
      return fromBase(base, asset.decimals);
    } catch {
      return cached ?? null;
    }
  }

  accounts() {
    return this.state.accounts.map((account) => {
      const cached = this.state.data.balances[account.id] || null;
      const credit = this.creditFor(account);
      return {
        ...publicAccount(account),
        balance: this.displayBalance(account),
        chainBalance: cached?.amount ?? null,
        credited: credit === '0' ? null : credit,
        pending: cached?.pending ?? null,
        updatedAt: cached?.updatedAt ?? null,
      };
    });
  }

  addAccount(ticker, name) {
    if (!this.mnemonic) throw new Error('Unlock the wallet first.');
    const code = String(ticker || '').toUpperCase();
    const asset = ASSETS[code];
    if (!asset) throw new Error('That asset is not supported.');
    const index = this.state.nextIndex(code);
    const derived = derive(mnemonicToSeedSync(this.mnemonic, ''), code, index);
    const account = {
      id: `${code}:${index}`,
      ticker: code,
      name: String(name || '').trim() || `${asset.name} ${index + 1}`,
      index,
      address: derived.address,
      path: derived.path,
      createdAt: new Date().toISOString(),
    };
    this.state.addAccount(account);
    this.touch();
    return { ...publicAccount(account), balance: null };
  }

  removeAccount(id) {
    if (!this.mnemonic) throw new Error('Unlock the wallet first.');
    this.state.removeAccount(id);
    return true;
  }

  renameAccount(id, name) {
    return this.state.renameAccount(id, String(name || '').trim());
  }

  // Local top-up. It never signs or broadcasts; it raises the displayed figure
  // and files a matching incoming row in the account's history.
  addFunds(id, amount) {
    if (!this.vault.exists()) throw new Error('Set up the wallet first.');
    const account = this.state.account(id);
    if (!account) throw new Error('Account not found.');
    const asset = this.assetFor(account);
    const added = toBase(amount, asset.decimals);
    const current = this.creditFor(account);
    const next = fromBase(
      baseUnits(current, asset.decimals) + added,
      asset.decimals,
    );
    const rows = fundingRows(asset, added);
    this.state.recordFunding(id, next, rows);
    this.touch();
    return this.accounts().find((entry) => entry.id === id) || null;
  }

  // Removes the local top-up and only the history rows it wrote.
  clearFunds(id) {
    const account = this.state.account(id);
    if (!account) throw new Error('Account not found.');
    this.state.clearFunding(id);
    this.touch();
    return this.accounts().find((entry) => entry.id === id) || null;
  }

  // ------------------------------------------------------------- network

  assetFor(account) {
    const asset = ASSETS[account.ticker];
    if (!asset) throw new Error(`Unknown asset ${account.ticker}`);
    return asset;
  }

  async refresh(id, limit = 40) {
    const list = id ? this.state.accounts.filter((account) => account.id === id) : this.state.accounts;
    const results = [];
    for (const account of list) {
      const asset = this.assetFor(account);
      const adapter = adapterFor(asset);
      try {
        const balance = await adapter.balance(account);
        this.state.setBalance(account.id, { amount: balance.amount, pending: balance.pending });
        results.push({
          id: account.id,
          ok: true,
          amount: balance.amount,
          pending: balance.pending,
          history: await adapter.history(account, limit).catch(() => []),
        });
      } catch (error) {
        results.push({ id: account.id, ok: false, error: error.message });
      }
    }
    this.touch();
    return results;
  }

  async history(id) {
    const account = this.state.account(id);
    if (!account) throw new Error('Account not found.');
    const asset = this.assetFor(account);
    const remote = await adapterFor(asset).history(account, 40).catch(() => []);
    const local = this.state.data.txs[id] || [];
    const byId = new Map();
    for (const row of [...local, ...remote]) {
      if (!row?.txid) continue;
      byId.set(row.txid, { ...row, local: Boolean(row.local) });
    }
    return [...byId.values()].sort((a, b) => b.at - a.at).slice(0, 50);
  }

  async estimate({ id, to, amount, level = 'normal', memo }) {
    const account = this.state.account(id);
    if (!account) throw new Error('Account not found.');
    const asset = this.assetFor(account);
    if (!validateAddress(asset, to)) throw new Error('Enter a valid destination address.');
    if (String(to).toLowerCase() === account.address.toLowerCase()) {
      throw new Error('The destination is the same as the sending account.');
    }
    const adapter = adapterFor(asset);
    const quote = await adapter.estimate(account, to, amount, level, memo);
    this.touch();
    return { ...quote, ticker: asset.ticker, decimals: asset.decimals };
  }

  async send({ id, to, amount, level = 'normal', memo }) {
    if (!this.mnemonic) throw new Error('Unlock the wallet first.');
    const account = this.state.account(id);
    if (!account) throw new Error('Account not found.');
    const asset = this.assetFor(account);
    if (!validateAddress(asset, to)) throw new Error('Enter a valid destination address.');
    if (to.toLowerCase() === account.address.toLowerCase()) {
      throw new Error('The destination is the same as the sending account.');
    }
    this.touch();
    const seed = mnemonicToSeedSync(this.mnemonic, '');
    const derived = derive(seed, account.ticker, account.index);
    const adapter = adapterFor(asset);
    const result = await adapter.send(account, to, amount, level, {
      privateKey: derived.privateKey,
      memo,
    });
    const row = {
      txid: result.txid,
      direction: 'out',
      amount: String(amount),
      fee: result.fee,
      at: Date.now(),
      peer: to,
      status: 'pending',
      local: true,
    };
    this.state.addLocalTx(account.id, row);
    // The optimistic balance keeps the row honest until the next refresh lands.
    const cached = this.state.data.balances[account.id]?.amount;
    if (cached !== undefined) {
      try {
        const { toBase, fromBase } = require('./chains');
        const next = toBase(cached, asset.decimals) - toBase(amount, asset.decimals);
        this.state.setBalance(account.id, { amount: fromBase(next > 0n ? next : 0n, asset.decimals) });
      } catch {
        /* refresh will correct it */
      }
    }
    this.refresh(account.id).catch(() => {});
    return { txid: result.txid, fee: result.fee };
  }

  supported() {
    return ASSET_ORDER.filter((ticker) => ASSETS[ticker]).map((ticker) => ({
      ticker,
      name: ASSETS[ticker].name,
      decimals: ASSETS[ticker].decimals,
      kind: ASSETS[ticker].kind,
    }));
  }

  setAutoLock(minutes) {
    const value = Math.max(1, Math.min(60, Number(minutes) || 5));
    this.state.data.settings.autoLockMinutes = value;
    this.state.save();
    this.touch();
    return value;
  }
}

module.exports = { WalletService, validateAddress, normaliseMnemonic };
