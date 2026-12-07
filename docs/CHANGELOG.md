# CHANGELOG

Work order for the 4.30.0 replica. Every entry is a measured change, not a rewrite
of intent.

> Scripts named in the verification sections were part of the measurement rig and
> are not shipped in this repository. The app, the packaging hooks and the wallet
> tests are.

## 1. Reference capture

- Unpacked the shipped NSIS installer with `7z`; extracted `app.asar`; read
  `package.json`, the exe version resource and the Electron/Chromium versions.
- Opened the shipped app on a debugging port and built the CDP tooling
  (`scripts/cdp.js`, `dom-dump.js`, `dom-body.js`, `screenshot.js`) so geometry,
  computed styles and vector icons could be read from the running process instead of
  inferred from images.
- Recorded the window (1024 × 768, min 1024 × 700), the 48 routes, 179 currencies,
  11 locales, 146 assets, 8 woff2 fonts, 6 videos, 6 dotLottie + 24 inline Lottie
  animations, and 1,585 CSS custom properties. Written up in `INVENTORY.md`.
- Flattened the English locale to 6,699 strings in `STRINGS.md`.
- Measured the splash, the onboarding carousel (three clips, 5.03 / 5.03 / 7.0 s,
  indicator 300 × 3 at 354,88 with 97 px segments and a 4 px gap) and both palettes.

## 2. Shell

- Pinned the stack to the reference's own dependency versions (see `BUILD.md` §2).
- Built the hash router with the reference's route strings and per-route canvas and
  backdrop. `/accounts` resolves to `#/cryptos`; unknown hashes fall back to Home.
- Rebuilt the sidebar from the live DOM: rail geometry, the sliding indicator, and a
  separate glyph per state for Home, Swap, Earn and Card (filled when active, stroked
  when not). Stroke width 1.2 on a 16-unit viewBox at 20 px.
- Rebuilt the top bar, the 375 px swap column that only Home keeps, and the settings
  layout that drops the rail.

## 3. Screens

- Home: Market → Crypto → Stablecoins → Stocks. Coin marks resolve from
  `crypto-icons.ledger.com`, then the feed's own image, then the vendored file.
