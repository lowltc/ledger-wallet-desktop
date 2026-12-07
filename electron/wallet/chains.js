// Chain adapters. One shape per family; the service above them never checks a
// ticker to decide how to talk to a network.
//
// Every adapter exposes:
//   balance(account)            -> { amount, pending? }
//   history(account, limit)     -> [{ txid, direction, amount, at, peer, status }]
//   estimate(account, to, amount, level) -> { fee, feeTicker, total, note? }
//   send(account, to, amount, level, extra) -> { txid }
//
// Amounts are decimal strings on the way in and out; only the wire conversion
// touches base units, and it does so with BigInt so no value is rounded through
// a float.

const { secp256k1 } = require('@noble/curves/secp256k1');
const { ethers } = require('ethers');
const btc = require('@scure/btc-signer');
const {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} = require('@solana/web3.js');
const { ASSETS } = require('./derive');

const UA = 'LedgerWallet/4.30.0';

function assertAmount(text) {
  const value = String(text ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0) {
    throw new Error('Enter an amount greater than zero.');
  }
  return value;
}

function toBase(text, decimals) {
  const clean = assertAmount(text);
  const [whole, frac = ''] = clean.split('.');
  if (frac.length > decimals) {
    throw new Error(`This asset supports ${decimals} decimal places.`);
  }
  return BigInt(whole + frac.padEnd(decimals, '0'));
}

