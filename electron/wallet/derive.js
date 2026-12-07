// Key derivation and address encoding. Pure functions: the seed is passed in,
// nothing here reads the disk or the network. Every address this returns is
// derived from the BIP39 seed at the path named in ASSETS below, so restoring
// the same words always produces the same accounts.

const { mnemonicToSeedSync } = require('@scure/bip39');
const { HDKey } = require('@scure/bip32');
const { secp256k1 } = require('@noble/curves/secp256k1');
const { ed25519 } = require('@noble/curves/ed25519');
const { sha256 } = require('@noble/hashes/sha256');
const { sha512 } = require('@noble/hashes/sha512');
const { ripemd160 } = require('@noble/hashes/ripemd160');
const { keccak_256 } = require('@noble/hashes/sha3');
const { hmac } = require('@noble/hashes/hmac');
const { bech32, base58, base58check, base58xrp } = require('@scure/base');

// @scure/base exposes the factory; the coder is built once with sha256, which
// is the check used by Bitcoin-family and Ripple addresses alike.
const b58check = base58check(sha256);

const EVM_TOKENS = {
  USDT: {
    chain: 'ethereum',
    contract: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    name: 'Tether USD',
    coinType: 60,
    network: 'ERC20',
  },
  USDC: {
    chain: 'ethereum',
    contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    decimals: 6,
    name: 'USD Coin',
    coinType: 60,
    network: 'ERC20',
  },
};

// One row per wallet asset. coinType and purpose are the BIP44/84 constants the
// chain itself uses, not a house convention: a restored wallet on any other
// application lands on the same addresses.
const ASSETS = {
  BTC: {
    ticker: 'BTC',
    name: 'Bitcoin',
    kind: 'utxo',
    purpose: 84,
    coinType: 0,
    decimals: 8,
    network: 'bitcoin',
    hrp: 'bc',
    pubKeyHash: 0x00,
    scriptHash: 0x05,
    wif: 0x80,
    explorer: 'https://mempool.space',
    api: 'https://mempool.space/api',
    unit: 'sat',
  },
  LTC: {
    ticker: 'LTC',
    name: 'Litecoin',
    kind: 'utxo',
    purpose: 84,
    coinType: 2,
    decimals: 8,
    network: 'litecoin',
    hrp: 'ltc',
    pubKeyHash: 0x30,
    scriptHash: 0x32,
    wif: 0xb0,
    explorer: 'https://litecoinspace.org',
    api: 'https://litecoinspace.org/api',
    unit: 'lit',
  },
  DOGE: {
    ticker: 'DOGE',
    name: 'Dogecoin',
    kind: 'utxo',
    purpose: 44,
    coinType: 3,
    decimals: 8,
    network: 'dogecoin',
    hrp: null,
    pubKeyHash: 0x1e,
    scriptHash: 0x16,
    wif: 0x9e,
    explorer: 'https://dogechain.info',
    api: 'https://api.blockchair.com/dogecoin',
    unit: 'koinu',
  },
  ETH: {
    ticker: 'ETH',
    name: 'Ethereum',
    kind: 'evm',
    purpose: 44,
    coinType: 60,
    decimals: 18,
    chainId: 1,
    network: 'ethereum',
    rpc: 'https://ethereum-rpc.publicnode.com',
    explorer: 'https://etherscan.io',
    symbol: 'ETH',
  },
  BNB: {
    ticker: 'BNB',
    name: 'BNB Smart Chain',
    kind: 'evm',
    purpose: 44,
    coinType: 60,
    decimals: 18,
    chainId: 56,
    network: 'bsc',
    rpc: 'https://bsc-rpc.publicnode.com',
    explorer: 'https://bscscan.com',
    symbol: 'BNB',
  },
  AVAX: {
    ticker: 'AVAX',
    name: 'Avalanche C-Chain',
    kind: 'evm',
    purpose: 44,
    coinType: 9000,
    decimals: 18,
    chainId: 43114,
    network: 'avalanche',
    rpc: 'https://avalanche-c-chain-rpc.publicnode.com',
    explorer: 'https://snowtrace.io',
    symbol: 'AVAX',
  },
  SOL: {
    ticker: 'SOL',
    name: 'Solana',
    kind: 'solana',
    purpose: 44,
    coinType: 501,
    decimals: 9,
    network: 'solana',
    rpc: 'https://api.mainnet-beta.solana.com',
    explorer: 'https://solscan.io',
  },
  XRP: {
    ticker: 'XRP',
    name: 'XRP',
    kind: 'xrp',
    purpose: 44,
    coinType: 144,
    decimals: 6,
    network: 'xrp',
    rpc: 'https://xrplcluster.com',
    explorer: 'https://livenet.xrpl.org',
    addressVersion: 0x00,
  },
  TRX: {
    ticker: 'TRX',
    name: 'Tron',
    kind: 'tron',
    purpose: 44,
    coinType: 195,
    decimals: 6,
    network: 'tron',
    rpc: 'https://api.trongrid.io',
    explorer: 'https://tronscan.org',
    addressVersion: 0x41,
  },
  USDT: {
    ticker: 'USDT',
    name: 'Tether USD',
    kind: 'erc20',
    purpose: 44,
    coinType: 60,
    decimals: 6,
    chainId: 1,
    network: 'ethereum',
    rpc: 'https://ethereum-rpc.publicnode.com',
    explorer: 'https://etherscan.io',
    contract: EVM_TOKENS.USDT.contract,
    parent: 'ETH',
  },
  USDC: {
    ticker: 'USDC',
    name: 'USD Coin',
    kind: 'erc20',
    purpose: 44,
    coinType: 60,
    decimals: 6,
    chainId: 1,
    network: 'ethereum',
    rpc: 'https://ethereum-rpc.publicnode.com',
    explorer: 'https://etherscan.io',
    contract: EVM_TOKENS.USDC.contract,
    parent: 'ETH',
  },
};

