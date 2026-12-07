import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BigNumber from 'bignumber.js';
import { formatAmount, fiatValue } from '../wallet/format';
import { walletApi } from '../wallet/api';
import { useWallet } from '../wallet/context';
import { formatFiat } from '../lib/format';
import { CHORD, MAX_PIN_ATTEMPTS, PIN_LENGTH } from './config';
import { digest, equal } from './crypto';
import { displayBalance, accountValue, totalFiat } from './model';
import { usePortfolio } from './bridge';
import { useSettings } from '../settings/context';
import './hidden.css';

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m3.5 8.5 3 3 6-7"
      />
    </svg>
  );
}

function Coin({ ticker }) {
  return (
    <span className="hv-coin">
      <img src={`../static/coins/${ticker}.png`} alt="" draggable="false" />
    </span>
  );
}

function PinGate({ onSubmit, onClose }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const focus = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(focus);
  }, []);

  const change = (event) => {
    const next = event.target.value.replace(/[^0-9]/g, '').slice(0, PIN_LENGTH);
    setValue(next);
    if (next.length === PIN_LENGTH) onSubmit(next);
  };

  return (
    <div className="hv-dialog hv-dialog-pin" role="dialog" aria-label="Portfolio">
      <div className="hv-pin-head">
        <span className="hv-pin-title">Portfolio</span>
        <button type="button" className="hv-icon-button" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>

      <div className="hv-pin-body">
        <div className="hv-pin-slots" data-filled={value.length || undefined}>
          {Array.from({ length: PIN_LENGTH }).map((_, index) => (
            <span key={index} className="hv-pin-slot" data-on={index < value.length || undefined} />
          ))}
        </div>
        <input
          ref={inputRef}
          className="hv-pin-input"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={change}
          aria-label="Unlock"
        />
      </div>
    </div>
  );
}

function BalanceRow({ account, draft, onChange, onCommit, fiat, formatted, readOnly }) {
  const value = accountValue(account).toNumber();
  return (
    <div className="hv-row">
      <Coin ticker={account.ticker} />
      <div className="hv-row-meta">
        <div className="hv-row-name">{account.name}</div>
        <div className="hv-row-ticker">{account.ticker}</div>
      </div>
      <div className="hv-row-amounts">
        {readOnly ? (
          <div className="hv-amount-static">{formatted ?? displayBalance(account)}</div>
        ) : (
          <input
            className="hv-amount-input"
            type="text"
            inputMode="decimal"
            spellCheck={false}
            autoComplete="off"
            value={draft ?? displayBalance(account)}
            onChange={(event) => onChange(account.id, event.target.value)}
            onBlur={() => onCommit(account.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
            }}
            aria-label={`${account.name} balance`}
          />
        )}
        <div className="hv-row-fiat">{formatFiat(fiat ?? value)}</div>
      </div>
    </div>
  );
}