function fromBase(raw, decimals) {
  const text = BigInt(raw).toString().padStart(decimals + 1, '0');
  const whole = text.slice(0, -decimals);
  const frac = text.slice(-decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

async function request(url, options = {}, timeout = 20000) {
  netLog(options.method || 'GET', url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      ...options,
      headers: { accept: 'application/json', 'user-agent': UA, ...(options.headers || {}) },
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Network error (${response.status})`);
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } finally {
    clearTimeout(timer);
  }
}

// Settings that change how transactions are built or how loudly the network
// layer reports. Refreshed from app.json before each wallet IPC call.
let walletConfig = {
  mev: true,
  eip1559: false,
  priorityGate: false,
  priorityGateValue: 50,
  baseMultiplier: false,
  baseMultiplierValue: 2,
  networkLogs: false,
};

function configureWalletSettings(settings = {}) {
  const toggles = settings.toggles || {};
  walletConfig = {
    mev: toggles.mev !== false,
    eip1559: Boolean(toggles.eip1559),
    priorityGate: Boolean(toggles.priorityGate),
    priorityGateValue: Number(settings.priorityGateValue ?? 50),
    baseMultiplier: Boolean(toggles.baseMultiplier),
    baseMultiplierValue: Number(settings.baseMultiplierValue ?? 2),
    networkLogs: Boolean(toggles.networkLogs),
  };
}

function netLog(method, url, detail) {
  if (!walletConfig.networkLogs) return;
  console.log(`[network] ${method} ${url}${detail ? ` ${detail}` : ''}`);
}

function rpcPost(url, method, params) {
  return request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }).then((body) => {
    if (body && body.error) throw new Error(body.error.message || 'RPC error');
    return body?.result;
  });
}

// ---------------------------------------------------------------- UTXO chains

const BC_COINS = { LTC: 'ltc', DOGE: 'doge' };

function utxoNetwork(asset) {
  return {
    bech32: asset.hrp || 'doge',
    pubKeyHash: asset.pubKeyHash,
    scriptHash: asset.scriptHash,
    wif: asset.wif,
  };
}

function utxoPayment(asset, privateKey) {
  const pub = secp256k1.getPublicKey(privateKey, true);
  const network = utxoNetwork(asset);
  return asset.purpose === 84
    ? { ...btc.p2wpkh(pub, network), segwit: true }
    : { ...btc.p2pkh(pub, network), segwit: false };
}

async function btcBalance(asset, account) {
  const body = await request(`${asset.api}/address/${encodeURIComponent(account.address)}`);
  const stats = body.chain_stats || {};
  const pending = (body.mempool_stats?.funded_txo_sum || 0) - (body.mempool_stats?.spent_txo_sum || 0);
  return {
    amount: fromBase((stats.funded_txo_sum || 0) - (stats.spent_txo_sum || 0), asset.decimals),
    pending: pending === 0 ? undefined : fromBase(pending, asset.decimals),
    raw: BigInt((stats.funded_txo_sum || 0) - (stats.spent_txo_sum || 0)),
  };
}

async function bcBalance(asset, account) {
  const body = await request(
    `https://api.blockcypher.com/v1/${BC_COINS[asset.ticker]}/main/addrs/${encodeURIComponent(account.address)}/balance`,
  );
  return {
    amount: fromBase(body.balance || 0, asset.decimals),
    pending: body.unconfirmed_balance ? fromBase(body.unconfirmed_balance, asset.decimals) : undefined,
    raw: BigInt(body.balance || 0),
  };
}

async function utxoHistory(asset, account, limit = 20) {
  const rows = [];
  if (asset.ticker === 'BTC') {
    const list = await request(`${asset.api}/address/${encodeURIComponent(account.address)}/txs`);
    for (const tx of list.slice(0, limit)) {
      let credited = 0;
      let debited = 0;
      for (const out of tx.vout || []) {
        if (out.scriptpubkey_address === account.address) credited += out.value || 0;
      }
      for (const input of tx.vin || []) {
        if (input.prevout?.scriptpubkey_address === account.address) debited += input.prevout.value || 0;
      }
      const delta = credited - debited;
      if (delta === 0) continue;
      const peer =
        (tx.vout || []).find((out) => out.scriptpubkey_address && out.scriptpubkey_address !== account.address)
          ?.scriptpubkey_address ||
        (tx.vin || []).find((input) => input.prevout?.scriptpubkey_address !== account.address)?.prevout
          ?.scriptpubkey_address ||
        '';
      rows.push({
        txid: tx.txid,
        direction: delta > 0 ? 'in' : 'out',
        amount: fromBase(Math.abs(delta), asset.decimals),
        fee: tx.fee ? fromBase(tx.fee, asset.decimals) : undefined,
        at: (tx.status?.block_time || Math.floor(Date.now() / 1000)) * 1000,
        peer,
        status: tx.status?.confirmed ? 'confirmed' : 'pending',
      });
    }
    return rows;
  }

  const body = await request(
    `https://api.blockcypher.com/v1/${BC_COINS[asset.ticker]}/main/addrs/${encodeURIComponent(account.address)}?limit=${limit}`,
  );
  const seen = new Set();
  for (const ref of body.txrefs || []) {
    if (seen.has(ref.tx_hash)) continue;
    const received = ref.tx_input_n === -1;
    if (!received && ref.tx_output_n !== -1) continue;
    seen.add(ref.tx_hash);
    rows.push({
      txid: ref.tx_hash,
      direction: received ? 'in' : 'out',
      amount: fromBase(ref.value || 0, asset.decimals),
      at: ref.confirmed ? new Date(ref.confirmed).getTime() : Date.now(),
      peer: '',
      status: ref.confirmed ? 'confirmed' : 'pending',
    });
    if (rows.length >= limit) break;
  }
  return rows;
}

async function btcUtxos(asset, account) {
  const list = await request(`${asset.api}/address/${encodeURIComponent(account.address)}/utxo`);
  return list.map((item) => ({
    txid: item.txid,
    vout: item.vout,
    value: BigInt(item.value),
    hex: null,
  }));
}

async function bcUtxos(asset, account) {
  const coin = BC_COINS[asset.ticker];
  const body = await request(
    `https://api.blockcypher.com/v1/${coin}/main/addrs/${encodeURIComponent(account.address)}?unspentOnly=true&includeHex=true&limit=50`,
  );
  const refs = body.txrefs || [];
  const out = [];
  for (const ref of refs) {
    out.push({
      txid: ref.tx_hash,
      vout: ref.tx_output_n,
      value: BigInt(ref.value),
      hex: ref.hex || null,
    });
  }
  return out;
}

async function utxoFees(asset) {
  if (asset.ticker === 'BTC') {
    const body = await request(`${asset.api}/v1/fees/recommended`);
    return { slow: body.economyFee, normal: body.halfHourFee, fast: body.fastestFee };
  }
  const body = await request(`https://api.blockcypher.com/v1/${BC_COINS[asset.ticker]}/main`);
  const kb = { slow: body.low_fee_per_kb, normal: body.medium_fee_per_kb, fast: body.high_fee_per_kb };
  return {
    slow: Math.max(1, Math.round((kb.slow || 1000) / 1000)),
    normal: Math.max(1, Math.round((kb.normal || 2000) / 1000)),
    fast: Math.max(1, Math.round((kb.fast || 3000) / 1000)),
  };
}

const UTXO_SIZES = {
  segwit: { overhead: 11, input: 68, output: 31 },
  legacy: { overhead: 11, input: 148, output: 34 },
};

// Largest-first selection with a real size calculation: the fee is part of the
// target, so the loop keeps adding inputs until the selected value covers both.
function selectUtxos(utxos, amount, rate, sizes, decimals) {
  const sorted = [...utxos].sort((a, b) => (a.value < b.value ? 1 : -1));
  const dust = BigInt(sizes.output * 3 * rate);
  const chosen = [];
  let total = 0n;
  for (const utxo of sorted) {
    chosen.push(utxo);
    total += utxo.value;
    const outputs = 2;
    const fee = BigInt(Math.ceil(sizes.overhead + chosen.length * sizes.input + outputs * sizes.output) * rate);
    if (total >= amount + fee) {
      let change = total - amount - fee;
      let finalFee = fee;
      if (change < dust) {
        finalFee += change;
        change = 0n;
      }
      return { chosen, fee: finalFee, change, dust };
    }
  }
  throw new Error('Not enough funds to cover the amount and network fee.');
}

async function utxoEstimate(asset, account, to, amountText, level) {
  const value = toBase(amountText, asset.decimals);
  const [utxos, rates] = await Promise.all([asset.ticker === 'BTC' ? btcUtxos(asset, account) : bcUtxos(asset, account), utxoFees(asset)]);
  if (!utxos.length) throw new Error('This account has no spendable balance.');
  const rate = rates[level] || rates.normal;
  const sizes = asset.purpose === 84 ? UTXO_SIZES.segwit : UTXO_SIZES.legacy;
  const picked = selectUtxos(utxos, value, rate, sizes, asset.decimals);
  const fee = fromBase(picked.fee, asset.decimals);
  return {
    fee,
    feeTicker: asset.ticker,
    feeRate: `${rate} sat/vB`,
    total: fromBase(value + picked.fee, asset.decimals),
    change: fromBase(picked.change, asset.decimals),
  };
}

async function utxoRawTx(asset, txid) {
  if (asset.ticker === 'BTC') {
    return request(`${asset.api}/tx/${txid}/hex`);
  }
  const body = await request(`https://api.blockcypher.com/v1/${BC_COINS[asset.ticker]}/main/txs/${txid}?includeHex=true`);
  if (!body?.hex) throw new Error('Could not fetch the previous transaction.');
  return body.hex;
}

async function utxoSend(asset, account, to, amountText, level, extra) {
  const value = toBase(amountText, asset.decimals);
  const privateKey = Buffer.from(extra.privateKey, 'hex');
  const payment = utxoPayment(asset, privateKey);
  if (payment.address !== account.address) throw new Error('The signing key does not match this account.');
  const utxos = asset.ticker === 'BTC' ? await btcUtxos(asset, account) : await bcUtxos(asset, account);
  const rates = await utxoFees(asset);
  const rate = rates[level] || rates.normal;
  const sizes = asset.purpose === 84 ? UTXO_SIZES.segwit : UTXO_SIZES.legacy;
  const picked = selectUtxos(utxos, value, rate, sizes, asset.decimals);

  const tx = new btc.Transaction();
  for (const utxo of picked.chosen) {
    if (sizes === UTXO_SIZES.segwit) {
      tx.addInput({
        txid: utxo.txid,
        index: utxo.vout,
        witnessUtxo: { script: payment.script, amount: utxo.value },
        ...payment,
      });
    } else {
      const hex = utxo.hex || (await utxoRawTx(asset, utxo.txid));
      tx.addInput({
        txid: utxo.txid,
        index: utxo.vout,
        nonWitnessUtxo: Buffer.from(hex, 'hex'),
        ...payment,
      });
    }
  }
  tx.addOutputAddress(to, value, utxoNetwork(asset));
  if (picked.change > 0n) {
    tx.addOutputAddress(account.address, picked.change, utxoNetwork(asset));
  }
  tx.sign(privateKey);
  tx.finalize();
  const hex = tx.hex;

  let txid;
  if (asset.ticker === 'BTC') {
    txid = await request(`${asset.api}/tx`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: hex,
    });
  } else {
    const body = await request(`https://api.blockcypher.com/v1/${BC_COINS[asset.ticker]}/main/txs/push`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tx: hex }),
    });
    txid = body?.tx?.hash;
  }
  if (typeof txid !== 'string' || txid.length < 32) {
    throw new Error('The network did not accept the transaction.');
  }
  return { txid, fee: fromBase(picked.fee, asset.decimals) };
}