// The order the wallet lists assets in. Accounts are created on demand; this is
// the pick list, not a portfolio.
const ASSET_ORDER = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'LTC', 'DOGE', 'AVAX', 'USDT', 'USDC', 'TRX'];

function hash160(bytes) {
  return ripemd160(sha256(bytes));
}

function compressed(priv) {
  return secp256k1.getPublicKey(priv, true);
}

function uncompressed(priv) {
  return secp256k1.getPublicKey(priv, false);
}

// BIP49/84 style account path plus a receive index. Accounts are the hardened
// account node; the address is the first external child.
function accountPath(asset, index) {
  return `m/${asset.purpose}'/${asset.coinType}'/${index}'`;
}

function addressPath(asset, index) {
  return `${accountPath(asset, index)}/0/0`;
}

// SLIP-0010 ed25519: hardened-only derivation over HMAC-SHA512. Solana and
// other ed25519 chains use this; secp256k1 chains go through @scure/bip32.
function ed25519Node(seed, path) {
  const segments = path
    .split('/')
    .slice(1)
    .map((part) => {
      if (!part.endsWith("'")) throw new Error(`ed25519 path must be hardened: ${path}`);
      return Number(part.slice(0, -1));
    });

  let I = hmac(sha512, new TextEncoder().encode('ed25519 seed'), seed);
  let key = I.slice(0, 32);
  let chainCode = I.slice(32);

  for (const segment of segments) {
    const data = new Uint8Array(1 + 32 + 4);
    data[0] = 0;
    data.set(key, 1);
    const index = segment + 0x80000000;
    data[33] = (index >>> 24) & 0xff;
    data[34] = (index >>> 16) & 0xff;
    data[35] = (index >>> 8) & 0xff;
    data[36] = index & 0xff;
    I = hmac(sha512, chainCode, data);
    key = I.slice(0, 32);
    chainCode = I.slice(32);
  }

  return { privateKey: key, chainCode };
}

function evmAddress(privateKey) {
  const pub = uncompressed(privateKey).slice(1);
  const hash = keccak_256(pub);
  const body = hash.slice(-20);
  return checksumEip55(body);
}

// EIP-55: uppercase a hex letter when its nibble in the keccak hash is >= 8.
function checksumEip55(bytes) {
  const lower = Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const hash = keccak_256(new TextEncoder().encode(lower));
  let out = '0x';
  for (let i = 0; i < lower.length; i += 1) {
    const char = lower[i];
    if (char >= '0' && char <= '9') {
      out += char;
      continue;
    }
    const nibble = (hash[i >> 1] >> (i % 2 === 0 ? 4 : 0)) & 0x0f;
    out += nibble >= 8 ? char.toUpperCase() : char;
  }
  return out;
}