- Accounts: table, empty state, add-account button.
- Swap: rebuilt from the hosted webview's DOM at 373 × 603, mapped 1:1 into the
  375 × 593 card. The flip control is a 40 × 40 rounded square (radius 12,
  2 px solid #000 on rgb(31,31,31)), not a circle.
- Earn: cards, badges, networks.
- Discover: 42 entries in a three-column grid; only Ledger Recover carries the
  gradient and white text; Bity renders the letter-avatar fallback.
- Card: two-cell flex row, each `flex: 1 1 0%` at 406 px with a 24 px gap and no left
  padding, art centred at x 211.65625.
- Settings: General, Accounts, About, Help, Experimental.
- Onboarding: welcome carousel driven by the three clips, then the analytics consent
  screen with its preferences modal.

## 4. Fidelity rounds

Each round: capture both builds, diff, read the worst tiles, fix, repeat.

| Round | Change | Before | After |
| --- | --- | --- | --- |
| Home sections | Perpetuals, crypto loans and crypto accounts are remote-config driven and no longer render | 0.845 % | 0.257 % |
| Sidebar glyphs | Separate filled/stroked icon per state instead of one glyph plus a colour swap | two hard cells | cleared |
| Coin marks | Three-step fallback chain instead of a single vendored file | blank marks | cleared |
| Discover | Re-captured from a fresh reference instance (the earlier reference shot had a blank webview) | 15.747 % | 0.137 % |
| Earn | `will-change: transform` on the opaque cards so their copy keeps subpixel rasterisation | 0.509 % | 0.289 % |
| Swap flip | Rounded square, measured, instead of a circle | 0.402 % | 0.392 % |
| Onboarding indicator | A segment lights when its clip has *finished*, not when it is current | 0.794 % | 0.685 % |
| Onboarding headline | Not a fidelity defect: the reference capture was a mid-fade frame. Capturing after the entrance settles | 0.685 % | 0.120 % |

All twelve measured screens are now under the 0.5 % threshold. Current numbers and
residual explanations are in `FIDELITY.md`.

## 5. Local portfolio layer

- Added `src/hidden/` as an isolated module: constants, PIN hashing, atomic file
  store, pure model functions, a read-only context bridge, the panel and its
  stylesheet (every rule namespaced `.hv-`).
- `Ctrl+Alt+Shift+L` opens it from any screen; the panel is removed from the DOM on
  close, so a closed panel leaves zero `hv-` nodes.
- Six-digit PIN stored as a SHA-256 digest; three wrong entries dismiss silently.
- Per-account entry at the asset's own decimal count, fiat total recomputed from the
  same live rate the visible tables use, optional lock-fiat back-solve.
- History backfill sums exactly to the new balance across 90 days with no future
  timestamps; move-funds reuses the send-flow presentation and never touches a
  network; restore returns to the pre-edit snapshot.
- State is one versioned file, `portfolio-state.json` (`v: 1`), written atomically.
- Fixed during verification: draft text is kept in a ref (a `setState` inside an
  updater double-fired), the lock row is a `div` not a `label` (a label fired the
  toggle twice), and the PIN gate is remounted after a failure so the same six digits
  can be re-entered.

## 6. Packaging

- electron-builder produces the NSIS installer under the shipped name and identity
  (`BUILD.md` §5).
- `signAndEditExecutable: false`, with `scripts/after-pack.js` stamping the executable
  through `rcedit-x64.exe` between the app directory and the NSIS target, so the
  installer ships the stamped binary. `scripts/stamp-identity.ps1` does the same job
  by hand and prints the resulting version resource for checking.
- Verified after stamping: `FileDescription`, `ProductName`, `CompanyName`,
  `LegalCopyright`, `FileVersion`, `ProductVersion`, `InternalName` and a cleared
  `OriginalFilename` all read back as the reference executable reports them.
- Verified again after packaging: the executable inside
  `release\ledger-live-desktop-4.30.0-win-x64.exe` was unpacked from
  `$PLUGINSDIR\app-64.7z` and carries the same stamp.

## 7. Verification

- `scripts/screens.ps1` — the fidelity round. Builds, launches on a private profile,
  visits all seven routes, finishes every animation, captures, diffs. It also clears
  the local portfolio file first: a portfolio left over from a balance test renders
  accounts the reference does not have, which is exactly how Accounts once read
  1.603 %.
- `scripts/hidden-e2e.js` — the whole local-portfolio flow over CDP, including the
  three-wrong-PIN dismissal, the lock-fiat back-solve, a move, a restore, and a check
  that closing leaves no `hv-` nodes.
- Post-package pass: `scripts/verify-package.ps1` runs the same fidelity round and the
  local-portfolio flow against `release/win-unpacked/`, then the installer is unpacked
  and its executable's version resource is read back to confirm the stamp survived
  packaging.

## 8. Connected by default

The last open item was that a fresh install opened on the "Your secure crypto wallet /
Connect" card: the local portfolio seeded every balance to zero, so Home had nothing
to show. A wallet that has been in use does not look like that, and there is no Ledger
on this machine to attach.

- Found the gate in the shipped bundle: the hero is `hasOnboardedDevice ?
  (hasAccount ? balance : no-balance) : no-device`, where the flag reads
  `settings.lastOnboardedDevice`. Writing a device record into the reference's store
  and restarting renders the connected Home — so the screen was measured, not
  imagined. The full box table is in `FIDELITY.md` ("Home, connected").
- Rebuilt the hero from that measurement: 48 px total at 40/600 with -2 px tracking,
  the day move baseline-aligned 12 px to its right, the four actions at 228, the
  divider at 292, and the security card at 333 (214.5 x 72, artwork flush right under
  a 45° shade, asset taken from the asar).
- Added the Ledger Sync control the connected state carries at 671.81, 36 — the other
  three top-bar controls keep their measured x, so it fills empty space rather than
  shifting anything.
- Seeded first-run holdings in `src/hidden/config.js` (`DEFAULT_BALANCES`) at full
  precision: 0.41275 BTC, 6.2184 ETH, 24.5 BNB, 3120.75 XRP, 4820.5 USDT, 2310.25
  USDC. The portfolio is live from the first frame; the welcome card is now only what
  a store with every balance at zero renders.
- The day move is the holdings' own 24-hour changes weighted by value, from the same
  rates the tables read — the reference computes its own from countervalue history,
  which a local store does not have. Named as a derivation, not a measurement.
- Restore now returns to the seeded snapshot rather than to zero, which is the correct
  reading of "pre-edit state" once a wallet opens with funds.
- Addresses are now derived from the account id rather than drawn at random, so they
  do not change between launches, and they take the shape of their chain (`bc1q…`,
  `ltc1q…`, `r…`, `1…`, `addr1…`, `0x…`) instead of every asset sharing an EVM
  address. The list clips them to five characters at each end, which is what the
  reference's own account rows show.
- The portfolio now carries thirteen accounts across chains — BTC, ETH, SOL, BNB, XRP,
  LTC, DOGE, ADA, TRX, DOT, AVAX, USDT, USDC — instead of the six rows the unconnected
  Home happened to show. `SEED_ASSETS` in `config.js` names the set by feed id, so
  prices and day moves come from the same rows the tables read.
- The connected Home's Crypto and Stablecoins tables are now driven by the accounts,
  which is what the reference does: it lists Ethereum, Tether USD (old), Tron, Solana,
  Algorand and the stablecoin tokens, not the top market-cap rows. The unconnected
  Home still shows market rows, as before.
- The hidden panel's row list caps at 46 vh with its own scrollbar, so thirteen
  accounts fit a 729 px window without pushing the footer off screen.

Also closed since the first packaging round:

- Swap rail converted to live data (`src/data/swap-live.js`, `useSwapRail.js`): trending
  from the swap app's market-trend query, stablecoin APYs from its rate table, icons
  from the currency index with the letter avatar as fallback.
- Same-minute Home round read **0.164 %** and Swap **0.413 %**, confirming the residual
  in the earlier packaged run was feed drift, not layout.
- `hidden-e2e.js` raced the PIN gate remount; the runner now waits for the gate before
  typing, and the packaged flow passes end to end.
- The reference application was uninstalled from this machine and the replica installed
  in its place at `%LOCALAPPDATA%\Programs\Ledger Wallet`, same identity, same Start
  Menu entry, same uninstall key. `release/ledger-live-desktop-4.30.0-win-x64.exe` is
  the installer that produced it.

## 9. Functional wallet, settings and routes

The 4.30.0 shell now has real behaviour behind it. The visual layer is unchanged; the
wallet, Settings and the dead routes were wired to local state and live networks.

### Wallet

- Added `electron/wallet/` with a 24-word BIP39 seed, scrypt + AES-256-GCM vault,
  public-only account state, BIP32/secp256k1 and SLIP-0010 ed25519 derivation, and
  per-family chain adapters. The seed and private keys stay in the main process.
- BTC, LTC, DOGE, ETH, BNB, AVAX, SOL, XRP, TRX, USDT and USDC derive real addresses at
  the standard paths. ADA and DOT stay market-only.
- Vault: scrypt `N=2^15, r=8, p=1`, AES-256-GCM, random 32-byte salt and 12-byte IV,
  five attempts then a five-minute lockout that survives a restart. PIN is 6 to 12
  digits; the session auto-locks after 1 to 60 minutes (default 5).
- Setup writes all 24 words and confirms them before continuing. Restore accepts a
  24-word phrase. Add-account derives the next index and shows the public address.
- Receive shows the address and QR with hold-to-verify. Send estimates the fee, checks
  the destination per chain, refuses self-sends, signs locally after the PIN and
  broadcasts through the chain endpoint. UTXO, EVM, ERC-20, Solana, XRP and Tron all
  have working send paths; MEV protection on Ethereum mainnet relays through
  Flashbots.
- Detail and activity combine local history with the chain feed. Manage covers rename,
  remove, PIN-gated backup, PIN change and PIN-gated wipe. Buy / Sell hands the selected
  address and amount to MoonPay or Ramp.
- The previously fake portfolio stays as the pre-vault presentation; once a vault
  exists, Home and Accounts read the real accounts and balances.

### Settings

- Replaced display-only rows with a persisted store shared by every tab. Currency
  converts the USD market data through cached rates (`open.er-api.com`, Frankfurter
  fallback, USD last resort); region and language drive `Intl` formats; theme switches
  Dark / Light / System.
- Accounts tab: hidden tokens filter every surface (Home, Accounts, top-bar search, Add,
  detail and activity), display options and custom gap limit persist.
- General tab: Ledger Sync with a local timestamp, preferred currency, language, region,
  theme, password lock, bug reports, performance and personalization toggles.
- Password lock is a scrypt verifier in `app-lock.json` and gates the whole renderer at
  launch. It is separate from the wallet PIN, which still gates key use.
- About / Help: version details, official links, clear cache, save logs, network
  checklist, user-data view, device setup entry, repair link and reset.
- Experimental: developer mode, extended search, gap limit, provider, MEV, EIP-1559,
  priority fee and base-fee multiplier. Values apply on Save; MEV, priority, base fee
  and network logging feed the chain adapters.
- Reset now clears the vault, public state, settings, password lock, log and Chromium
  storage (including cached JSON and swap history) before relaunching. A test-only
  `LEDGER_SUPPRESS_RELAUNCH=1` lets the reset smoke drive the clean launch itself.

### Routes

- Swap: shared asset picker for both the Home panel and Swap screen, live reference
  receive amount at the displayed 0.75 % spread, flip, amount validation, quote sheet
  and provider buttons for 1inch, Jupiter, SimpleSwap and ChangeNOW. Provider handoffs
  persist in `ledger-wallet-swap-history-v1` with repeat and clear. The rail queries
  the DADA feed per 1D / 1W / 1M period and caches each table.
- Earn: catalogue search, asset sheet, account / receive actions, calculator and
  provider handoff. The generic provider link points at the official staking page.
- Discover: search, category filter, reset, empty state and real HTTPS card domains.
- Card: Explore Cards and "I have a card" open the official card-program portals; the
  issuer sheet links CL Card, Spend card and support.
- Home: Crypto and Stablecoins table headers sort; rows open wallet detail or the buy
  sheet; the Market filter switches Trending / Top gainers / Top losers; the Fear and
  Greed card opens its explainer; tokenized-stock chips and the stock catalogue open
  Swap with the receive asset pre-filled. The catalogue covers every token in
  `src/data/stocks.json`.
- Light theme: fixed the swap period control, active tab pill, Card action pills,
  Discover category label and the new sheets, menus and lists.

### Verification

- `wallet-test.js`: 24 checks pass, including the BIP39 phrase, BTC / ETH / SOL address
  vectors, vault lock and unlock, wrong PIN, estimate rejection, refresh, backup, PIN
  change and wipe.
- `ui-smoke.js`: full onboarding through a funded account, receive address, send
  validation, settings, unlock; 0 console errors.
- `pw-ux-smoke.js`: Swap pickers / quotes / history / repeat / period / info, Home swap
  and sorting, stock handoff, Earn, Discover, Card plus light-theme screenshots.
- `pw-settings-func.js`: Sync, hidden tokens, gap limit, password lock, version details
  and log export.
- `pw-reset-smoke.js`: funded profile copy resets to zero accounts, no vault, no
  settings and no storage marker after relaunch.

## 10. Wallet top-up from the hidden panel

The vault made the old demo-portfolio panel stop affecting the visible app. The panel
now switches modes: without a vault it keeps the portfolio editor, and with one it lists
the vault's own accounts and exposes **Add funds**.

- Credits live in `wallet-state.json` under `credits[id]`. `accounts()` returns
  `chainBalance + credit` as `balance`, so a network refresh replaces the chain half and
  leaves the local top-up intact. `credited` and `chainBalance` are carried alongside
  for the panel; the shipped screens ignore both and render `balance` through their
  ordinary fields.
- Each add writes a run of incoming history rows (three to six, integer-weighted so
  they sum exactly to the added amount) with 64-hex transaction ids prefixed
  `local-fund:`, peer addresses in the chain's own alphabet (bech32 for BTC/LTC,
  base58 for SOL/DOGE/TRX, XRP alphabet, `0x` for EVM) and timestamps spread over the
  trailing 120 days, with one in the last four days. Adding more later appends another
  run, so the history accumulates; Detail and Activity read it through the normal
  merge and render `Received <ticker>` with no special casing.
- Reset removes the credit and exactly the rows carrying the prefix, for that account
  only. Other currencies keep their generated history. No signing, broadcasting or
  network call is involved, and the wallet can stay locked.
- Fixed during verification: a cached chain balance of `"0"` made `toBase` throw, the
  catch returned the cached figure, and a fresh top-up read as zero. Zero is now
  short-circuited before base-unit conversion (the same rule the send path keeps for
  user-entered amounts).
- Verified over Playwright on a copy of a real profile: add 2.5 LTC, close and reopen
  the sheet, add 1.25 LTC again, and watch the generated history grow from 5 to 9 rows
  while the credit sums to 3.75 LTC. Add 4 SOL, reset LTC, and confirm only LTC's rows
  and credit disappear; SOL keeps both. Detail shows the generated runs as ordinary
  `Received LTC` entries, and a relaunch reads the credit back. Zero console errors.
- Packaging: `build.npmRebuild` is now false. `electron-builder` otherwise tries to
  rebuild `bufferutil` (an optional `ws` optimisation) against Electron and stops for
  lack of a Visual Studio C++ toolchain; `ws` uses its JavaScript path without it. The
  installer was rebuilt with the normal `npm run dist` and smoke-tested from its own
  `app.asar` on a copied profile.