// ----------------------------------------------------------------- EVM chains

const ERC20 = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 value) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
];

const providerCache = new Map();

function providerFor(asset) {
  const key = asset.chainId;
  if (!providerCache.has(key)) {
    providerCache.set(key, new ethers.JsonRpcProvider(asset.rpc, asset.chainId, { staticNetwork: true }));
  }
  return providerCache.get(key);
}

function parentEvm(asset) {
  return asset.kind === 'erc20' ? ASSETS[asset.parent] : asset;
}

async function evmBalance(asset, account) {
  const provider = providerFor(parentEvm(asset));
  if (asset.kind === 'erc20') {
    const contract = new ethers.Contract(asset.contract, ERC20, provider);
    const raw = await contract.balanceOf(account.address);
    return { amount: fromBase(raw, asset.decimals), raw };
  }
  const raw = await provider.getBalance(account.address);
  return { amount: fromBase(raw, asset.decimals), raw };
}

async function evmHistory(asset, account, limit = 20) {
  const parent = parentEvm(asset);
  if (parent.network !== 'ethereum') return [];
  const body = await request(
    `https://eth.blockscout.com/api/v2/addresses/${encodeURIComponent(account.address)}/transactions`,
  );
  const items = Array.isArray(body?.items) ? body.items : [];
  const rows = [];
  for (const item of items) {
    if (rows.length >= limit) break;
    const from = item.from?.hash?.toLowerCase();
    const to = item.to?.hash?.toLowerCase();
    const self = account.address.toLowerCase();
    const value = BigInt(item.value || '0');
    if (value === 0n && !item.created_contract) continue;
    if (from !== self && to !== self) continue;
    rows.push({
      txid: item.hash,
      direction: to === self ? 'in' : 'out',
      amount: fromBase(value, asset.decimals),
      fee: item.fee?.value ? fromBase(BigInt(item.fee.value), 18) : undefined,
      at: item.timestamp ? new Date(item.timestamp).getTime() : Date.now(),
      peer: to === self ? item.from?.hash || '' : item.to?.hash || '',
      status: item.status === 'ok' ? 'confirmed' : item.status === 'pending' ? 'pending' : 'failed',
    });
  }
  return rows;
}

