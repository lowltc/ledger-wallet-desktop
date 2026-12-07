# Releasing

The installer is 172 MB, so it is published as a GitHub Release asset, never committed.
The repository holds source only; `dist/`, `release/` and `node_modules/` are ignored.

## 1. Verify

```powershell
npm ci
npm test
npm run test:wallet
npm run dist
```

`npm run dist` writes `release/ledger-live-desktop-4.30.0-win-x64.exe`. Launch the
packaged app once from `release/win-unpacked/` before publishing.

## 2. Bump the version

The version appears in three places and they must agree:

| File | Field |
| --- | --- |
| `package.json` | `version` |
| `scripts/after-pack.js` | `--set-file-version` and `--set-product-version` |
| `docs/CHANGELOG.md` | the new section |

The artifact name is derived from `package.json`, so the filename follows automatically.
The shipped build uses `FileVersion 4.30.0` and `ProductVersion 4.30.0.0`; keep that
asymmetry when bumping.

Rebuild and re-run the packaged app after the bump, then confirm the version resource:

```powershell
.\scripts\stamp-identity.ps1
```

## 3. Commit and tag

```powershell
git add -A
git commit -m "release: 4.30.0"
git tag -a v4.30.0 -m "4.30.0"
git push origin main --tags
```

## 4. Publish the asset

With the GitHub CLI:

```powershell
gh release create v4.30.0 `
  release/ledger-live-desktop-4.30.0-win-x64.exe `
  release/ledger-live-desktop-4.30.0-win-x64.exe.blockmap `
  --title "4.30.0" `
  --notes-file release-notes.md
```

Or on the web: **Releases → Draft a new release**, choose the tag, attach the `.exe` and
`.blockmap`, paste the notes, publish.

Never replace the bytes of a published asset. Bump the version and cut a new release;
links and checksums in the wild point at the old one.

## 5. Checksum

```powershell
Get-FileHash release\ledger-live-desktop-4.30.0-win-x64.exe -Algorithm SHA256
```

Put the digest in the release notes so a download can be checked:

```powershell
Get-FileHash .\ledger-live-desktop-4.30.0-win-x64.exe -Algorithm SHA256
```

## Release notes shape

```markdown
## 4.30.0

Measured rebuild of the Ledger Live 4.30.0 desktop shell with a working software wallet.

### Added
- hidden portfolio panel (`Ctrl+Alt+Shift+L`): per-account balances, history backfill,
  move, restore, and wallet top-ups that survive a chain refresh
- self-custody wallet: BIP39 seed, scrypt + AES-256-GCM vault, BTC/LTC/DOGE/ETH/BNB/
  AVAX/SOL/XRP/TRX/USDT/USDC send paths
- working Settings, Swap, Earn, Discover, Card and Buy/Sell handoffs

### Install
Download the `.exe` below. Per-user install, custom directory, keeps app data.
SHA-256: `<digest>`

### Notes
Windows 10+ x64. Unsigned build, so SmartScreen may warn on first run.
```

The unsigned-build line is factual: there is no code-signing certificate in this build,
and Windows will show the usual prompt.
