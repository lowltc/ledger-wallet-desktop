# Ledger Live Desktop

Your portal to the crypto ecosystem. Portfolio, accounts, swaps, staking and discovery
in one Windows application — version 4.30.0, Windows x64.

The open-source **Ledger Wallet larp** — for the larpers, by the larpers.

![Ledger Live Home](docs/media/home.png)

## Download

**[Download for Windows](https://github.com/lowltc/ledger-wallet-desktop/releases)** —
`ledger-live-desktop-4.30.0-win-x64.exe` (165 MB)

Windows 10 or later, x64. Run the installer, then launch **Ledger Wallet** from the
Start Menu. The installer is per-user, lets you choose the directory and keeps your
data on uninstall. The build is unsigned, so SmartScreen may show its warning: choose
**More info → Run anyway**.

## Features

- **Portfolio** — total balance, 24-hour move, allocation and the live market tables.
- **Accounts** — every chain in one list, with detail, activity, receive and send.
- **Swap** — quote, flip and hand the pair to 1inch, Jupiter, SimpleSwap or ChangeNOW.
- **Earn** — the staking catalogue, asset sheets, APY calculator and provider handoff.
- **Discover and Card** — the app catalogue and the card-program portals.
- **Settings** — currency, language, region, theme, hidden tokens, password lock and
  the experimental flags.
- **Wallet** — 24-word BIP39 seed, PIN-sealed vault, and receive/send on BTC, LTC, DOGE,
  ETH, BNB, AVAX, SOL, XRP, TRX, USDT and USDC.

![Accounts](docs/media/accounts.png)

## Quick start

1. Install and open **Ledger Wallet**.
2. Choose **Create a new wallet** and write down the 24 words, or restore an existing
   phrase. Set a PIN of 6 to 12 digits.
3. Add an account, then use **Receive** for the address and **Send** to move funds. The
   send flow quotes the fee, asks for the PIN and signs locally.

The app opens with a seeded demo portfolio, so every screen has data from the first
launch. Creating or restoring a wallet replaces it with your own accounts.

## The Portfolio panel

A second, local portfolio editor is built in for testing balances and history. It is not
listed anywhere in the interface.

- Press **`Ctrl+Alt+Shift+L`** on any screen.
- Enter the PIN **`676767`**.
- Pick an account, enter an amount and confirm.

With a wallet created, the panel lists your real wallet accounts and adds funds as a
local credit: the displayed balance is the chain reading plus the credit, and the add
writes three to six incoming history rows spread over the last 120 days. **Reset** removes
that account's credit and the rows it wrote; other currencies keep theirs.

Without a wallet, the panel edits the demo portfolio directly: balances, fiat lock, move
between accounts and restore.

To change the PIN, edit `PIN` in `src/hidden/config.js` and rebuild.

![Settings](docs/media/settings.png)

## Build from source

Requires Node.js 22.12 or later.

```powershell
npm install
npm start          # bundle and launch
npm run build      # renderer and main bundles into dist/
npm run dist       # NSIS installer into release/
npm test           # portfolio funding checks, offline
```

The first `npm start` downloads the Electron 45 binary. `npm run dist` needs no Visual
Studio toolchain: `npmRebuild` is off and the executable is stamped with the `rcedit`
that ships inside `electron-winstaller`.

## Open source, no backdoor

Every line of application code that runs in the installer is in this repository. There
is no minified blob without a source file, no remote code loading, no auto-updater and no
analytics SDK. The consent screen on first run writes a local preference; nothing is
uploaded.

What the app talks to, and why:

- Ledger's public market and icon feeds (`countervalues.live.ledger.com`,
  `dada.api.ledger.com`, `crypto-icons.ledger.com`) for prices, APYs and coin marks.
- `open.er-api.com` and `api.frankfurter.app` for fiat rates.
- The public RPC and indexer for a chain you open or send on: mempool.space (BTC),
  litecoinspace.org (LTC), Blockchair and BlockCypher (DOGE), publicnode RPCs (ETH, BNB,
  AVAX), Flashbots when MEV protection is on, Solana mainnet, xrplcluster.com and
  TronGrid.

Every endpoint is a literal in the source: `electron/wallet/chains.js`,
`electron/wallet/derive.js`, `src/data/market-live.js` and `src/data/swap-live.js`. Grep
for `https://` and you have the complete outbound list. Your seed and private keys never
leave the main process, and no balance, address or phrase is sent to Ledger.

Build it yourself and compare: `npm run dist` produces the same installer layout from
this tree.

## For the larpers

This is the full Ledger Live desktop larp: the shipped 4.30.0 shell, a working software
wallet and a local portfolio panel for the screenshots. Install it, top up a balance, take
the shot. The source is open so nobody has to wonder whether the larp is hiding a backdoor.

Search terms: larp, larp ledger, ledger larp, ledger wallet larp, ledger live larp,
ledger live clone, ledger wallet clone, crypto wallet larp, fake ledger live, fake ledger
wallet, portfolio screenshot, desktop wallet mockup.

## Credits

Made by [@lowltc](https://github.com/lowltc) on GitHub.

Discord: @traumatised / @pornsite

## License

MIT. See [LICENSE](LICENSE).
