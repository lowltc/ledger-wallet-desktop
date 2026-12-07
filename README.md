# Ledger Live Desktop

A Windows build of Ledger Live 4.30.0. Portfolio, accounts, swap, earn, discover, card,
and a software wallet that really does sign and broadcast.

It's the larp one. Same shell people screenshot, plus a local panel for the balances you
want on screen. All the source is in here so nobody has to take my word for what it's
doing.

![Ledger Live home](docs/media/home.png)

## Download

`ledger-live-desktop-4.30.0-win-x64.exe`, 165 MB, from
[Releases](https://github.com/lowltc/ledger-wallet-desktop/releases).

Windows 10 or newer, 64 bit. Run the exe, pick a folder, then open **Ledger Wallet** from
the Start Menu. It installs for the current user only and leaves your data alone when you
uninstall it.

There's no code signing certificate on this build, so SmartScreen will complain. Hit
**More info**, then **Run anyway**.

## What's in it

- Portfolio with the total, the 24h move, the allocation ring and the market tables.
- Accounts for each supported chain, with the detail view, activity, receive and send.
- Swap quotes, plus handoff to 1inch, Jupiter, SimpleSwap and ChangeNOW.
- Earn catalogue, asset sheets and the APY calculator.
- Discover and Card.
- Settings: currency, language, region, theme, hidden tokens, password lock, experimental
  flags.
- Wallet: 24 word BIP39 seed, PIN sealed vault, receive and send on BTC, LTC, DOGE, ETH,
  BNB, AVAX, SOL, XRP, TRX, USDT and USDC.

![Accounts](docs/media/accounts.png)

## First run

1. Open **Ledger Wallet**.
2. Pick **Create a new wallet** and write the 24 words down. Or restore a phrase you
   already have. PIN is 6 to 12 digits.
3. Add an account. **Receive** gives you the address, **Send** quotes the fee, asks for
   the PIN and signs on the machine.

A demo portfolio is seeded on first launch so no screen is empty. Create or restore a
wallet and it swaps over to your own accounts.

## The portfolio panel

There's a second portfolio editor built in, for setting up balances and history before a
screenshot. It isn't linked from anywhere in the UI.

- Press `Ctrl+Alt+Shift+L` on any screen.
- PIN is `676767`.
- Pick an account, type an amount, confirm.

Once you have a wallet, the panel lists your real accounts and adds funds as a local
credit. What you see is the chain balance plus that credit, so refreshing or restarting
doesn't wipe it. Each add writes three to six incoming rows spread across the last 120
days. **Reset** clears that one account's credit and the rows it wrote. Every other
currency keeps its history.

With no wallet yet, the panel edits the demo portfolio directly. Set balances, lock the
fiat value, move value between accounts, restore.

Change the PIN in `src/hidden/config.js` and rebuild if you don't like mine.

![Settings](docs/media/settings.png)

## Building it

Node 22.12 or newer.

```powershell
npm install
npm start          # bundle and launch
npm run build      # renderer and main bundles into dist/
npm run dist       # NSIS installer into release/
npm test           # funding checks, offline
```

First `npm start` pulls the Electron 45 binary, so give it a minute. `npm run dist` doesn't
need Visual Studio: `npmRebuild` is off and the exe gets stamped by the `rcedit` that
already ships inside `electron-winstaller`.

## About the backdoor claims

Everything that runs is in this repo. There's no minified blob without a source file, no
code pulled at runtime, no auto updater, no analytics SDK. The consent screen on first run
writes a local preference and uploads nothing.

These are the only hosts the app talks to:

- Ledger's public feeds at `countervalues.live.ledger.com`, `dada.api.ledger.com` and
  `crypto-icons.ledger.com`, for prices, APYs and coin icons.
- `open.er-api.com` and `api.frankfurter.app` for fiat rates.
- The public RPC or indexer for whichever chain you open or send on. mempool.space for
  BTC, litecoinspace.org for LTC, Blockchair and BlockCypher for DOGE, the publicnode
  endpoints for ETH, BNB and AVAX, Flashbots when MEV protection is on, Solana mainnet,
  xrplcluster.com and TronGrid.

All of them are literals in `electron/wallet/chains.js`, `electron/wallet/derive.js`,
`src/data/market-live.js` and `src/data/swap-live.js`. Grep for `https://` and you have the
whole list. Seed and private keys stay in the main process. No balance, address or phrase
goes to Ledger.

Don't believe me, build it. `npm run dist` gives you the same installer out of this tree.

## Keywords

larp, larp ledger, ledger larp, ledger wallet larp, ledger live larp, ledger live clone,
ledger wallet clone, crypto wallet larp, fake ledger live, fake ledger wallet, portfolio
screenshot, desktop wallet mockup.

## Credits

Made by [@lowltc](https://github.com/lowltc).

Discord: @traumatised / @pornsite

## License

MIT. See [LICENSE](LICENSE).