function scaleBigInt(value, factor) {
  const millionths = BigInt(Math.round(Math.max(0, factor) * 1_000_000));
  return (value * millionths) / 1_000_000n;
}

async function evmFees(asset) {
  const provider = providerFor(parentEvm(asset));
  const fee = await provider.getFeeData();
  const gasPrice = fee.gasPrice || ethers.parseUnits('1', 'gwei');
  const rawPriority = fee.maxPriorityFeePerGas || ethers.parseUnits('0.1', 'gwei');
  const gate = walletConfig.priorityGate ? Math.min(100, Math.max(0, walletConfig.priorityGateValue)) : 100;
  const priority = gate === 100 ? rawPriority : scaleBigInt(rawPriority, gate / 100);
  const base = fee.maxFeePerGas && fee.maxFeePerGas > rawPriority ? fee.maxFeePerGas - rawPriority : gasPrice;
  const multiplier = walletConfig.baseMultiplier ? Math.min(10, Math.max(1, walletConfig.baseMultiplierValue)) : 2;
  return {
    slow: { maxFeePerGas: base + priority, maxPriorityFeePerGas: priority },
    normal: { maxFeePerGas: scaleBigInt(base, multiplier) + priority, maxPriorityFeePerGas: priority },
    fast: { maxFeePerGas: base * 3n + priority * 2n, maxPriorityFeePerGas: priority * 2n },
  };
}

