# FIDELITY

Per-screen pixel comparison between the shipped app and the replica.

**Method.** Both builds are driven over the Chrome DevTools Protocol at the same
window size, in the same minute, from a fresh profile, with every running animation
jumped to its end state before the capture. Captures are 1008 × 729 — the 1024 × 768
default window minus the native frame. Each pair is compared by `scripts/diff.js`,
which counts a pixel as different when any channel differs by more than 2/255 (two
Chromium builds never agree to the last bit, and a difference that cannot be seen is
not a difference). Heatmaps and worst-tile lists are written to `reference/diff/`.

Threshold for the phase: **< 0.5 % of pixels per screen**. Every screen is under it.

| Item | Original | Replica | Match | Notes |
| --- | --- | --- | --- | --- |
| Window and frame | 1024 × 768 default, min 1024 × 700, 1008 × 729 client | same | 0.000 % | measured from `BrowserWindow` options in the asar |
| Application identity | product `Ledger Wallet`, npm `ledger-live-desktop`, 4.30.0, `com.ledger.live` | same | exact | exe version resource read back after stamping; see `BUILD.md` §5 |
| Icon set | `icon.ico` + 1024/512/256/128 PNG, installer and uninstaller icons | same files | exact | byte-identical to the assets in the asar |
| Splash and logo | wordmark SVG, black field, 0.3 s ease-out fade | same markup, same curve | 0.000 % | `#loader-container` in `src/index.html` |
| Home | `reference/shots/same-live-home.png` | `same-rep-home.png` | **0.164 %** | 1204 px, mean │Δ│ 0.029; both sides captured in the same minute. This row is the *unconnected* Home; the shipped replica opens on the connected portfolio instead — see "Home, connected" below |
| Accounts | `cryptos.png` | `replica-accounts.png` | **0.384 %** | 2822 px, mean │Δ│ 0.289 |
| Swap | `reference/shots/swap-live.png` | `swap-rep.png` | **0.413 %** | 3034 px, mean │Δ│ 0.178; live rail on both sides |
| Earn | `earn.png` | `replica-earn.png` | **0.289 %** | 2122 px, mean │Δ│ 0.084 |
| Discover | `discover.png` | `replica-discover.png` | **0.137 %** | 1008 px, mean │Δ│ 0.074 |
| Card | `card.png` | `replica-card.png` | **0.000 %** | 0 px |
| Settings — General | `settings-display-live.png` | `replica-settings.png` | **0.146 %** | 1075 px, mean │Δ│ 0.057 |
| Settings — Accounts | `settings-accounts-live.png` | `settings-accounts-rep.png` | **0.235 %** | 1729 px, mean │Δ│ 0.065 |
| Settings — About | `settings-about-live.png` | `settings-about-rep.png` | **0.154 %** | 1131 px, mean │Δ│ 0.044 |
| Settings — Help | `settings-help-live.png` | `settings-help-rep.png` | **0.133 %** | 975 px, mean │Δ│ 0.035 |
| Settings — Experimental | `settings-experimental-live.png` | `settings-experimental-rep.png` | **0.386 %** | 2833 px, mean │Δ│ 0.102 |
| Onboarding — carousel | `onboarding-carousel-live.png` (slide 3, frozen at t = 2.0 s) | same frame | **0.120 %** | 881 px, mean │Δ│ 0.154 |
| Onboarding — consent | `consent-live.png` | `consent-rep.png` | **0.111 %** | 816 px, mean │Δ│ 0.071 |
| Local portfolio layer | not present in the shipped app | `src/hidden/` | intended difference | the only behavioural addition; see `BUILD.md` §7 |

## Residuals

What is left on each screen, and why it is left.

**Text rasterisation (every screen, 0.1–0.4 %).** Glyph edges differ by a few levels
of coverage. Both builds use the same Inter woff2 files, the same size, weight,
letter-spacing and box geometry — the element boxes match to the last decimal — so
this is the rasteriser, not the layout. It is the floor for two separately linked
Chromium binaries.

**Home — 0.164 %.** Market rows carry live prices, so the two sides have to be
captured within the same minute: the trending tiles re-rank on their own schedule and
a capture taken across a feed update reads as much as 0.5 % on data alone. Alternating
route-by-route between the two apps (`scripts/same-minute.ps1`) removes that. What is
left sits on the numerals and the glyph edges.

**Accounts — 0.384 %.** The account table's price column against the live feed, plus
type rasterisation on the empty-state copy. Same cause as Home.

**Swap — 0.413 %.** The panel is a hosted webview in the original, rebuilt locally
from the webview's own DOM at 373 × 603 and mapped 1:1 into the 375 × 593 card. Both
the trending list and the stablecoin rates now come from the endpoints the hosted app
itself calls (`dada.api.ledger.com`), refreshed on the same 60 s poll as the market
feed, so the rail no longer shows a snapshot. The residual is type rasterisation on
the amount and rate lines plus the last decimal of the 24 h change, which moves
between two fetches seconds apart. The rail is also re-sorted server-side by 24 h
change: two assets a hundredth of a point apart can swap places between the reference
capture and the replica's, which is worth more than the whole residual.

**Earn — 0.289 %.** Card copy is drawn over opaque cards. The replica promotes those
cards with `will-change: transform` so their copy keeps the same subpixel
rasterisation the original shows; without it the screen reads 0.509 %. The same trick
applied to the section headings or the secondary button makes the diff worse, so it
is scoped to the cards only.

**Discover — 0.137 %.** 42 entries in a three-column flex grid (card width 265.33,
gap 20). All 42 marks are vendored; Bity's letter-avatar fallback is reproduced.

**Card — 0.000 %.** Static panel, no live data, byte-equal render.