// Wallet accounts, not the demo portfolio: the figures here are the same ones
// the shipped screens render, with a local top-up resolved through the wallet
// service so a refresh cannot erase it.
function AddFunds({ accounts, onAdd, onClear, onClose }) {
  const [amounts, setAmounts] = useState({});
  const [busy, setBusy] = useState('');
  const [added, setAdded] = useState('');
  const [error, setError] = useState('');
  const timers = useRef({});

  useEffect(() => () => {
    Object.values(timers.current).forEach((timer) => window.clearTimeout(timer));
  }, []);

  const isPositive = (account) => {
    const value = new BigNumber(amounts[account.id] || 0);
    return value.isFinite() && value.gt(0);
  };

  const add = async (account) => {
    if (!isPositive(account) || busy) return;
    setBusy(account.id);
    setError('');
    try {
      await onAdd(account.id, String(amounts[account.id]).trim());
      setAmounts((current) => ({ ...current, [account.id]: '' }));
      setAdded(account.id);
      window.clearTimeout(timers.current[account.id]);
      timers.current[account.id] = window.setTimeout(() => {
        setAdded((current) => (current === account.id ? '' : current));
      }, 1500);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy('');
    }
  };

  const clear = async (account) => {
    if (busy) return;
    setBusy(account.id);
    setError('');
    try {
      await onClear(account.id);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="hv-dialog hv-dialog-fund" role="dialog" aria-label="Add funds">
      <div className="hv-move-head">
        <span className="hv-move-title">Add funds</span>
        <button type="button" className="hv-icon-button" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>

      {accounts.length === 0 ? (
        <p className="hv-fund-empty">No accounts yet. Add an account from the main window first.</p>
      ) : (
        <div className="hv-fund-rows">
          {accounts.map((account) => (
            <div className="hv-fund-row" key={account.id}>
              <div className="hv-fund-head">
                <Coin ticker={account.ticker} />
                <div className="hv-row-meta">
                  <div className="hv-row-name">{account.name}</div>
                  <div className="hv-row-ticker">
                    {formatAmount(account.balance ?? '0', 8)} {account.ticker}
                  </div>
                </div>
                <div className="hv-fund-balance">{formatFiat(fiatValue(account))}</div>
              </div>
              <div className="hv-fund-controls">
                <span className="hv-fund-label">Add</span>
                <input
                  className="hv-fund-input"
                  type="text"
                  inputMode="decimal"
                  spellCheck={false}
                  autoComplete="off"
                  value={amounts[account.id] ?? ''}
                  onChange={(event) => setAmounts((current) => ({ ...current, [account.id]: event.target.value }))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') add(account);
                  }}
                  placeholder="0"
                  aria-label={`Amount to add to ${account.name}`}
                />
                <span className="hv-fund-unit">{account.ticker}</span>
                <button
                  type="button"
                  className="hv-fund-add"
                  onClick={() => add(account)}
                  disabled={!isPositive(account) || busy === account.id}
                >
                  {added === account.id ? 'Added' : busy === account.id ? '…' : 'Add'}
                </button>
                <button
                  type="button"
                  className="hv-fund-reset"
                  onClick={() => clear(account)}
                  disabled={!account.credited || busy === account.id}
                  title="Reset to zero and remove the generated history"
                >
                  Reset
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="hv-fund-error">{error}</div>
    </div>
  );
}

function MoveFunds({ accounts, onTransfer, onCancel, onFinish }) {
  const [fromId, setFromId] = useState(accounts[0]?.id ?? '');
  const [toId, setToId] = useState(accounts[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [phase, setPhase] = useState('form');
  const [progress, setProgress] = useState(0);

  const source = accounts.find((account) => account.id === fromId) ?? null;

  const parsed = useMemo(() => new BigNumber(amount || 0), [amount]);
  const valid = Boolean(
    source &&
    fromId !== toId &&
    parsed.isFinite() &&
    parsed.gt(0) &&
    parsed.lte(new BigNumber(source.balance)),
  );

  useEffect(() => {
    if (phase !== 'sending') return undefined;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - started;
      const next = Math.min(100, Math.round((elapsed / 1200) * 100));
      setProgress(next);
      if (next >= 100) {
        window.clearInterval(tick);
        setPhase('sent');
        window.setTimeout(() => onFinish(), 700);
      }
    }, 24);
    return () => window.clearInterval(tick);
  }, [phase, onFinish]);

  const submit = () => {
    if (!valid) return;
    onTransfer(fromId, toId, amount);
    setPhase('sending');
  };

  return (
    <div className="hv-dialog hv-dialog-move" role="dialog" aria-label="Move funds">
      <div className="hv-move-head">
        <span className="hv-move-title">Move funds</span>
        <button
          type="button"
          className="hv-icon-button"
          onClick={onCancel}
          aria-label="Close"
          disabled={phase !== 'form'}
        >
          <CloseIcon />
        </button>
      </div>

      {phase === 'form' ? (
        <div className="hv-move-body">
          <label className="hv-field">
            <span className="hv-field-label">From</span>
            <select value={fromId} onChange={(event) => setFromId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} — {displayBalance(account)} {account.ticker}
                </option>
              ))}
            </select>
          </label>

          <label className="hv-field">
            <span className="hv-field-label">To</span>
            <select value={toId} onChange={(event) => setToId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>

          <label className="hv-field">
            <span className="hv-field-label">Amount</span>
            <span className="hv-amount-wrap">
              <input
                className="hv-amount-field"
                type="text"
                inputMode="decimal"
                spellCheck={false}
                autoComplete="off"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0"
              />
              <span className="hv-amount-unit">{source?.ticker ?? ''}</span>
              <button
                type="button"
                className="hv-max"
                onClick={() => setAmount(source ? displayBalance(source) : '')}
              >
                Max
              </button>
            </span>
          </label>

          <div className="hv-move-summary">
            <span>Available</span>
            <span>
              {source ? `${displayBalance(source)} ${source.ticker}` : '—'}
            </span>
          </div>

          <button type="button" className="hv-primary" disabled={!valid} onClick={submit}>
            Continue
          </button>
        </div>
      ) : (
        <div className="hv-move-progress">
          <div className="hv-ring" data-done={phase === 'sent' || undefined}>
            <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
              <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
              <circle
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke="rgb(187,176,255)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(progress / 100) * 175.93} 175.93`}
                transform="rotate(-90 32 32)"
              />
            </svg>
            {phase === 'sent' ? (
              <span className="hv-ring-check">
                <CheckIcon />
              </span>
            ) : null}
          </div>
          <div className="hv-progress-label">
            {phase === 'sent' ? 'Sent' : 'Sending'}
          </div>
          <div className="hv-progress-sub">
            {phase === 'sent'
              ? `${formatAmount(Number(amount))} ${source?.ticker ?? ''}`
              : 'Confirming locally'}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Panel() {
  useSettings();
  const wallet = useWallet();
  const {
    state,
    open,
    setOpen,
    unlocked,
    setUnlocked,
    setBalance,
    setFiatValue,
    transfer,
    restore,
  } = usePortfolio();

  const [step, setStep] = useState('pin');
  const [attempts, setAttempts] = useState(0);
  const [pinEpoch, setPinEpoch] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [lockedFiat, setLockedFiat] = useState(false);
  const [fiatDraft, setFiatDraft] = useState(null);
  const [restored, setRestored] = useState(false);

  // The draft text lives in a ref as well as in state: the commit runs on blur
  // and must read the exact string that was typed, not a value React may not
  // have flushed yet.
  const draftsRef = useRef({});

  const setDraft = useCallback((accountId, text) => {
    draftsRef.current = { ...draftsRef.current, [accountId]: text };
    setDrafts(draftsRef.current);
  }, []);

  const accounts = state?.accounts ?? [];
  const total = totalFiat(accounts).toNumber();

  const walletMode = Boolean(wallet.hasWallet);
  const walletAccounts = wallet.accounts;
  const walletTotal = walletAccounts.reduce((sum, account) => sum + fiatValue(account), 0);
  const shownAccounts = walletMode ? walletAccounts : accounts;
  const shownTotal = walletMode ? walletTotal : total;

  // The shipped screens update from the same context, so a top-up lands on Home,
  // Accounts and the detail sheet without a reload.
  const loadWallet = wallet.loadAccounts;

  useEffect(() => {
    if (!open || !walletMode) return;
    loadWallet().catch(() => {});
  }, [open, walletMode, loadWallet]);

  const addFunds = useCallback(async (id, amount) => {
    await walletApi.addFunds(id, amount);
    await loadWallet();
  }, [loadWallet]);

  const clearFunds = useCallback(async (id) => {
    await walletApi.clearFunds(id);
    await loadWallet();
  }, [loadWallet]);

  // The chord opens the panel from any route. Nothing else changes: no toast,
  // no route change, no focus ring on the screen underneath.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!event.ctrlKey || !event.altKey || !event.shiftKey) return;
      if (event.code !== CHORD.code) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [setOpen]);

  useEffect(() => {
    if (open) return;
    setStep(unlocked ? 'main' : 'pin');
    draftsRef.current = {};
    setDrafts({});
    setFiatDraft(null);
    setRestored(false);
  }, [open, unlocked]);

  useEffect(() => {
    if (open && unlocked) setStep('main');
  }, [open, unlocked]);

  const close = useCallback(() => {
    setOpen(false);
    setUnlocked(false);
    setAttempts(0);
    setStep('pin');
  }, [setOpen, setUnlocked]);

  const submitPin = useCallback(async (value) => {
    if (!state) return;
    const hash = await digest(value);
    if (equal(hash, state.pinHash)) {
      setAttempts(0);
      setUnlocked(true);
      setStep('main');
      return;
    }
    const next = attempts + 1;
    if (next >= MAX_PIN_ATTEMPTS) {
      close();
      return;
    }
    setAttempts(next);
    // Clear the field so the same six digits can be entered again.
    setPinEpoch((current) => current + 1);
  }, [state, attempts, close, setUnlocked]);

  const commitBalance = useCallback((accountId) => {
    const text = draftsRef.current[accountId];
    if (text === undefined) return;
    if (new BigNumber(text || 0).isFinite()) setBalance(accountId, text || '0');
    const copy = { ...draftsRef.current };
    delete copy[accountId];
    draftsRef.current = copy;
    setDrafts(copy);
  }, [setBalance]);

  const commitFiat = useCallback(() => {
    if (fiatDraft === null) return;
    if (new BigNumber(fiatDraft || 0).isFinite()) setFiatValue(fiatDraft || '0');
    setFiatDraft(null);
  }, [fiatDraft, setFiatValue]);

  if (!open) return null;

  return (
    <div className="hv-layer" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close();
    }}>
      {step === 'pin' ? <PinGate key={pinEpoch} onSubmit={submitPin} onClose={close} /> : null}

      {step === 'main' ? (
        <div className="hv-dialog hv-dialog-main" role="dialog" aria-label="Portfolio">
          <div className="hv-head">
            <div className="hv-head-text">
              <div className="hv-head-title">Portfolio</div>
              <div className="hv-head-total">{formatFiat(shownTotal)}</div>
            </div>
            <button type="button" className="hv-icon-button" onClick={close} aria-label="Close">
              <CloseIcon />
            </button>
          </div>

          <div className="hv-rows">
            {shownAccounts.map((account) => (
              <BalanceRow
                key={account.id}
                account={account}
                draft={drafts[account.id]}
                onChange={(id, text) => setDraft(id, text)}
                onCommit={commitBalance}
                fiat={walletMode ? fiatValue(account) : undefined}
                formatted={walletMode ? formatAmount(account.balance ?? '0', 8) : undefined}
                readOnly={walletMode}
              />
            ))}
          </div>

          <div className="hv-foot">
            {!walletMode ? (
              <div className="hv-lock">
                <button
                  type="button"
                  className="hv-toggle"
                  data-on={lockedFiat || undefined}
                  onClick={() => {
                    setLockedFiat((current) => !current);
                    setFiatDraft(null);
                  }}
                  aria-label="Lock fiat value"
                >
                  <span className="hv-toggle-knob" />
                </button>
                <span className="hv-lock-label">Lock fiat value</span>
                {lockedFiat ? (
                  <input
                    className="hv-fiat-input"
                    type="text"
                    inputMode="decimal"
                    spellCheck={false}
                    autoComplete="off"
                    value={fiatDraft ?? total.toFixed(2)}
                    onChange={(event) => setFiatDraft(event.target.value)}
                    onBlur={commitFiat}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                    aria-label="Portfolio value"
                  />
                ) : null}
              </div>
            ) : null}

            <div className="hv-actions">
              {walletMode ? (
                <button
                  type="button"
                  className="hv-primary"
                  onClick={() => setStep('fund')}
                  disabled={walletAccounts.length === 0}
                >
                  Add funds
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="hv-secondary"
                    onClick={() => {
                      restore();
                      setRestored(true);
                      window.setTimeout(() => setRestored(false), 1400);
                    }}
                    disabled={!state?.snapshot}
                  >
                    {restored ? 'Restored' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    className="hv-primary"
                    onClick={() => setStep('move')}
                    disabled={!accounts.some((account) => Number(account.balance) > 0)}
                  >
                    Move funds
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {step === 'move' && !walletMode ? (
        <MoveFunds
          accounts={accounts}
          onTransfer={transfer}
          onCancel={close}
          onFinish={() => setStep('main')}
        />
      ) : null}

      {step === 'fund' && walletMode ? (
        <AddFunds
          accounts={walletAccounts}
          onAdd={addFunds}
          onClear={clearFunds}
          onClose={() => setStep('main')}
        />
      ) : null}
    </div>
  );
}