async function evmEstimate(asset, account, to, amountText, level) {
  const provider = providerFor(parentEvm(asset));
  const value = toBase(amountText, asset.decimals);
  const fees = await evmFees(asset);
  const chosen = fees[level] || fees.normal;
  let gasLimit;
  if (asset.kind === 'erc20') {
    gasLimit = 65000n;
  } else {
    try {
      gasLimit = await provider.estimateGas({ from: account.address, to, value });
    } catch {
      gasLimit = 21000n;
    }
  }
  const fee = gasLimit * chosen.maxFeePerGas;
  return {
    fee: fromBase(fee, 18),
    feeTicker: 'ETH',
    total: fromBase(value + (asset.kind === 'erc20' ? 0n : fee), asset.decimals),
    gasLimit: gasLimit.toString(),
    maxFeePerGas: chosen.maxFeePerGas.toString(),
    maxPriorityFeePerGas: chosen.maxPriorityFeePerGas.toString(),
  };
}

async function evmSend(asset, account, to, amountText, level, extra) {
  const parent = parentEvm(asset);
  const provider = providerFor(parent);
  const wallet = new ethers.Wallet(`0x${extra.privateKey}`, provider);
  if (wallet.address.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error('The signing key does not match this account.');
  }
  const fees = await evmFees(asset);
  const chosen = fees[level] || fees.normal;
  const value = toBase(amountText, asset.decimals);

  // MEV protection on Ethereum mainnet relays the signed transaction through
  // Flashbots instead of the public mempool.
  if (parent.chainId === 1 && walletConfig.mev) {
    let transaction;
    if (asset.kind === 'erc20') {
      const contract = new ethers.Contract(asset.contract, ERC20, wallet);
      transaction = await contract.transfer.populateTransaction(to, value, {
        maxFeePerGas: chosen.maxFeePerGas,
        maxPriorityFeePerGas: chosen.maxPriorityFeePerGas,
        gasLimit: 65000n,
      });
    } else {
      transaction = await wallet.populateTransaction({
        to,
        value,
        maxFeePerGas: chosen.maxFeePerGas,
        maxPriorityFeePerGas: chosen.maxPriorityFeePerGas,
      });
    }
    const raw = await wallet.signTransaction(transaction);
    const relayed = await request('https://rpc.flashbots.net', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_sendRawTransaction', params: [raw] }),
    });
    if (!relayed?.result) throw new Error(relayed?.error?.message || 'The protected relay did not accept the transaction.');
    return { txid: relayed.result, fee: fromBase(65000n * chosen.maxFeePerGas, 18) };
  }

  let response;
  if (asset.kind === 'erc20') {
    const contract = new ethers.Contract(asset.contract, ERC20, wallet);
    response = await contract.transfer(to, value, {
      maxFeePerGas: chosen.maxFeePerGas,
      maxPriorityFeePerGas: chosen.maxPriorityFeePerGas,
      gasLimit: 65000n,
    });
  } else {
    response = await wallet.sendTransaction({
      to,
      value,
      maxFeePerGas: chosen.maxFeePerGas,
      maxPriorityFeePerGas: chosen.maxPriorityFeePerGas,
    });
  }
  return { txid: response.hash, fee: fromBase(65000n * chosen.maxFeePerGas, 18) };
}

// -------------------------------------------------------------------- Solana

function solConnection(asset) {
  return new Connection(asset.rpc, 'confirmed');
}

function solKey(account, privateKeyHex) {
  const kp = Keypair.fromSeed(Buffer.from(privateKeyHex, 'hex'));
  if (kp.publicKey.toBase58() !== account.address) throw new Error('The signing key does not match this account.');
  return kp;
}

