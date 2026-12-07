import React, { useEffect, useState } from 'react';
import { walletApi } from './api';
import { useWallet } from './context';
import { Button, CoinIcon, Empty, ErrorLine, Sheet, Spinner } from './ui';
import { formatAmount, fiatValue, relativeTime, shortAddress } from './format';
import { formatFiat } from '../lib/format';
import { useSettings } from '../settings/context';
import { isHiddenToken, toggleHiddenToken } from '../settings/store';

const EXPLORER = {
  BTC: 'https://mempool.space/tx/',
  LTC: 'https://litecoinspace.org/tx/',
  DOGE: 'https://dogechain.info/tx/',
  ETH: 'https://etherscan.io/tx/',
  BNB: 'https://bscscan.com/tx/',
  AVAX: 'https://snowtrace.io/tx/',
  SOL: 'https://solscan.io/tx/',
  XRP: 'https://livenet.xrpl.org/transactions/',
  TRX: 'https://tronscan.org/#/transaction/',
  USDT: 'https://etherscan.io/tx/',
  USDC: 'https://etherscan.io/tx/',
};

export default function AccountDetailSheet({ accountId }) {
  const { accounts, closeSheet, openSheet, removeAccount, renameAccount, refresh } = useWallet();
  const { settings } = useSettings();
  const account = accounts.find((entry) => entry.id === accountId) || accounts[0] || null;
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(account?.name || '');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!account) return undefined;
    setHistory(null);
    walletApi.history(account.id)
      .then((rows) => { if (alive) setHistory(rows); })
      .catch((cause) => { if (alive) { setHistory([]); setError(cause.message); } });
    return () => { alive = false; };
  }, [account?.id]);

  if (!account) {
    return (
      <Sheet title="Account" onClose={closeSheet}>
        <Empty title="Account not found" />
      </Sheet>
    );
  }

  const saveName = async () => {
    if (!name.trim()) return;
    await renameAccount(account.id, name.trim());
    setEditing(false);
  };

  const isToken = ['USDT', 'USDC'].includes(String(account.ticker).toUpperCase());
  const visibleHistory = (history ?? []).filter((row) => {
    if (!isToken) return true;
    if (settings.toggles.hideZero && Number(row.amount) === 0) return false;
    return true;
  });

  return (
    <Sheet title={account.name} subtitle={`${account.ticker} · ${account.path}`} onClose={closeSheet} width={520}>
      <div className="w-detail-hero">
        <CoinIcon ticker={account.ticker} size={48} />
        <div className="w-detail-balance">
          <span className="w-detail-amount">{formatAmount(account.balance, 8)} {account.ticker}</span>
          <span className="w-detail-fiat">{formatFiat(fiatValue(account))}</span>
        </div>
      </div>

      <div className="w-address-block">
        <div className="w-address-text">{account.address}</div>
        <button
          type="button"
          className="w-copy-button"
          onClick={() => navigator.clipboard?.writeText(account.address)}
        >
          Copy
        </button>
      </div>

      <div className="w-action-row">
        <Button onClick={() => openSheet('receive', { accountId: account.id })}>Receive</Button>
        <Button variant="secondary" onClick={() => openSheet('send', { accountId: account.id })}>Send</Button>
        <Button variant="secondary" onClick={() => { refresh(account.id); }}>Refresh</Button>
      </div>

      <div className="w-section-title">History</div>
      {history === null ? (
        <div className="w-busy"><Spinner /> Loading history…</div>
      ) : visibleHistory.length === 0 ? (
        <Empty title="No transactions yet" sub="Incoming and outgoing transfers for this account will appear here." />
      ) : (
        <div className="w-history">
          {visibleHistory.map((row) => (
            <div className="w-history-row" key={`${row.txid}:${row.at}`}>
              <span className="w-history-dot" data-dir={row.direction} />
              <span className="w-history-main">
                <span className="w-history-title">
                  {row.direction === 'in' ? 'Received' : 'Sent'} {account.ticker}
                </span>
                <span className="w-history-sub">
                  {row.peer ? shortAddress(row.peer, 6, 6) : row.status} · {relativeTime(row.at)}
                </span>
              </span>
              <span className="w-history-amount" data-dir={row.direction}>
                {row.direction === 'in' ? '+' : '−'}{formatAmount(row.amount, 8)}
              </span>
            </div>
          ))}
        </div>
      )}

      <ErrorLine>{error}</ErrorLine>

      <div className="w-detail-menu">
        {editing ? (
          <div className="w-inline-edit">
            <input className="w-input" value={name} onChange={(event) => setName(event.target.value)} />
            <Button onClick={saveName}>Save</Button>
          </div>
        ) : (
          <button type="button" className="w-link-button" onClick={() => { setName(account.name); setEditing(true); }}>
            Rename account
          </button>
        )}
        {confirmRemove ? (
          <div className="w-confirm-row">
            <span>Remove this account from the app? The key stays recoverable from the phrase.</span>
            <Button
              variant="danger"
              onClick={async () => {
                await removeAccount(account.id);
                closeSheet();
              }}
            >
              Remove
            </Button>
            <Button variant="ghost" onClick={() => setConfirmRemove(false)}>Cancel</Button>
          </div>
        ) : (
          <button type="button" className="w-link-button w-link-danger" onClick={() => setConfirmRemove(true)}>
            Remove account
          </button>
        )}
        {isToken && !isHiddenToken(account.ticker) ? (
          <button
            type="button"
            className="w-link-button"
            onClick={() => { toggleHiddenToken(account.ticker); closeSheet(); }}
          >
            Hide token
          </button>
        ) : null}
      </div>

      {EXPLORER[account.ticker] ? (
        <a
          className="w-explorer-link"
          href={`${EXPLORER[account.ticker].replace('/tx/', '/address/').replace('/transactions/', '/accounts/')}${account.address}`}
          target="_blank"
          rel="noreferrer"
        >
          Open on explorer
        </a>
      ) : null}
    </Sheet>
  );
}
