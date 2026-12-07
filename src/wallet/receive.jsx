import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useWallet } from './context';
import { Button, CoinIcon, Sheet } from './ui';
import { formatAmount, shortAddress } from './format';

const NETWORK = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  BNB: 'BNB Smart Chain',
  XRP: 'XRP Ledger',
  LTC: 'Litecoin',
  DOGE: 'Dogecoin',
  AVAX: 'Avalanche C-Chain',
  USDT: 'Ethereum (ERC-20)',
  USDC: 'Ethereum (ERC-20)',
  TRX: 'Tron',
};

function groupAddress(address) {
  return String(address || '').replace(/(.{6})/g, '$1 ').trim();
}

function VerifyPanel({ address, ticker, onClose }) {
  const [progress, setProgress] = useState(0);
  const [verified, setVerified] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const start = () => {
    if (verified) return;
    const started = Date.now();
    setProgress(1);
    timer.current = setInterval(() => {
      const next = Math.min(100, ((Date.now() - started) / 1400) * 100);
      setProgress(next);
      if (next >= 100) {
        clearInterval(timer.current);
        setVerified(true);
      }
    }, 30);
  };

  const stop = () => {
    if (verified) return;
    if (timer.current) clearInterval(timer.current);
    setProgress(0);
  };

  return (
    <div className="w-verify">
      <div className="w-verify-screen">
        <div className="w-verify-label">Verify receive address</div>
        <div className="w-verify-ticker">{ticker}</div>
        <div className="w-verify-address">{groupAddress(address)}</div>
        <div className="w-verify-network">{NETWORK[ticker] || ticker}</div>
      </div>
      {verified ? (
        <div className="w-verify-ok">
          <span className="w-verify-check">✓</span> Address verified
        </div>
      ) : (
        <button
          type="button"
          className="w-verify-hold"
          onMouseDown={start}
          onMouseUp={stop}
          onMouseLeave={stop}
          onTouchStart={start}
          onTouchEnd={stop}
        >
          <span className="w-verify-fill" style={{ width: `${progress}%` }} />
          <span className="w-verify-hold-label">Hold to verify</span>
        </button>
      )}
      <p className="w-fineprint">
        Read the address on this panel against the one you will paste into the sender. Signing keys never leave
        this computer, so this screen is the last line of defence against a clipboard swap.
      </p>
      <div className="w-stack">
        <Button variant="secondary" onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}

export default function ReceiveSheet({ accountId }) {
  const { accounts, closeSheet, openSheet } = useWallet();
  const [selected, setSelected] = useState(accountId || accounts[0]?.id || '');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [verify, setVerify] = useState(false);

  const account = useMemo(
    () => accounts.find((entry) => entry.id === selected) || accounts[0] || null,
    [accounts, selected],
  );

  useEffect(() => {
    let alive = true;
    if (!account) return undefined;
    QRCode.toDataURL(account.address, {
      margin: 1,
      width: 260,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    }).then((url) => { if (alive) setQr(url); }).catch(() => {});
    return () => { alive = false; };
  }, [account]);

  if (!account) {
    return (
      <Sheet title="Receive" onClose={closeSheet}>
        <p className="w-copy">Add an account before receiving funds.</p>
        <Button onClick={() => { closeSheet(); openSheet('add'); }}>Add account</Button>
      </Sheet>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(account.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  if (verify) {
    return (
      <Sheet title="Verify address" onClose={() => setVerify(false)} onBack={() => setVerify(false)} width={440}>
        <VerifyPanel address={account.address} ticker={account.ticker} onClose={() => setVerify(false)} />
      </Sheet>
    );
  }

  return (
    <Sheet title={`Receive ${account.ticker}`} subtitle={`${account.name} · ${NETWORK[account.ticker] || account.ticker}`} onClose={closeSheet} width={440}>
      {accounts.length > 1 ? (
        <label className="w-field">
          <span className="w-field-label">Account</span>
          <select className="w-select" value={selected} onChange={(event) => setSelected(event.target.value)}>
            {accounts.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} — {formatAmount(entry.balance, 8)} {entry.ticker}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="w-qr-card">
        {qr ? <img src={qr} alt="Receive address QR code" width={220} height={220} /> : <div className="w-qr-placeholder" />}
      </div>

      <div className="w-address-block">
        <div className="w-address-text">{account.address}</div>
        <button type="button" className="w-copy-button" onClick={copy}>
          {copied ? 'Copied' : 'Copy address'}
        </button>
      </div>

      <button type="button" className="w-verify-link" onClick={() => setVerify(true)}>
        Verify this address character by character
      </button>

      <p className="w-fineprint">
        Send only {account.ticker} on {NETWORK[account.ticker] || account.ticker}. Assets sent on another network
        are not recoverable. A first transfer should be a small test amount.
      </p>

      <div className="w-stack">
        <Button variant="secondary" onClick={() => openSheet('detail', { accountId: account.id })}>
          Account details
        </Button>
      </div>
    </Sheet>
  );
}
