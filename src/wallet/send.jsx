import React, { useMemo, useState } from 'react';
import { walletApi } from './api';
import { useWallet } from './context';
import { Button, CoinIcon, ErrorLine, Field, PinInput, Sheet, Spinner } from './ui';
import { formatAmount, priceFor, shortAddress } from './format';
import { formatFiat } from '../lib/format';
import { useSettings } from '../settings/context';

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

const LEVELS = [
  { key: 'slow', label: 'Slow' },
  { key: 'normal', label: 'Normal' },
  { key: 'fast', label: 'Fast' },
];

function AccountPicker({ accounts, value, onChange }) {
  if (accounts.length <= 1) return null;
  return (
    <Field label="From">
      <select className="w-select" value={value} onChange={(event) => onChange(event.target.value)}>
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name} — {formatAmount(account.balance, 8)} {account.ticker}
          </option>
        ))}
      </select>
    </Field>
  );
}

export default function SendSheet({ accountId }) {
  const { accounts, closeSheet, openSheet, refresh } = useWallet();
  const { settings } = useSettings();
  const [selected, setSelected] = useState(accountId || accounts[0]?.id || '');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [level, setLevel] = useState('normal');
  const [memo, setMemo] = useState('');
  const [quote, setQuote] = useState(null);
  const [step, setStep] = useState('form');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const account = useMemo(
    () => accounts.find((entry) => entry.id === selected) || accounts[0] || null,
    [accounts, selected],
  );

  const balance = Number(account?.balance || 0);
  const fiat = Number(amount || 0) * priceFor(account?.ticker);
  const needsMemo = account?.ticker === 'XRP';

  const reset = () => {
    setQuote(null);
    setError('');
  };

  const continueToReview = async () => {
    setError('');
    setBusy(true);
    try {
      const next = await walletApi.estimate({
        id: account.id,
        to: to.trim(),
        amount: amount.trim(),
        level,
        memo: memo.trim() || undefined,
      });
      setQuote(next);
      setStep('review');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (code) => {
    setBusy(true);
    setError('');
    try {
      const unlocked = await walletApi.unlock(code);
      if (!unlocked.ok) throw new Error('That PIN is not correct.');
      const sent = await walletApi.send({
        id: account.id,
        to: to.trim(),
        amount: amount.trim(),
        level,
        memo: memo.trim() || undefined,
      });
      setResult(sent);
      setStep('done');
      refresh(account.id);
    } catch (cause) {
      setError(cause.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <Sheet title="Send" onClose={closeSheet}>
        <p className="w-copy">Add an account before sending funds.</p>
        <Button onClick={() => { closeSheet(); openSheet('add'); }}>Add account</Button>
      </Sheet>
    );
  }

  if (step === 'done') {
    return (
      <Sheet title="Transaction sent" onClose={closeSheet} width={460}>
        <div className="w-success">
          <div className="w-success-ring">✓</div>
          <div className="w-success-amount">
            {formatAmount(amount, account.ticker === 'ETH' ? 8 : 8)} {account.ticker}
          </div>
          <div className="w-success-peer">to {shortAddress(to, 8, 8)}</div>
        </div>
        <div className="w-kv">
          <span>Transaction hash</span>
          <span className="w-kv-value">{shortAddress(result?.txid, 10, 10)}</span>
        </div>
        <div className="w-kv">
          <span>Network fee</span>
          <span className="w-kv-value">{result?.fee ? `${formatAmount(result.fee, 8)} ${account.ticker === 'USDT' || account.ticker === 'USDC' ? 'ETH' : account.ticker}` : '—'}</span>
        </div>
        {EXPLORER[account.ticker] ? (
          <a
            className="w-explorer-link"
            href={`${EXPLORER[account.ticker]}${result?.txid}`}
            target="_blank"
            rel="noreferrer"
          >
            View on explorer
          </a>
        ) : null}
        <div className="w-stack">
          <Button onClick={closeSheet}>Done</Button>
          <Button variant="secondary" onClick={() => openSheet('detail', { accountId: account.id })}>
            View account
          </Button>
        </div>
      </Sheet>
    );
  }

  if (step === 'pin') {
    return (
      <Sheet title="Confirm with PIN" subtitle="The signature is produced on this computer." onClose={closeSheet} onBack={() => { setStep('review'); setPin(''); }} width={420}>
        <p className="w-copy">Enter your wallet PIN to sign and broadcast this transaction.</p>
        <PinInput value={pin} onChange={setPin} onComplete={submit} disabled={busy} />
        <ErrorLine>{error}</ErrorLine>
        {busy ? <div className="w-busy"><Spinner /> Broadcasting…</div> : null}
        <div className="w-stack">
          <Button onClick={() => submit(pin)} disabled={pin.length < 6 || busy}>Sign and send</Button>
          <Button variant="ghost" onClick={() => { setStep('review'); setPin(''); setError(''); }}>Back</Button>
        </div>
      </Sheet>
    );
  }

  if (step === 'review') {
    return (
      <Sheet title="Review transaction" onClose={closeSheet} onBack={() => setStep('form')} width={460}>
        <div className="w-review-account">
          <CoinIcon ticker={account.ticker} size={40} />
          <div>
            <div className="w-review-name">{account.name}</div>
            <div className="w-review-balance">{formatAmount(account.balance, 8)} {account.ticker}</div>
          </div>
        </div>
        <div className="w-kv">
          <span>To</span>
          <span className="w-kv-value w-mono">{shortAddress(to, 10, 10)}</span>
        </div>
        <div className="w-kv">
          <span>Amount</span>
          <span className="w-kv-value">{formatAmount(amount, 8)} {account.ticker}</span>
        </div>
        <div className="w-kv">
          <span>Network fee</span>
          <span className="w-kv-value">{formatAmount(quote?.fee, 8)} {quote?.feeTicker || account.ticker}</span>
        </div>
        <div className="w-kv w-kv-total">
          <span>Total</span>
          <span className="w-kv-value">{formatAmount(quote?.total, 8)} {quote?.feeTicker || account.ticker}</span>
        </div>
        {memo ? (
          <div className="w-kv">
            <span>{needsMemo ? 'Destination tag' : 'Memo'}</span>
            <span className="w-kv-value">{memo}</span>
          </div>
        ) : null}
        {quote?.note ? <p className="w-fineprint">{quote.note}</p> : null}
        <ErrorLine>{error}</ErrorLine>
        <div className="w-stack">
          <Button onClick={() => { setStep('pin'); setError(''); }}>Confirm with PIN</Button>
          <Button variant="ghost" onClick={() => setStep('form')}>Edit</Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={`Send ${account.ticker}`} subtitle={account.name} onClose={closeSheet} width={480}>
      <AccountPicker accounts={accounts} value={selected} onChange={(id) => { setSelected(id); reset(); }} />

      <Field label="Recipient address">
        <input
          className="w-input w-mono"
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={to}
          onChange={(event) => { setTo(event.target.value); reset(); }}
          placeholder={`${account.ticker} address`}
        />
      </Field>

      <Field label="Amount" hint={`Available ${formatAmount(account.balance, 8)} ${account.ticker} · ≈ ${formatFiat(fiat)}`}>
        <div className="w-amount-row">
          <input
            className="w-input"
            type="text"
            inputMode="decimal"
            spellCheck={false}
            autoComplete="off"
            value={amount}
            onChange={(event) => { setAmount(event.target.value); reset(); }}
            placeholder="0"
          />
          <button
            type="button"
            className="w-max"
            onClick={() => {
              const value = Number(account.balance || 0);
              if (!value) return;
              setAmount(String(value));
              reset();
            }}
          >
            Max
          </button>
        </div>
      </Field>

      {needsMemo ? (
        <Field label="Destination tag" hint="Required by some exchanges. Leave blank if the recipient did not give one.">
          <input
            className="w-input"
            type="text"
            inputMode="numeric"
            value={memo}
            onChange={(event) => { setMemo(event.target.value.replace(/[^0-9]/g, '')); reset(); }}
            placeholder="Optional"
          />
        </Field>
      ) : null}

      {needsMemo && !memo && !settings.toggles.skipMemo ? (
        <div className="w-warning" role="status">
          No destination tag. Some exchanges and custodians require one — funds sent without it can be unrecoverable.
          This warning can be disabled in Settings → Accounts.
        </div>
      ) : null}

      <div className="w-field">
        <span className="w-field-label">Network fee</span>
        <div className="w-levels">
          {LEVELS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="w-level"
              data-active={level === item.key || undefined}
              onClick={() => { setLevel(item.key); reset(); }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorLine>{error}</ErrorLine>
      <div className="w-stack">
        <Button
          onClick={continueToReview}
          disabled={!to.trim() || !amount.trim() || busy || balance <= 0}
        >
          {busy ? <Spinner /> : 'Review transaction'}
        </Button>
      </div>
      <p className="w-fineprint">
        Fees are estimated from the network at the moment you continue. The transaction is signed locally; no
        key ever leaves this computer.
      </p>
    </Sheet>
  );
}