async function solBalance(asset, account) {
  const connection = solConnection(asset);
  const lamports = await connection.getBalance(new PublicKey(account.address));
  return { amount: fromBase(lamports, asset.decimals), raw: BigInt(lamports) };
}

async function solHistory(asset, account, limit = 20) {
  const connection = solConnection(asset);
  const pubkey = new PublicKey(account.address);
  const signatures = await connection.getSignaturesForAddress(pubkey, { limit });
  const rows = [];
  for (const entry of signatures) {
    const tx = await connection.getParsedTransaction(entry.signature, { maxSupportedTransactionVersion: 0 });
    if (!tx?.meta) continue;
    const keys = tx.transaction.message.accountKeys.map((key) => key.pubkey.toBase58());
    const index = keys.indexOf(account.address);
    if (index < 0) continue;
    const delta = tx.meta.postBalances[index] - tx.meta.preBalances[index];
    if (delta === 0) continue;
    const counterparty = keys.find((key, i) => i !== index && tx.meta.postBalances[i] - tx.meta.preBalances[i] > 0) || '';
    rows.push({
      txid: entry.signature,
      direction: delta > 0 ? 'in' : 'out',
      amount: fromBase(Math.abs(delta), asset.decimals),
      fee: fromBase(tx.meta.fee, asset.decimals),
      at: (entry.blockTime || Math.floor(Date.now() / 1000)) * 1000,
      peer: counterparty,
      status: entry.err ? 'failed' : 'confirmed',
    });
    if (rows.length >= limit) break;
  }
  return rows;
}

async function solFees() {
  return { slow: 5000n, normal: 5000n, fast: 10000n };
}

async function solEstimate(asset, account, to, amountText, level) {
  const value = toBase(amountText, asset.decimals);
  const fees = await solFees();
  const fee = fees[level] || fees.normal;
  return {
    fee: fromBase(fee, asset.decimals),
    feeTicker: 'SOL',
    total: fromBase(value + fee, asset.decimals),
    note: 'Network fee is paid in SOL.',
  };
}

async function solSend(asset, account, to, amountText, level, extra) {
  const connection = solConnection(asset);
  const keypair = solKey(account, extra.privateKey);
  const lamports = toBase(amountText, asset.decimals);
  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: keypair.publicKey,
      toPubkey: new PublicKey(to),
      lamports,
    }),
  );
  tx.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  tx.feePayer = keypair.publicKey;
  tx.sign(keypair);
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false });
  return { txid: signature, fee: fromBase(5000n, asset.decimals) };
}

// ----------------------------------------------------------------------- XRP

const XRP_EPOCH = 946684800;

async function xrpAccount(asset, address) {
  const result = await rpcPost(asset.rpc, 'account_info', [
    { account: address, ledger_index: 'validated', signer_lists: false },
  ]);
  return result.account_data;
}

async function xrpBalance(asset, account) {
  try {
    const data = await xrpAccount(asset, account.address);
    return { amount: fromBase(data.Balance, asset.decimals), raw: BigInt(data.Balance) };
  } catch (error) {
    if (String(error.message).includes('actNotFound')) return { amount: '0', raw: 0n };
    throw error;
  }
}

async function xrpHistory(asset, account, limit = 20) {
  const result = await rpcPost(asset.rpc, 'account_tx', [
    { account: account.address, ledger_index_min: -1, ledger_index_max: -1, binary: false, limit, forward: false },
  ]);
  const rows = [];
  for (const entry of result.transactions || []) {
    const tx = entry.tx_json || entry.tx || {};
    const meta = entry.meta || {};
    if (String(tx.TransactionType).toLowerCase() !== 'payment') continue;
    const delivered = meta.delivered_amount ?? tx.Amount;
    if (typeof delivered !== 'string') continue;
    const outgoing = tx.Account === account.address;
    rows.push({
      txid: tx.hash || entry.hash,
      direction: outgoing ? 'out' : 'in',
      amount: fromBase(delivered, asset.decimals),
      fee: tx.Fee ? fromBase(tx.Fee, asset.decimals) : undefined,
      at: (tx.date ? tx.date + XRP_EPOCH : Math.floor(Date.now() / 1000)) * 1000,
      peer: outgoing ? tx.Destination : tx.Account,
      status: meta.TransactionResult === 'tesSUCCESS' ? 'confirmed' : 'failed',
    });
  }
  return rows;
}