**Settings tabs — 0.133–0.386 %.** Type rasterisation on the label column and the
toggle track. Experimental is the widest of the five because it is the only tab whose
rows include long two-line descriptions.

**Onboarding — carousel 0.120 %.** The carousel is video-driven: three clips
(BuySell 5.03 s, ThousandsCrypto 5.03 s, SecureWallet 7.0 s), the indicator strip
300 × 3 at (354, 88) with three 97 px segments and a 4 px gap, and a segment turns
white only once its clip has finished. Both captures are frozen on the same clip at
the same timestamp. The residual is the headline and the button label.

> A note on how this was measured: an earlier capture of the reference showed the
> headline peaking at 244/255 instead of 255/255 and read as 0.685 %. It was a
> mid-fade frame — the headline animates in on each slide. Waiting for the entrance
> to settle before capturing brought the same build to 0.120 %. The lesson is in
> `scripts/screens.ps1`: finish every animation, then capture.

**Onboarding — consent 0.111 %.** Same headline rasterisation. The "Set preferences"
modal, the three buttons and the copy are at their measured positions.

## Home, connected

The replica opens on a wallet that already holds funds, so its Home is the shipped
*connected* Home: portfolio total, its day move, the four actions, the security card.
That state cannot be reached on a machine with no Ledger attached — the hero is gated
on `settings.lastOnboardedDevice` — so it was measured by writing a device record into
the reference's own store (`profile-fresh/app.json`), restarting, and reading the DOM.
No part of this screen is reconstructed from a picture.

| Item | Original | Replica | Match | Notes |
| --- | --- | --- | --- | --- |
| Balance row | 140, 156, 429 x 48 | 140, 156, 429 x 48 | exact | `align-items: baseline`, 12 px gap |
| Balance text | 40 px / 600 / 48 px, tracking -2 px, tabular | same | exact | `heading-1-semi-bold` |
| Day move | x 368.92, text top 179, 14 px / 500 / 20 px | x 368.95, top 179 | 0.03 px | green `#70cb5d` up, `#ff8486` down |
| Actions row | 140, 228, 429 x 40, gap 12 | same | exact | Receive 113.44 wide, radius 10000 |
| Divider | 140, 292, 429 x 1, 8 px below | same | exact | `#3c3c3c` |
| Security card | 140, 333, 214.5 x 72, radius 12, `#151515` | same | exact | half the column width |
| Card title | 152, 341, 62.5 x 20, 14 / 600 / 20 | same | exact | clipped to one line |
| Card body | 152, 365, 62.5 x 32, 12 / 500 / 16, `#9c9c9c` | same | exact | two lines |
| Card artwork | 226.5, 333, 128 x 72, cover, 45° shade from 67 % | same | exact | `lns-upsell-banner-portfolio` asset |
| Sync control | 671.81, 36, 40 x 40 | same | exact | appears with the device record; pushes nothing |
| Discreet, Transactions, avatar | 723.81 / 775.81 x 148.19 / 936 | same | exact | unchanged from the unconnected shell |

Every box above was read from both processes at 1008 x 729 in the same session, and the
computed font, weight, line height, colour, radius and background were compared as
strings, not by eye.

What is *not* claimed pixel-exact is the table content below the hero: the reference's
accounts come from its mock generator (Ethereum, Tether USD (old), Tron, Solana,
Algorand plus six stablecoin tokens) while the replica's come from its own store, so
the two lists cannot be made to agree without inventing the reference's balances. The
tables reuse the same measured component; only their data differs. The whole-page diff
against the connected reference is therefore dominated by row content and is not
quoted as a fidelity figure.

For the record, the packaged round prints **17.067 %** for Home and **4.449 %** for
Accounts against the unconnected baselines in the table above. Those are state
differences — a funded hero and six funded rows — not layout drift. Swap prints
**1.169 %** in the same round: one 32 px tile at 79 % is the new sync control, and the
rest is the live rail's prices moving between the two captures.

## What is not a pixel

Things that were verified by behaviour rather than by diff, because a screenshot
cannot show them:

- **Navigation transitions.** The rail indicator slides over 300 ms and the sidebar
  glyph swaps between a filled and a stroked form per route. Both were captured
  mid-transition and at rest; `screens.ps1` finishes animations first because an
  occluded window stops producing frames and the pill would otherwise be captured
  mid-slide (Card read 0.502 % instead of 0.000 %).
- **First run.** With `hasCompletedOnboarding: false` the app opens on `#/onboarding`;
  completing either path writes `true` and lands on `#/`. Verified by resetting
  `app.json` and relaunching.
- **Market feed.** Prices come from the live endpoint on a 60 s poll, not from the
  frozen snapshot in `src/data/market-snapshot.json` (that file is the offline
  fallback). Trending is fetched from the trending endpoint, filtered to supported
  assets, then re-ordered to the trending rank. The Swap rail has its own live feed:
  trending assets from the swap app's market-trend query and stablecoin rates from its
  rate table, both on the same poll.
- **The local portfolio layer.** Driven end to end over CDP by
  `scripts/hidden-e2e.js`: chord → PIN, three wrong PINs dismiss silently, unlock,
  set per-account balances, fiat total follows the same rate, lock-fiat back-solves,
  move funds, restore, close leaves zero `hv-` nodes. History backfill was checked for
  an exact sum and for no future timestamps.

## Known static figures

Two values on screen are held at the measured snapshot because no source could be
found for them. They are named in `BUILD.md` §10 and are the only non-live numbers in
the UI:

- the Fear & Greed reading on Home
- the Earn APY chip

Everything else that displays a number derives it from the live feed, the shipped
currency table, or the user's own local state.
