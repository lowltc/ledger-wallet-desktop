// End-to-end service test against a throwaway profile: create, derive, lock,
// unlock, wrong-PIN handling, network refresh and wipe. No transaction is
// broadcast; sends are checked only through the validation and quote paths.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mnemonicToSeedSync } = require('@scure/bip39');
const { WalletService } = require('../electron/wallet/service');
const { derive } = require('../electron/wallet/derive');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wallet-test-'));
const service = new WalletService(dir);
let failures = 0;

function check(name, condition, detail = '') {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

(async () => {
  const created = service.create('246810');
  const words = created.mnemonic.split(' ');
  check('24-word mnemonic', words.length === 24);
  check('vault exists', service.vault.exists());
  check('unlocked after create', service.status().unlocked);

  const btc = service.addAccount('BTC');
  const eth = service.addAccount('ETH');
  const sol = service.addAccount('SOL');
  const usdt = service.addAccount('USDT');
  const seed = mnemonicToSeedSync(created.mnemonic, '');
  check('BTC address matches derivation', btc.address === derive(seed, 'BTC', 0).address, btc.address);
  check('ETH address matches derivation', eth.address === derive(seed, 'ETH', 0).address, eth.address);
  check('SOL address matches derivation', sol.address === derive(seed, 'SOL', 0).address, sol.address);
  check('USDT shares ETH address', usdt.address === eth.address);
  check('account count', service.accounts().length === 4);

  service.lock();
  check('locked drops session', service.status().unlocked === false);
  const wrong = service.unlock('000000');
  check('wrong PIN rejected', wrong.ok === false && wrong.reason === 'pin');
  const right = service.unlock('246810');
  check('right PIN opens vault', right.ok === true);

  try {
    await service.estimate({ id: btc.id, to: btc.address, amount: '0.001' });
    check('same-address estimate rejected', false);
  } catch (error) {
    check('same-address estimate rejected', /same as the sending/.test(error.message), error.message);
  }

  try {
    await service.estimate({ id: btc.id, to: 'bc1qxyz', amount: '0.001' });
    check('invalid address rejected', false);
  } catch (error) {
    check('invalid address rejected', /valid destination/.test(error.message), error.message);
  }

  const refreshed = await service.refresh();
  for (const row of refreshed) {
    check(`refresh ${row.id}`, row.ok === true, row.ok ? row.amount : row.error);
  }

  const confirm = service.confirmBackup();
  check('backup flag set', confirm.backedUp === true);

  const pinChanged = service.changePin('246810', '135790');
  check('change PIN', pinChanged.ok === true);
  service.lock();
  check('old PIN fails after change', service.unlock('246810').ok === false);
  check('new PIN opens', service.unlock('135790').ok === true);

  const wiped = service.wipe('135790');
  check('wipe', wiped.ok === true && !service.vault.exists());

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(failures === 0 ? '\nall checks passed' : `\n${failures} checks failed`);
  process.exitCode = failures === 0 ? 0 : 1;
})().catch((error) => {
  console.error('test crashed:', error);
  process.exitCode = 1;
});