async function xrpFee(asset) {
  try {
    const result = await rpcPost(asset.rpc, 'fee', [{}]);
    const drops = result.drops?.open_ledger_fee || result.drops?.minimum_fee || '12';
    return BigInt(Math.ceil(Number(drops)));
  } catch {
    return 12n;
  }
}

async function xrpEstimate(asset, account, to, amountText) {
  const value = toBase(amountText, asset.decimals);
  const fee = await xrpFee(asset);
  return {
    fee: fromBase(fee, asset.decimals),
    feeTicker: 'XRP',
    total: fromBase(value + fee, asset.decimals),
    note: 'The destination account must be activated with the base reserve.',
  };
}

async function xrpSend(asset, account, to, amountText, level, extra) {
  const { encode } = require('ripple-binary-codec');
  const { sign } = require('ripple-keypairs');
  const { sha512 } = require('@noble/hashes/sha512');
  const data = await xrpAccount(asset, account.address);
  const fee = await xrpFee(asset);
  const current = await rpcPost(asset.rpc, 'ledger_current', []);
  const tx = {
    TransactionType: 'Payment',
    Account: account.address,
    Destination: to,
    Amount: toBase(amountText, asset.decimals).toString(),
    Fee: fee.toString(),
    Sequence: data.Sequence,
    LastLedgerSequence: Number(current.ledger_current_index || current.ledger_index) + 20,
    SigningPubKey: account.publicKey.toUpperCase(),
  };
  if (extra.memo) tx.DestinationTag = Number(extra.memo);
  const prepared = encode(tx);
  const payload = Buffer.concat([Buffer.from('53545800', 'hex'), Buffer.from(prepared, 'hex')]);
  const hash = Buffer.from(sha512(payload)).slice(0, 32);
  const signature = sign(hash.toString('hex').toUpperCase(), account.privateKey.toUpperCase());
  const blob = encode({ ...tx, TxnSignature: signature });
  const result = await rpcPost(asset.rpc, 'submit', [{ tx_blob: blob }]);
  const engine = result.engine_result || '';
  if (!engine.startsWith('tes')) {
    throw new Error(result.engine_result_message || 'The XRP ledger rejected the transaction.');
  }
  const txHash = Buffer.from(sha512(Buffer.concat([Buffer.from('54584E00', 'hex'), Buffer.from(blob, 'hex')]))).slice(0, 32);
  return { txid: txHash.toString('hex').toUpperCase(), fee: fromBase(fee, asset.decimals) };
}

// ---------------------------------------------------------------------- Tron

const TRON_BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const { base58: base58Coder } = require('@scure/base');
const { sha256 } = require('@noble/hashes/sha256');

function tronFromBase58(address) {
  const raw = base58Coder.decode(address);
  const body = raw.slice(0, -4);
  const check = sha256(sha256(body)).slice(0, 4);
  if (!body.slice(-4).every((byte, i) => byte === check[i])) throw new Error('Invalid Tron address.');
  return Buffer.from(body).toString('hex');
}

function tronToBase58(hex) {
  const body = Buffer.from(hex.replace(/^0x/, ''), 'hex');
  const check = sha256(sha256(body)).slice(0, 4);
  return base58Coder.encode(new Uint8Array([...body, ...check]));
}

async function tronAccount(asset, address) {
  const body = await request(`${asset.rpc}/v1/accounts/${encodeURIComponent(address)}`);
  return body?.data?.[0] || null;
}

async function tronBalance(asset, account) {
  const data = await tronAccount(asset, account.address);
  const sun = data?.balance || 0;
  return { amount: fromBase(sun, asset.decimals), raw: BigInt(sun) };
}

