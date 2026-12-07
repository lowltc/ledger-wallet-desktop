import React, { useRef, useState } from 'react';
import { useWallet } from './context';
import { Button, ErrorLine, PinInput, Sheet, Spinner } from './ui';
import SetupSheet from './setup';
import ReceiveSheet from './receive';
import SendSheet from './send';
import AddAccountSheet from './add';
import AccountDetailSheet from './detail';
import ManageSheet from './manage';
import BuySellSheet from './buysell';
import ActivitySheet from './activity';

function UnlockSheet({ then }) {
  const { closeSheet, unlock, hasWallet } = useWallet();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (code) => {
    setBusy(true);
    setError('');
    try {
      await unlock(code);
      closeSheet();
      if (then) window.setTimeout(() => then(), 80);
    } catch (cause) {
      setError(cause.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Unlock wallet" subtitle="Enter your PIN to open the encrypted vault." onClose={closeSheet} width={420}>
      <PinInput value={pin} onChange={setPin} onComplete={submit} disabled={busy} />
      <ErrorLine>{error}</ErrorLine>
      {busy ? <div className="w-busy"><Spinner /> Unlocking…</div> : null}
      <div className="w-stack">
        <Button onClick={() => submit(pin)} disabled={pin.length < 6 || busy}>Unlock</Button>
      </div>
      {!hasWallet ? <p className="w-fineprint">No wallet exists on this computer yet.</p> : null}
    </Sheet>
  );
}

// Every wallet surface is gated the same way: a missing vault opens setup, a
// locked vault opens unlock, and the request resumes once the gate is passed.
export default function WalletLayer() {
  const { sheet, closeSheet, openSheet, hasWallet, unlocked } = useWallet();
  const gatedSetup = useRef(false);
  if (!sheet) {
    gatedSetup.current = false;
    return null;
  }

  const { type } = sheet;
  if (type === 'setup') return <SetupSheet />;

  // A gated request (Add account, Receive, ...) opens setup first. Keep the
  // setup mounted for the whole ceremony even after the vault exists, otherwise
  // the layer would swap to the requested sheet and discard the phrase steps.
  if (!hasWallet || gatedSetup.current) {
    gatedSetup.current = true;
    return <SetupSheet />;
  }

  if (!unlocked && type !== 'unlock') {
    return (
      <UnlockSheet
        then={() => openSheet(type, sheet)}
      />
    );
  }

  switch (type) {
    case 'unlock':
      return <UnlockSheet />;
    case 'receive':
      return <ReceiveSheet accountId={sheet.accountId} />;
    case 'send':
      return <SendSheet accountId={sheet.accountId} />;
    case 'add':
      return <AddAccountSheet />;
    case 'detail':
      return <AccountDetailSheet accountId={sheet.accountId} />;
    case 'manage':
      return <ManageSheet initialView={sheet.view} />;
    case 'buysell':
      return <BuySellSheet mode={sheet.mode} ticker={sheet.ticker} accountId={sheet.accountId} />;
    case 'activity':
      return <ActivitySheet />;
    default:
      return null;
  }
}
