import React, { useEffect, useState } from 'react';
import { walletApi } from './api';
import { useWallet } from './context';
import { CoinIcon, Empty, Sheet, Spinner } from './ui';
import { formatAmount, relativeTime, shortAddress } from './format';
import { useSettings } from '../settings/context';
import { hiddenTokenSet } from '../settings/store';

// Cross-account activity: the wallet's own transfer history, newest first.
export default function ActivitySheet() {
  const { accounts, closeSheet, openSheet } = useWallet();
  const { settings } = useSettings();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const hidden = hiddenTokenSet();
  const visibleAccounts = accounts.filter((account) => !hidden.has(String(account.ticker).toUpperCase()));

  useEffect(() => {
    let alive = true;
    Promise.all(
      visibleAccounts.map((account) =>
        walletApi.history(account.id)
          .then((list) => list
            .filter((row) => !(['USDT', 'USDC'].includes(account.ticker) && settings.toggles.hideZero && Number(row.amount) === 0))
            .map((row) => ({ ...row, account })))
          .catch(() => []),
      ),
    ).then((groups) => {
      if (!alive) return;
      setRows(groups.flat().sort((a, b) => b.at - a.at).slice(0, 80));
    }).catch((cause) => {
      if (alive) {
        setRows([]);
        setError(cause.message);
      }
    });
    return () => { alive = false; };
  }, [visibleAccounts.map((account) => account.id).join(','), settings.toggles.hideZero]);

  return (
    <Sheet title="Transactions" subtitle={`${accounts.length} account${accounts.length === 1 ? '' : 's'}`} onClose={closeSheet} width={520}>
      {rows === null ? (
        <div className="w-busy"><Spinner /> Loading activity…</div>
      ) : rows.length === 0 ? (
        <Empty title="No transactions yet" sub="Incoming and outgoing transfers appear here as soon as the network reports them." />
      ) : (
        <div className="w-history">
          {rows.map((row) => (
            <button
              type="button"
              className="w-history-row w-history-button"
              key={`${row.account.id}:${row.txid}:${row.at}`}
              onClick={() => { closeSheet(); openSheet('detail', { accountId: row.account.id }); }}
            >
              <CoinIcon ticker={row.account.ticker} size={28} />
              <span className="w-history-main">
                <span className="w-history-title">
                  {row.direction === 'in' ? 'Received' : 'Sent'} {row.account.ticker}
                </span>
                <span className="w-history-sub">
                  {row.account.name} · {row.peer ? shortAddress(row.peer, 6, 6) : row.status} · {relativeTime(row.at)}
                </span>
              </span>
              <span className="w-history-amount" data-dir={row.direction}>
                {row.direction === 'in' ? '+' : '−'}{formatAmount(row.amount, 8)}
              </span>
            </button>
          ))}
        </div>
      )}
      {error ? <div className="w-error">{error}</div> : null}
    </Sheet>
  );
}