async function tronHistory(asset, account, limit = 20) {
  const body = await request(
    `${asset.rpc}/v1/accounts/${encodeURIComponent(account.address)}/transactions?limit=${limit}&only_confirmed=true`,
  );
  const rows = [];
  for (const item of body?.data || []) {
    const contract = item.raw_data?.contract?.[0];
    const value = contract?.parameter?.value || {};
    if (contract?.type !== 'TransferContract') continue;
    const outgoing = value.owner_address === account.address;
    rows.push({
      txid: item.txID,
      direction: outgoing ? 'out' : 'in',
      amount: fromBase(value.amount || 0, asset.decimals),
      at: item.block_timestamp || Date.now(),
      peer: outgoing ? tronToBase58(value.to_address) : tronToBase58(value.owner_address),
      status: item.ret?.[0]?.contractRet === 'SUCCESS' ? 'confirmed' : 'failed',
    });
  }
  return rows;
}

async function tronEstimate(asset, account, to, amountText) {
  const value = toBase(amountText, asset.decimals);
  const fee = 270000n; // bandwidth burn for a plain TRX transfer when free bandwidth is exhausted
  return {
    fee: fromBase(fee, asset.decimals),
    feeTicker: 'TRX',
    total: fromBase(value + fee, asset.decimals),
    note: 'Daily free bandwidth can reduce this to zero.',
  };
}

async function tronSend(asset, account, to, amountText, level, extra) {
  const { TronWeb } = require('tronweb');
  const tronWeb = new TronWeb({ fullHost: asset.rpc, privateKey: extra.privateKey });
  const sun = toBase(amountText, asset.decimals).toString();
  const tx = await tronWeb.transactionBuilder.sendTrx(to, sun, account.address);
  const signed = await tronWeb.trx.sign(tx, extra.privateKey);
  const result = await tronWeb.trx.sendRawTransaction(signed);
  if (!result?.result || !result.txid) throw new Error(result?.message || 'The Tron network rejected the transaction.');
  return { txid: result.txid, fee: fromBase(270000n, asset.decimals) };
}

// --------------------------------------------------------------- dispatch

function adapterFor(asset) {
  switch (asset.kind) {
    case 'utxo':
      return {
        balance: (account) => (asset.ticker === 'BTC' ? btcBalance(asset, account) : bcBalance(asset, account)),
        history: (account, limit) => utxoHistory(asset, account, limit),
        estimate: (account, to, amount, level) => utxoEstimate(asset, account, to, amount, level),
        send: (account, to, amount, level, extra) => utxoSend(asset, account, to, amount, level, extra),
      };
    case 'evm':
    case 'erc20':
      return {
        balance: (account) => evmBalance(asset, account),
        history: (account, limit) => evmHistory(asset, account, limit),
        estimate: (account, to, amount, level) => evmEstimate(asset, account, to, amount, level),
        send: (account, to, amount, level, extra) => evmSend(asset, account, to, amount, level, extra),
      };
    case 'solana':
      return {
        balance: (account) => solBalance(asset, account),
        history: (account, limit) => solHistory(asset, account, limit),
        estimate: (account, to, amount, level) => solEstimate(asset, account, to, amount, level),
        send: (account, to, amount, level, extra) => solSend(account, to, amount, level, extra),
      };
    case 'xrp':
      return {
        balance: (account) => xrpBalance(asset, account),
        history: (account, limit) => xrpHistory(asset, account, limit),
        estimate: (account, to, amount, level) => xrpEstimate(asset, account, to, amount, level),
        send: (account, to, amount, level, extra) => xrpSend(asset, account, to, amount, level, extra),
      };
    case 'tron':
      return {
        balance: (account) => tronBalance(asset, account),
        history: (account, limit) => tronHistory(asset, account, limit),
        estimate: (account, to, amount, level) => tronEstimate(asset, account, to, amount, level),
        send: (account, to, amount, level, extra) => tronSend(asset, to, amount, level, extra),
      };
    default:
      throw new Error(`No adapter for ${asset.ticker}`);
  }
}

module.exports = {
  adapterFor,
  configureWalletSettings,
  fromBase,
  toBase,
  // exported for tests
  _utxo: { selectUtxos, UTXO_SIZES, utxoPayment, utxoNetwork },
  _tron: { tronFromBase58, tronToBase58 },
};