function deriveUtxo(asset, seed, index) {
  const root = HDKey.fromMasterSeed(seed);
  const path = addressPath(asset, index);
  const node = root.derive(path);
  const pub = compressed(node.privateKey);
  const h160 = hash160(pub);
  let address;
  if (asset.purpose === 84) {
    address = bech32.encode(asset.hrp, [0, ...bech32.toWords(h160)]);
  } else {
    const payload = new Uint8Array(21);
    payload[0] = asset.pubKeyHash;
    payload.set(h160, 1);
    address = b58check.encode(payload);
  }
  return {
    address,
    path,
    publicKey: Buffer.from(pub).toString('hex'),
    privateKey: Buffer.from(node.privateKey).toString('hex'),
  };
}

function deriveEvm(asset, seed, index) {
  const root = HDKey.fromMasterSeed(seed);
  const path = addressPath(asset, index);
  const node = root.derive(path);
  const privateKey = Buffer.from(node.privateKey).toString('hex');
  return {
    address: evmAddress(node.privateKey),
    path,
    publicKey: Buffer.from(uncompressed(node.privateKey)).toString('hex'),
    privateKey,
  };
}

function deriveSolana(asset, seed, index) {
  const path = `m/44'/501'/${index}'/0'`;
  const { privateKey } = ed25519Node(seed, path);
  const pub = ed25519.getPublicKey(privateKey);
  return {
    address: base58.encode(pub),
    path,
    publicKey: Buffer.from(pub).toString('hex'),
    privateKey: Buffer.from(privateKey).toString('hex'),
  };
}

// Ripple uses its own base58 alphabet and the same double-SHA256 checksum as
// the Bitcoin family. The Bitcoin alphabet produces a 1-address, which no XRP
// ledger accepts.
function rippleAddress(accountId) {
  const payload = new Uint8Array(25);
  payload[0] = 0x00;
  payload.set(accountId, 1);
  const check = sha256(sha256(payload.slice(0, 21))).slice(0, 4);
  payload.set(check, 21);
  return base58xrp.encode(payload);
}

function deriveXrp(asset, seed, index) {
  const root = HDKey.fromMasterSeed(seed);
  const path = addressPath(asset, index);
  const node = root.derive(path);
  const pub = compressed(node.privateKey);
  return {
    address: rippleAddress(hash160(pub)),
    path,
    publicKey: Buffer.from(pub).toString('hex'),
    privateKey: Buffer.from(node.privateKey).toString('hex'),
  };
}

function deriveTron(asset, seed, index) {
  const root = HDKey.fromMasterSeed(seed);
  const path = addressPath(asset, index);
  const node = root.derive(path);
  const pub = uncompressed(node.privateKey).slice(1);
  const hash = keccak_256(pub).slice(-20);
  const payload = new Uint8Array(21);
  payload[0] = asset.addressVersion;
  payload.set(hash, 1);
  return {
    address: b58check.encode(payload),
    path,
    publicKey: Buffer.from(compressed(node.privateKey)).toString('hex'),
    privateKey: Buffer.from(node.privateKey).toString('hex'),
  };
}

function derive(seed, ticker, index = 0) {
  const asset = ASSETS[String(ticker).toUpperCase()];
  if (!asset) throw new Error(`unknown asset ${ticker}`);
  if (asset.kind === 'erc20') return deriveEvm(ASSETS[asset.parent], seed, index);
  if (asset.kind === 'utxo') return deriveUtxo(asset, seed, index);
  if (asset.kind === 'evm') return deriveEvm(asset, seed, index);
  if (asset.kind === 'solana') return deriveSolana(asset, seed, index);
  if (asset.kind === 'xrp') return deriveXrp(asset, seed, index);
  if (asset.kind === 'tron') return deriveTron(asset, seed, index);
  throw new Error(`no derivation for ${ticker}`);
}

module.exports = {
  ASSETS,
  ASSET_ORDER,
  EVM_TOKENS,
  accountPath,
  addressPath,
  derive,
  ed25519Node,
  evmAddress,
};
