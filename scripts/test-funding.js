// Local top-up checks against a throwaway profile. No network, no signing:
// every assertion reads the wallet service the same way the renderer does.
//
//   node scripts/test-funding.js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { base58 } = require('@scure/base');
const { WalletService } = require('../electron/wallet/service');
const { WalletState, FUND_PREFIX } = require('../electron/wallet/state');
const { ASSETS } = require('../electron/wallet/derive');
const { toBase, fromBase } = require('../electron/wallet/chains');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wallet-funding-'));
const service = new WalletService(dir);
let failures = 0;

function check(name, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
  if (!condition) failures += 1;
}

function localRows(id) {
  return (service.state.data.txs[id] || []).filter((row) =>
    String(row.txid || '').startsWith(FUND_PREFIX));
}

function baseSum(rows, decimals) {
  return rows.reduce((sum, row) => sum + toBase(row.amount, decimals), 0n);
}

function sameAmount(actual, expected, decimals) {
  try {
    return toBase(actual, decimals) === toBase(expected, decimals);
  } catch {
    return false;
  }
}

try {
  service.create('428913');

  const ltc = service.addAccount('LTC');
  const sol = service.addAccount('SOL');
  check('accounts derive', Boolean(ltc.address && sol.address));

  const ltcAsset = ASSETS.LTC;
  const solAsset = ASSETS.SOL;
  const now = Date.now();
  const windowStart = now - 121 * 24 * 60 * 60 * 1000;

  // ---- first top-up
  const first = service.addFunds(ltc.id, '0.5');
  check('first credit applied', first && first.credited === '0.5', String(first && first.credited));
  check('displayed balance is the credit', first && first.balance === '0.5', String(first && first.balance));

  let rows = localRows(ltc.id);
  check('row count is 3 to 6', rows.length >= 3 && rows.length <= 6, String(rows.length));
  check('rows sum to the credit', baseSum(rows, ltcAsset.decimals) === toBase('0.5', ltcAsset.decimals));
  check('every row is incoming and confirmed',
    rows.every((row) => row.direction === 'in' && row.status === 'confirmed'));
  check('every row is inside the 120 day window',
    rows.every((row) => row.at <= now && row.at >= windowStart));
  check('one row is from the last four days',
    rows.some((row) => row.at >= now - 4 * 24 * 60 * 60 * 1000));
  check('timestamps are unique', new Set(rows.map((row) => row.at)).size === rows.length);
  check('peers are LTC bech32', rows.every((row) => /^ltc1q[0-9a-z]{8,}$/.test(row.peer)));

  // ---- second top-up accumulates, history is appended
  const second = service.addFunds(ltc.id, '1');
  check('second credit accumulates', second && second.credited === '1.5', String(second && second.credited));
  const appended = localRows(ltc.id);
  check('history rows accumulate', appended.length > rows.length, `${rows.length} -> ${appended.length}`);
  check('history still sums to the credit',
    baseSum(appended, ltcAsset.decimals) === toBase('1.5', ltcAsset.decimals));
  check('earlier rows survive a top-up',
    rows.every((row) => appended.some((entry) => entry.txid === row.txid)));

  // ---- the credit is not a cache: a chain refresh keeps it on top
  service.state.setBalance(ltc.id, { amount: '1.25', pending: '0' });
  const composed = service.accounts().find((entry) => entry.id === ltc.id);
  check('refresh composes chain plus credit', composed.balance === '2.75', String(composed.balance));
  check('chain balance is reported separately', composed.chainBalance === '1.25');
  check('credit is reported separately', composed.credited === '1.5');

  // ---- another currency is independent
  service.addFunds(sol.id, '2');
  const solRows = localRows(sol.id);
  check('second currency has its own row set',
    solRows.length >= 3 && solRows.length <= 6, String(solRows.length));
  check('SOL peers are 32 byte base58',
    solRows.every((row) => base58.decode(row.peer).length === 32));
  check('SOL rows sum to the credit',
    baseSum(solRows, solAsset.decimals) === toBase('2', solAsset.decimals));

  // ---- state survives a restart
  const reopened = new WalletService(dir);
  const persisted = reopened.accounts().find((entry) => entry.id === ltc.id);
  check('credit survives a restart', persisted.credited === '1.5', String(persisted.credited));
  check('history survives a restart',
    (new WalletState(dir).data.txs[ltc.id] || []).length === appended.length);

  // ---- reset is scoped to one currency and only its rows
  service.clearFunds(ltc.id);
  check('reset removes the credit',
    !service.state.data.credits[ltc.id]);
  check('reset removes exactly the local rows', localRows(ltc.id).length === 0);
  check('reset leaves the chain cache alone',
    service.state.data.balances[ltc.id].amount === '1.25');
  check('reset leaves the other currency intact',
    service.state.data.credits[sol.id] === '2' && localRows(sol.id).length === solRows.length);

  // ---- smallest unit still splits exactly
  service.addFunds(sol.id, '0.00000001');
  const allSol = localRows(sol.id);
  check('dust top-up keeps the exact total',
    baseSum(allSol, solAsset.decimals) === toBase('2.00000001', solAsset.decimals));
  check('dust rows are never zero', allSol.every((row) => toBase(row.amount, solAsset.decimals) > 0n));

  // ---- rounding at the asset's own precision
  const eth = service.addAccount('ETH');
  const ethDecimals = ASSETS.ETH.decimals;
  const ethAmount = '0.123456789012345678';
  service.addFunds(eth.id, ethAmount);
  const ethRows = localRows(eth.id);
  check('18 decimal asset sums exactly',
    baseSum(ethRows, ethDecimals) === toBase(ethAmount, ethDecimals),
    `${ethRows.length} rows at ${ethDecimals} decimals`);
  check('row amounts round-trip through base units',
    ethRows.every((row) => sameAmount(fromBase(toBase(row.amount, ethDecimals), ethDecimals), row.amount, ethDecimals)));
} catch (error) {
  failures += 1;
  console.error(`FAIL harness - ${error && error.stack ? error.stack : error}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(failures === 0 ? '\nall funding checks passed' : `\n${failures} funding check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
