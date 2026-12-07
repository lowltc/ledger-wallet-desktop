# BUILD

How the app is put together, how it is measured, and how it is packaged.

> The measurement harness kept this work honest but lived with the fidelity rig, not
> in this repository. Script names below that are absent from `scripts/` were part of
> that rig. What ships here is the app, the packaging hooks and the wallet tests.

The target is the Ledger Live desktop **4.30.0** Windows x64 installer that shipped to
users. Everything below is either read out of that installer or measured off the app
while it was running. Where a value could not be measured it is named in
[Unverified](#unverified) rather than guessed.

---

## 1. Provenance of the reference

| Item | Value | How it was read |
| --- | --- | --- |
| Installer | `ledger-live-desktop-4.30.0-win-x64.exe` | NSIS, x64 |
| Unpacked with | `7z x` (not installed) | `reference/app/` |
| `app.asar` | extracted to `reference/asar/` | `npx asar extract` |
| Product name | `Ledger Wallet` | `package.json`, exe version resource |
| npm name | `ledger-live-desktop` | `package.json` |
| Version | `4.30.0` (`4.30.0.0` in the version resource) | `package.json`, exe |
| Company | `Ledger Wallet Team` | exe version resource |
| Electron | 45.3.2 | `app/package.json` |
| Chromium | 156.0.8078.100 | `process.versions` in the running app |
| Default window | 1024 × 768, min 1024 × 700 | `BrowserWindow` in the asar |

Nothing was reconstructed from screenshots. Every geometry, colour, font metric and
string in the clone was read from the live process over the Chrome DevTools Protocol
over the Chrome DevTools Protocol, or from the unpacked asar.

## 2. Stack

The clone runs on the reference's own dependency versions so that layout, text
shaping and chart rasterisation land on the same code paths.

| Package | Version | Why that one |
| --- | --- | --- |
| electron | 45.3.2 | matches `process.versions` of the reference |
| react / react-dom | 19.1.4 | as shipped |
| react-router | 7.12.0 | hash router semantics |
| styled-components | 6.1.19 | as shipped |
| chart.js | 2.9.4 | the portfolio chart's renderer |
| bignumber.js | 9.1.2 | the shipped balance maths |
| i18next / react-i18next | 25.5.3 / 16.0.0 | string lookup |
| lottie-web | 5.13.0 | the shipped logo animations |
| esbuild | 0.25.10 | bundler |
| electron-builder | 26.0.12 | NSIS packaging |

## 3. Layout

```
electron/main.js        window, profile paths, IPC, single-instance lock
  electron/preloader.js   exposes the IPC surface to the renderer
  electron/wallet/       seed vault, derivation, chain adapters, signing service
  src/index.jsx           mount, portfolio provider, hidden bridge
  src/router.js           48 measured routes -> screen + nav + backdrop + canvas
  src/screens/            Home, Accounts, Swap, Earn, Discover, Card, Settings, Onboarding
  src/components/         Sidebar, TopBar, Icons (every vector traced from the live DOM)
  src/wallet/             setup, restore, receive, send, detail, activity, manage, buy/sell
  src/settings/           persisted settings store, password lock, light theme
  src/swap/               swap asset model, quote maths, sheets, one-shot route intent
  src/data/               market feed, currencies, stocks, discover entries, swap/earn copy
  src/i18n/en.json        6,699 English strings flattened from the shipped locales
  src/styles/tokens.css   1,347 CSS custom properties lifted from the live document
  src/styles/app.css      measured layout, one block per screen
  src/hidden/             the local portfolio layer (section 7)
  scripts/                build, packaging stamp, wallet tests (section 10)
  static/                 assets, coin marks, discover icons
  build/icons/            icon.ico + the PNG sizes the installer references
```

The renderer is a plain hash-router SPA. Route strings mirror the reference exactly
(`#/`, `#/cryptos`, `#/swap`, `#/earn`, `#/platform`, `#/card-new-wallet`,
`#/settings/*`, `#/onboarding`); `/accounts` resolves to `#/cryptos`; an unknown hash
falls back to Home, which is what the reference does.

## 4. Build

```powershell
npm install
npm run build      # esbuild -> dist/ (main.js, preloader.js, renderer.js, renderer.css)
npm start          # build + electron .
```

`scripts/build.js` bundles three entry points with esbuild (target `chrome156`, IIFE
for the renderer, CJS for the two main-process files), copies `src/index.html` and
syncs `static/`. Main-process edits need a rebuild; renderer edits go through the same
command.

## 5. Bundle identity

**Decision, from the brief: only the copy exists.** The replica therefore carries the
*same* package identity as the shipped app rather than a sibling identity:

- `appId` `com.ledger.live`, `productName` `Ledger Wallet`, version `4.30.0`
- installer filename `ledger-live-desktop-4.30.0-win-x64.exe`
- NSIS: `oneClick: false`, `perMachine: false`, user-choosable install directory,
  shortcut name `Ledger Wallet`, `deleteAppDataOnUninstall: false`
- the `ledgerlive://` protocol is registered by this build, as the original does
- a single-instance lock means the replica and the original can never both be open,
  which is also true of two copies of the original

Because the identity is shared, the installer upgrades over an existing Ledger Wallet
install and keeps the user's profile. That is the intent: one app, one profile, one
identity.

## 6. Profile paths

The shipped app splits its state across two directories, and the replica reproduces
the split so a profile written by either build is readable by the other.

| Path | Holds | Owner |
| --- | --- | --- |
| `%APPDATA%\Ledger Wallet` | Chromium profile (cache, local storage, GPUCache) | Electron `userData` |
| `%APPDATA%\Ledger Live\app.json` | settings store (`data.settings.*`) | main process |
| `%APPDATA%\Ledger Live\portfolio-state.json` | the local portfolio layer (§7) | main process |
| `%APPDATA%\Ledger Live\wallet-vault.json` | scrypt + AES-256-GCM sealed 24-word seed | wallet service |
| `%APPDATA%\Ledger Live\wallet-state.json` | public account list, paths, labels, local history | wallet service |
| `%APPDATA%\Ledger Live\app-lock.json` | scrypt verifier for the app password lock | main process |

Swap handoffs are kept in Chromium local storage (`ledger-wallet-swap-history-v1`),
alongside cached market data. The vault, never the seed in clear, is what crosses
launches; `wallet-state.json` carries only public addresses and settings.

Two overrides exist because the measurement rig needs to run a second instance
beside the real one:

- `LEDGER_CONFIG_DIRECTORY` moves the config dir (`app.json`, `portfolio-state.json`).
- `--user-data-dir` moves the Chromium profile.

Neither is visible in the UI and neither appears in a shipped shortcut.

First-run behaviour comes from `app.json`: `data.settings.hasCompletedOnboarding`
decides whether the app opens on `#/onboarding` or `#/`. A missing or unreadable file
counts as first run, as in the original.

## 7. The local portfolio layer

`src/hidden/` is the local portfolio behavioural addition, and it is deliberately
walled off from the fidelity work. It is what Home, Accounts and the tables read
until a real wallet vault exists; after that, the wallet layer in section 8 takes
over those surfaces. Nothing in `src/screens/` imports it except the read-only
`PortfolioProvider` in `src/hidden/bridge.jsx`, which publishes balances through a
context. The screens never learn where a number came from.

```
src/hidden/config.js    constants: state file name, version, chord, PIN digest, decimals
src/hidden/crypto.js    SHA-256 for the PIN (WebCrypto)
src/hidden/store.js     load/save portfolio-state.json over IPC, atomic write
src/hidden/model.js     pure functions: setBalance, setFiatValue, transfer, restore, history
src/hidden/bridge.jsx   context provider + the chord listener
src/hidden/panel.jsx    the panel: PIN gate, per-account entry, lock-fiat, move, restore,
                        wallet mode and the Add funds step
src/hidden/hidden.css   every rule namespaced .hv-
```

Properties that matter:

- **Silent.** No label, tooltip, settings row, accessibility string, console line or
  analytics event names it. The chord is `Ctrl+Alt+Shift+L`; the panel mounts into a
  `div` that is removed on close, so a closed panel leaves zero `hv-` nodes in the DOM.
- **PIN gated.** Six digits, stored only as a SHA-256 digest. A wrong PIN does
  nothing visible; three wrong PINs dismiss the panel with no message. The gate is
  remounted after a failure so the same six digits can be entered again.
- **Per-account precision.** Each asset keeps its own decimal count (`DECIMALS` in
  `config.js`), matching the shipped unit table, and balances are held as strings so
  no value is rounded through a float.
- **One rate source.** The fiat total is computed from the same live feed the visible
  tables use; it recalculates on every feed tick. "Lock fiat value" back-solves one
  balance so the total hits an exact figure at the current rate.
- **History backfill.** Setting a balance generates incoming transfers that sum
  exactly to it, spread across the last 90 days, never in the future.
- **Move funds.** Reuses the send-flow presentation, moves value between two local
  accounts, and never signs, broadcasts or contacts a chain — there is no network
  call anywhere in the module.
- **Restore.** The first edit stores a snapshot; restore puts every account back and
  leaves the snapshot in place.
- **Wallet mode.** Once a vault exists the panel lists the wallet's own accounts instead
  of the demo portfolio. Their balances are read-only there; the footer opens **Add
  funds**, which credits an account through the wallet service. The credit lives in
  `wallet-state.json`, is added to the cached chain reading on every `accounts()` call
  (so a refresh never erases it), and appends a run of three to six incoming history
  rows tagged `local-fund:` and spread over the trailing 120 days. Reset removes the
  credit and exactly those rows for that account; other currencies keep theirs. Nothing
  is signed or broadcast, and the visible screens render the composed balance through
  their ordinary fields.
- **One file.** `portfolio-state.json`, `v: 1`, written atomically (temp file +
  rename) through the main process so the renderer cannot address any other path.

### First run

The store seeds `DEFAULT_BALANCES` from `config.js` when no state file exists, so a
fresh install opens on the portfolio rather than on the connect card. The seeded set is
the six assets the unconnected Home already lists (BTC, ETH, BNB, XRP, USDT, USDC) at
full precision; nothing is rounded on the way in. Restore returns to that snapshot.
Deleting `portfolio-state.json` reseeds it.

The connected presentation is the shipped one: the hero is gated on
`settings.lastOnboardedDevice` in the reference, and the replica renders the same
markup whenever the portfolio holds anything. `FIDELITY.md` records how that state was
measured on the reference without a device.

## 8. Self-custody wallet layer

The visible wallet is software custody, not a hardware mock. Keys are generated,
derived, sealed and used only in `electron/wallet/`; the renderer receives public
addresses, balances and signed-transaction results, never the seed or a private key.

### Seed and vault

- 24-word English BIP39 mnemonic generated in the main process. The setup screen
  writes all 24 words down and requires the same words back before an account can be
  added.
- Vault: scrypt with `N=2^15, r=8, p=1`, a 32-byte random salt and a 32-byte key;
  AES-256-GCM with a 12-byte IV, a 16-byte tag and the AAD
  `ledger-wallet-vault-v1`. The PIN is 6 to 12 digits. Five failed attempts lock
  unlocking for five minutes, and the counter survives a restart because it lives in
  `wallet-vault.json`.
- `wallet-state.json` holds only public material: ticker, derivation path, address,
  public key, label, cached balances, local history and local top-up credits. The
  mnemonic is never written there.
- A session is unlocked by PIN, dropped on lock, wipe or quit, and auto-locks after
  the configured idle window (default 5 minutes, range 1 to 60).
- Wipe requires the PIN, destroys both files and clears the session. App reset in
  Settings is wider: vault, public state, settings, password lock, logs and Chromium
  storage, then a relaunch. Smoke runs set `LEDGER_SUPPRESS_RELAUNCH=1` so the test
  can launch the clean profile itself.

### Derivation

Every account is derived from the BIP39 seed at the path the chain itself uses. The
same words in another standards-compliant wallet land on the same addresses.

| Asset family | Derivation | Notes |
| --- | --- | --- |
| BTC, LTC | BIP84, coin type 0 / 2 | native SegWit `p2wpkh`, bech32 |
| DOGE | BIP44, coin type 3 | legacy `p2pkh`, base58check |
| ETH, BNB, AVAX | BIP44, coin type 60 | EVM address from secp256k1 public key |
| USDT, USDC | same ETH path | ERC-20 contracts, 6 decimals, shared ETH address |
| SOL | SLIP-0010 ed25519 | base58 public key |
| XRP | secp256k1 | XRP base58check address |
| TRX | secp256k1 | Tron base58check address |

ADA and DOT stay market-only; they are not in the wallet account list.

### Network and signing

`electron/wallet/chains.js` exposes one adapter shape per family: `balance`,
`history`, `estimate` and `send`. Amounts are decimal strings at the boundary and
BigInt base units on the wire, so no value is rounded through a float.

- BTC reads mempool.space; LTC reads litecoinspace.org; DOGE reads Blockchair and
  BlockCypher for UTXOs. Fee levels are slow / normal / fast. Coin selection adds
  inputs until the target covers amount plus fee, and change returns to the account.
- EVM reads publicnode RPCs, estimates gas against the recipient, uses EIP-1559 fees
  and broadcasts through the chain RPC. With MEV protection on and chain id 1, the
  signed raw transaction is relayed through Flashbots instead of the public mempool.
- SOL builds a System Program transfer, signs with the derived ed25519 key and sends
  through the Solana RPC. XRP builds a Payment with `LastLedgerSequence`, optional
  destination tag and `ripple-keypairs` signing. TRX uses TronWeb to build, sign and
  broadcast.
- The account public key is checked against the derived key before signing; a
  mismatch is refused, not broadcast.
- Address validation is per chain (bech32 prefix, base58 version byte, hex, XRP
  alphabet, Tron prefix) and the sending account cannot be its own destination.
- Send is a review-then-PIN flow with a fee estimate and explicit small-test
  guidance. A successful broadcast is recorded locally and a refresh is queued.

### Screens

- `src/wallet/setup.jsx` covers create / restore, PIN entry and confirmation, the
  24-word reveal and a written-order confirmation.
- `receive.jsx` shows the public address, QR, copy control and a hold-to-verify
  address check.
- `add.jsx` lists the supported assets, derives the next index and adds the account.
- `detail.jsx` and `activity.jsx` show balance, address, local plus chain history and
  send / receive / buy actions.
- Wallet mode in the hidden panel lists these accounts and can add a local credit. The
  displayed balance is the cached chain figure plus the credit, and each add appends a
  run of three to six incoming history rows with `local-fund:` ids, spread over 120
  days and summing exactly to the credit; reset removes that account's credit and rows
  only. No signing or broadcast is involved.
- `manage.jsx` handles account rename, remove, backup phrase (PIN-gated), change PIN
  and wipe (PIN-gated).
- `buysell.jsx` is a hosted on-ramp / off-ramp handoff: MoonPay and Ramp receive the
  selected account address, ticker and fiat amount. No card data is handled locally.

## 9. Working screens and settings

The Settings screen reads and writes the shared persisted store in `src/settings/`.
Every tab has state behind its controls, not just visuals.

- **General**: currency (cached USD rates from `open.er-api.com`, Frankfurter fallback,
  USD as the final fallback), display language, region, theme (Dark / Light / System),
  password lock and Ledger Sync.
- **Accounts**: hidden tokens, account display options and custom gap limit. Hidden
  assets are filtered from Home, Accounts, TopBar search, Add, asset detail and
  activity.
- **About / Help**: version details, support and policy links, clear cache, save logs,
  network checklist, user-data view, device setup entry, repair link and the guarded
  reset.
- **Experimental features**: developer mode, extended search, gap limit, provider,
  MEV protection, EIP-1559, priority fee and base-fee multiplier. Values persist on
  Save; MEV, priority, base fee and network logging are consumed by
  `electron/wallet/chains.js`.
- **Password lock** is separate from the wallet PIN: a scrypt verifier in
  `app-lock.json` gates the whole renderer at launch, while the wallet PIN still gates
  key use.
- **Display language** changes locale and formatting. Full UI translation catalogues
  are not bundled; that limitation is stated rather than faked.

Other routes are functional rather than decorative:

- **Home**: sortable Crypto / Stablecoins tables, rows open wallet detail or the buy
  sheet, the market filter switches between trending, gainers and losers, the Fear and
  Greed card opens its explainer, tokenized-stock chips open Swap with the receive
  side pre-filled, and the stock catalogue lists every tokenized equity.
- **Swap**: assets come from the market feed, quotes are computed locally at the
  displayed 0.75 % spread, and the execution CTA hands the pair and amount to 1inch,
  Jupiter, SimpleSwap or ChangeNOW. Provider handoffs persist in
  `ledger-wallet-swap-history-v1` with repeat and clear actions. The 1D / 1W / 1M rail
  queries the Ledger DADA feed per period and caches each result.
- **Earn**: local catalogue with search, asset sheets, account / receive actions,
  calculator and external provider handoff. Staking is not signed or executed by this
  build; the provider page is the executable path.
- **Discover**: search, category filter, reset and empty state. Card clicks open their
  real HTTPS domains.
- **Card**: official card-program portals and the issuer sheet. No card application is
  submitted from the app.
- **Buy / Sell**: provider handoff to MoonPay or Ramp with the active fiat currency and
  amount.

## 10. Scripts and tests

`scripts/` holds only what a clone or a release needs. None of it is bundled into the
installer (`build.files` ships `dist/`, `static/` and `package.json`).

| Script | Job |
| --- | --- |
| `build.js` | the esbuild driver: main, preload, renderer, static |
| `after-pack.js` | electron-builder hook that stamps the executable (section 11); also a CLI: `node scripts/after-pack.js <exe> <icon.ico>` |
| `stamp-identity.ps1` | re-stamps an existing `release/win-unpacked/` and prints the version resource |
| `wallet-test.js` | seed, derivation vectors, vault, lock, wrong PIN, estimate rejection, refresh, backup, PIN change, wipe |
| `test-funding.js` | local top-up: exact sums, 3-6 rows, 120-day window, accumulation, refresh composition, per-currency reset, restart persistence |

```powershell
npm test              # node scripts/test-funding.js, offline
npm run test:wallet   # node scripts/wallet-test.js, reads live chain balances
```

The fidelity work was driven by a separate CDP harness: a DOM and computed-style dump,
a screenshotter, a tolerance-2 pixel diff and per-route runners. That harness is not part
of this repository, which is why the measurements in this document are reported with
their numbers rather than reproduced by a command here.

`wallet-test.js` reads public chain endpoints for the refresh checks; `test-funding.js`
touches no network at all.

## 11. Packaging

```powershell
npm run dist                       # build + electron-builder --win --x64
```

Produces `release/ledger-live-desktop-4.30.0-win-x64.exe` and `release/win-unpacked/`.

`build.npmRebuild` is **false**. The only native package in the tree is `bufferutil`,
an optional `ws` optimisation pulled in through ethers and Solana; `ws` falls back to
its JavaScript path when the binding is absent. Rebuilding it against Electron expects
a Visual Studio C++ toolchain, which this build does not otherwise need.

`signAndEditExecutable` is **false**: electron-builder's signing toolchain cannot
unpack in a non-elevated session, so the executable's resources are written by
`scripts/after-pack.js` using `rcedit` — taken from the electron-builder signing cache
when it exists, otherwise from the copy that ships with `electron-winstaller`. The
hook runs after the app directory is written and before the NSIS target reads it, so
the installer carries the stamped binary. It sets:

```
FileDescription   Ledger Wallet
ProductName       Ledger Wallet
CompanyName       Ledger Wallet Team
LegalCopyright    Copyright (c) 2026 Ledger Wallet Team
InternalName      Ledger Wallet
OriginalFilename  (cleared - electron-builder leaves "electron.exe" there)
FileVersion       4.30.0
ProductVersion    4.30.0.0
```

Every value was read off `reference/app/Ledger Wallet.exe` and compared back after
stamping. Note the asymmetry the shipped binary has: `FileVersion` is `4.30.0` while
`ProductVersion` is `4.30.0.0`; both are reproduced.

Verified after packaging, not just after the hook: the installer's payload
(`$PLUGINSDIR\app-64.7z` → `Ledger Wallet.exe`) was unpacked and its version resource
read back — it carries the same stamp, so the hook ran before the NSIS target read
the app directory. The icon resources are byte-identical to the ones extracted from
the shipped executable (`icon.ico` 10,991 B, `uninstaller.ico` 22,924 B), and the
`build/icons` PNG set supplies the 1024/512/256/128 sizes.

plus `build/icons/icon.ico` as the executable icon. `scripts/stamp-identity.ps1` does
the same job by hand on an already-built `release/win-unpacked/` and prints the
resulting version resource for checking against the reference.

The NSIS script is generated by electron-builder from the `build.nsis` block in
`package.json`; the installer and uninstaller icons come from `build/icons/`.

## 12. Unverified

Named here rather than filled in with a plausible number.

- **Minimum OS version.** Not declared anywhere in the asar or the installer. The only
  derivable fact is Electron 45, which requires Windows 10 or later.
- **Installer PE metadata.** The reference *installer* `.exe` is not kept in
  `reference/`, so its own version resource was not read; the stamped values above are
  taken from the reference **uninstaller** and the app executable, which share them.
- **`extract/cal-coins.json`.** The capture hit a 5,000-row API page cap, so it is not
  the full currency set. The clone's currency table comes from the shipped
  `currencies.json`, not from that capture.
- **Stablecoin grouping.** The rule the original uses to decide which assets appear
  under "Stablecoins" is not present in the bundle. The clone uses a fixed ticker list.
- **Fear & Greed index.** No endpoint could be found; the value stays at the measured
  snapshot and is the one static figure on the Home screen.
- **Swap rail.** Trending markets and stablecoin APYs come from the Ledger DADA feed per
  selected period (1D / 1W / 1M). If the feed is unreachable the last cached table is
  shown.
- **Earn APY.** The Earn catalogue and calculator use the catalogue rates in
  `src/data/earn.js`; they are not refreshed from a staking provider. Execution is a
  provider handoff, not a signed stake.
- **Hardware.** There is no device transport in this build. Device setup opens the
  software wallet flow; there is no APDU channel, firmware update or Ledger Live
  device app installation.
- **Ledger Sync.** The control and timestamp are local. No account or portfolio data is
  sent to a Ledger account service.
- **Language.** Display language changes the locale used by `Intl` formats and relative
  times; it is not a full translation of the visible copy.
- **Swap and staking execution.** Quotes are local reference values; the CTA hands the
  pair and amount to a hosted provider. Fills, KYC and settlement happen outside the
  app.

See `FIDELITY.md` for the per-screen measurements and `CHANGELOG.md` for the work
order.
