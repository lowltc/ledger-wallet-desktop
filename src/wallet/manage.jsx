import React, { useState } from 'react';
import { walletApi } from './api';
import { useWallet } from './context';
import { Button, ErrorLine, Field, PinInput, Sheet, Spinner } from './ui';
import { formatAmount } from './format';

function BackupPanel({ onClose }) {
  const [pin, setPin] = useState('');
  const [words, setWords] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reveal = async (code) => {
    setBusy(true);
    setError('');
    try {
      const result = await walletApi.backup(code);
      if (!result?.ok) {
        setError('That PIN is not correct.');
        setPin('');
        return;
      }
      setWords(result.mnemonic);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  if (words) {
    return (
      <>
        <p className="w-copy">These words restore the wallet on any compatible application. Nobody else should see them.</p>
        <div className="w-reveal-grid">
          {words.split(' ').map((word, index) => (
            <div className="w-reveal-word" key={`${index}:${word}`}>
              <span className="w-reveal-index">{index + 1}</span>
              <span>{word}</span>
            </div>
          ))}
        </div>
        <div className="w-stack">
          <Button onClick={onClose}>Done</Button>
        </div>
        <p className="w-fineprint">The phrase is shown from the encrypted vault and is never written to the state file.</p>
      </>
    );
  }

  return (
    <>
      <p className="w-copy">Enter your PIN to reveal the recovery phrase.</p>
      <PinInput value={pin} onChange={setPin} onComplete={reveal} disabled={busy} />
      <ErrorLine>{error}</ErrorLine>
      {busy ? <div className="w-busy"><Spinner /> Opening the vault…</div> : null}
      <div className="w-stack">
        <Button onClick={() => reveal(pin)} disabled={pin.length < 6 || busy}>Reveal phrase</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </>
  );
}

function ChangePinPanel({ onDone }) {
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (newPin !== again) {
      setError('The new PINs do not match.');
      return;
    }
    if (newPin.length < 6) {
      setError('Use at least 6 digits.');
      return;
    }
    setBusy(true);
    try {
      const result = await walletApi.changePin(oldPin, newPin);
      if (!result?.ok) throw new Error('The current PIN is not correct.');
      onDone();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Field label="Current PIN">
        <input
          className="w-input w-mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={oldPin}
          onChange={(event) => setOldPin(event.target.value.replace(/[^0-9]/g, '').slice(0, 12))}
        />
      </Field>
      <Field label="New PIN">
        <input
          className="w-input w-mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={newPin}
          onChange={(event) => setNewPin(event.target.value.replace(/[^0-9]/g, '').slice(0, 12))}
        />
      </Field>
      <Field label="Confirm new PIN">
        <input
          className="w-input w-mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={again}
          onChange={(event) => setAgain(event.target.value.replace(/[^0-9]/g, '').slice(0, 12))}
        />
      </Field>
      <ErrorLine>{error}</ErrorLine>
      <div className="w-stack">
        <Button onClick={submit} disabled={!oldPin || newPin.length < 6 || busy}>
          {busy ? <Spinner /> : 'Change PIN'}
        </Button>
      </div>
    </>
  );
}

export default function ManageSheet({ initialView = 'overview' }) {
  const { status, accounts, lock, reload, closeSheet } = useWallet();
  const [view, setView] = useState(initialView);
  const [autoLock, setAutoLock] = useState(status?.autoLockMinutes || 5);
  const [error, setError] = useState('');
  const [wipePin, setWipePin] = useState('');
  const [wipeText, setWipeText] = useState('');
  const [busy, setBusy] = useState(false);

  const saveAutoLock = async (minutes) => {
    setAutoLock(minutes);
    try {
      await walletApi.setAutoLock(minutes);
    } catch (cause) {
      setError(cause.message);
    }
  };

  const wipe = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await walletApi.wipe(wipePin);
      if (!result?.ok) throw new Error('That PIN is not correct.');
      await reload();
      closeSheet();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  if (view === 'backup') {
    return (
      <Sheet title="Recovery phrase" onClose={() => setView('overview')} onBack={() => setView('overview')} width={480}>
        <BackupPanel onClose={() => setView('overview')} />
      </Sheet>
    );
  }

  if (view === 'changePin') {
    return (
      <Sheet
        title="Change PIN"
        subtitle="Re-seals the vault with a new key."
        onClose={() => setView('overview')}
        onBack={() => setView('overview')}
        width={440}
      >
        <ChangePinPanel onDone={() => { setView('overview'); reload(); }} />
      </Sheet>
    );
  }

  if (view === 'wipe') {
    return (
      <Sheet title="Reset wallet" onClose={() => setView('overview')} onBack={() => setView('overview')} width={460}>
        <p className="w-copy">
          This removes the encrypted vault and every account from this computer. The funds stay on-chain; the only
          way back is the 24-word phrase.
        </p>
        <Field label="Confirm with PIN">
          <input
            className="w-input w-mono"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={wipePin}
            onChange={(event) => setWipePin(event.target.value.replace(/[^0-9]/g, '').slice(0, 12))}
          />
        </Field>
        <Field label="Type RESET to confirm">
          <input
            className="w-input"
            value={wipeText}
            onChange={(event) => setWipeText(event.target.value)}
            placeholder="RESET"
            spellCheck={false}
          />
        </Field>
        <ErrorLine>{error}</ErrorLine>
        <div className="w-stack">
          <Button variant="danger" onClick={wipe} disabled={wipeText !== 'RESET' || wipePin.length < 6 || busy}>
            {busy ? <Spinner /> : 'Reset wallet'}
          </Button>
          <Button variant="ghost" onClick={() => setView('overview')}>Cancel</Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Wallet settings" subtitle={`${accounts.length} account${accounts.length === 1 ? '' : 's'}`} onClose={closeSheet} width={480}>
      <div className="w-manage-status">
        <span className="w-manage-dot" data-ok="true" />
        <div>
          <div className="w-manage-name">Self-custody wallet</div>
          <div className="w-manage-sub">
            {status?.backedUp ? 'Recovery phrase confirmed' : 'Recovery phrase not confirmed yet'}
          </div>
        </div>
      </div>

      <div className="w-manage-list">
        <button type="button" className="w-manage-row" onClick={() => setView('backup')}>
          <span>Recovery phrase</span>
          <span className="w-manage-chevron">›</span>
        </button>
        <button type="button" className="w-manage-row" onClick={() => setView('changePin')}>
          <span>Change PIN</span>
          <span className="w-manage-chevron">›</span>
        </button>
        <button type="button" className="w-manage-row" onClick={() => { lock(); closeSheet(); }}>
          <span>Lock wallet</span>
          <span className="w-manage-chevron">›</span>
        </button>
        <div className="w-manage-row w-manage-static">
          <span>Auto-lock</span>
          <select
            className="w-select w-select-inline"
            value={autoLock}
            onChange={(event) => saveAutoLock(Number(event.target.value))}
          >
            <option value={1}>After 1 minute</option>
            <option value={5}>After 5 minutes</option>
            <option value={15}>After 15 minutes</option>
            <option value={30}>After 30 minutes</option>
            <option value={60}>After 1 hour</option>
          </select>
        </div>
        <button type="button" className="w-manage-row w-manage-danger" onClick={() => setView('wipe')}>
          <span>Reset wallet</span>
          <span className="w-manage-chevron">›</span>
        </button>
      </div>

      <ErrorLine>{error}</ErrorLine>
      <p className="w-fineprint">
        The vault on this computer is sealed with scrypt and AES-256-GCM. Five wrong PIN entries lock it for five
        minutes; the attempt counter survives a restart.
      </p>
    </Sheet>
  );
}
