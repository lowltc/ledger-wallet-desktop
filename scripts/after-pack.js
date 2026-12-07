// Stamp the packaged executable with the identity the shipped app carries.
//
// Two callers:
//   electron-builder  -> afterPack hook (default export), runs between the app
//                        directory and the NSIS target so the installer ships
//                        the stamped binary
//   scripts/stamp-identity.ps1 -> CLI, `node scripts/after-pack.js <exe> <ico>`,
//                        for re-stamping an already built win-unpacked tree
//
// electron-builder's own resource edit is disabled (signAndEditExecutable:
// false) because its signing toolchain cannot unpack in a non-elevated session;
// rcedit from the same cache does the same job directly.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const COPYRIGHT = 'Copyright \u00A9 2026 Ledger Wallet Team';

function findRcedit() {
  const local = process.env.LOCALAPPDATA || '';
  const roaming = process.env.APPDATA || '';
  const roots = [
    path.join(local, 'electron-builder', 'Cache', 'winCodeSign'),
    path.join(roaming, 'electron-builder', 'Cache', 'winCodeSign'),
    path.resolve(__dirname, '..', '..', '.cache', 'electron-builder', 'winCodeSign'),
  ].filter(Boolean);

  for (const root of roots) {
    const found = walkForRcedit(root);
    if (found) return found;
  }

  // electron-winstaller ships the same rcedit build and comes in with
  // electron-builder, so a clean checkout can stamp without a winCodeSign
  // download. It is a fallback: the signing cache wins when it exists.
  const vendored = path.resolve(
    __dirname, '..', 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe',
  );
  if (fs.existsSync(vendored)) return vendored;

  return null;
}

function walkForRcedit(root) {
  if (!fs.existsSync(root)) return null;
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === 'rcedit-x64.exe' || entry.name === 'rcedit.exe') return full;
    }
  }
  return null;
}

function stamp(exe, icon) {
  if (!fs.existsSync(exe)) throw new Error(`stamp: missing ${exe}`);
  const rcedit = findRcedit();
  if (!rcedit) throw new Error('stamp: no rcedit binary found (electron-builder cache or electron-winstaller vendor)');

  execFileSync(rcedit, [
    exe,
    '--set-icon', icon,
    '--set-version-string', 'FileDescription', 'Ledger Wallet',
    '--set-version-string', 'ProductName', 'Ledger Wallet',
    '--set-version-string', 'CompanyName', 'Ledger Wallet Team',
    '--set-version-string', 'LegalCopyright', COPYRIGHT,
    '--set-version-string', 'InternalName', 'Ledger Wallet',
    // The shipped executable carries no OriginalFilename; electron-builder
    // leaves "electron.exe" there, so it is cleared explicitly.
    '--set-version-string', 'OriginalFilename', '',
    '--set-file-version', '4.30.0',
    '--set-product-version', '4.30.0.0',
  ], { stdio: 'inherit' });

  console.log(`stamp: ${exe}`);
}

exports.stamp = stamp;

exports.default = async function afterPack(context) {
  stamp(
    path.join(context.appOutDir, 'Ledger Wallet.exe'),
    path.join(context.packager.projectDir, 'build', 'icons', 'icon.ico'),
  );
};

if (require.main === module) {
  const [, , exe, icon] = process.argv;
  if (!exe || !icon) {
    console.error('usage: node scripts/after-pack.js <exe> <icon.ico>');
    process.exit(2);
  }
  stamp(path.resolve(exe), path.resolve(icon));
}
