// Encrypted seed vault. The mnemonic never touches the wallet state file: it is
// sealed with a key derived from the PIN and only opened for a signing session.
//
// scrypt (N=2^15, r=8, p=1) stretches the PIN; AES-256-GCM authenticates the
// ciphertext, so a wrong PIN fails as a tag mismatch and the file itself carries
// the attempt counter, which survives a restart.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const VERSION = 1;
const KDF = { N: 32768, r: 8, p: 1, keyLen: 32, maxmem: 128 * 1024 * 1024 };
const AAD = Buffer.from('ledger-wallet-vault-v1');
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

function scryptKey(pin, salt) {
  return crypto.scryptSync(String(pin), salt, KDF.keyLen, {
    N: KDF.N,
    r: KDF.r,
    p: KDF.p,
    maxmem: KDF.maxmem,
  });
}

function seal(mnemonic, pin) {
  const salt = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const key = scryptKey(pin, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(String(mnemonic), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  key.fill(0);
  return {
    v: VERSION,
    kdf: { algo: 'scrypt', ...KDF, salt: salt.toString('hex') },
    cipher: { algo: 'aes-256-gcm', iv: iv.toString('hex'), tag: tag.toString('hex'), data: data.toString('hex') },
    attempts: 0,
    lockedUntil: 0,
    createdAt: new Date().toISOString(),
  };
}

function open(vault, pin) {
  const salt = Buffer.from(vault.kdf.salt, 'hex');
  const key = scryptKey(pin, salt);
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(vault.cipher.iv, 'hex'));
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(vault.cipher.tag, 'hex'));
    const clear = Buffer.concat([decipher.update(Buffer.from(vault.cipher.data, 'hex')), decipher.final()]);
    return clear.toString('utf8');
  } finally {
    key.fill(0);
  }
}

function readFile(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!raw || raw.v !== VERSION || !raw.cipher || !raw.kdf) return null;
    return raw;
  } catch {
    return null;
  }
}

function writeFile(file, vault) {
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(vault), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporary, file);
}

function removeFile(file) {
  try {
    fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}

class Vault {
  constructor(directory) {
    this.file = path.join(directory, 'wallet-vault.json');
    this.directory = directory;
  }

  exists() {
    return readFile(this.file) !== null;
  }

  create(mnemonic, pin) {
    writeFile(this.file, seal(mnemonic, pin));
  }

  // Returns { ok, mnemonic } or { ok:false, reason }. Attempts are persisted so
  // closing the app does not clear the lockout.
  unlock(pin) {
    const vault = readFile(this.file);
    if (!vault) return { ok: false, reason: 'missing' };
    const now = Date.now();
    if (vault.lockedUntil > now) {
      return { ok: false, reason: 'locked', retryAt: vault.lockedUntil };
    }
    try {
      const mnemonic = open(vault, pin);
      vault.attempts = 0;
      vault.lockedUntil = 0;
      writeFile(this.file, vault);
      return { ok: true, mnemonic };
    } catch {
      vault.attempts = (vault.attempts || 0) + 1;
      if (vault.attempts >= MAX_ATTEMPTS) {
        vault.lockedUntil = now + LOCKOUT_MS;
        vault.attempts = 0;
      }
      writeFile(this.file, vault);
      return {
        ok: false,
        reason: 'pin',
        attemptsLeft: Math.max(0, MAX_ATTEMPTS - (vault.attempts || 0)),
      };
    }
  }

  changePin(oldPin, newPin) {
    const vault = readFile(this.file);
    if (!vault) return { ok: false, reason: 'missing' };
    try {
      const mnemonic = open(vault, oldPin);
      writeFile(this.file, seal(mnemonic, newPin));
      return { ok: true };
    } catch {
      return { ok: false, reason: 'pin' };
    }
  }

  readMnemonic(pin) {
    const vault = readFile(this.file);
    if (!vault) return null;
    try {
      return open(vault, pin);
    } catch {
      return null;
    }
  }

  destroy() {
    return removeFile(this.file);
  }
}

module.exports = { Vault, MAX_ATTEMPTS, LOCKOUT_MS };
