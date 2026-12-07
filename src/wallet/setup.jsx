import React, { useMemo, useState } from 'react';
import { wordlist } from '@scure/bip39/wordlists/english';
import { useWallet } from './context';
import { Button, ErrorLine, Field, PinInput, Sheet } from './ui';

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function Intro({ onCreate, onRestore }) {
  return (
    <>
      <div className="w-intro-art" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="64" height="64" fill="none">
          <rect x="6" y="14" width="52" height="36" rx="7" stroke="currentColor" strokeWidth="2.5" />
          <path d="M6 24h52" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="45" cy="38" r="6" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      </div>
      <p className="w-copy">
        Your wallet is self-custodial. The 24-word recovery phrase is the only way to restore it, and it never
        leaves this computer except in front of your eyes.
      </p>
      <div className="w-stack">
        <Button onClick={onCreate}>Create a new wallet</Button>
        <Button variant="secondary" onClick={onRestore}>Restore from recovery phrase</Button>
      </div>
      <p className="w-fineprint">
        Write the phrase on paper. Never photograph it, never store it in a cloud note, never type it into another
        app. Anyone holding the words holds the funds.
      </p>
    </>
  );
}

function PinStep({ onDone, onBack }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [phase, setPhase] = useState('first');
  const [error, setError] = useState('');

  const submitFirst = (value) => {
    if (value.length < 6) {
      setError('Use at least 6 digits.');
      return;
    }
    setError('');
    setPhase('second');
  };

  const submitSecond = (value) => {
    if (value !== first) {
      setError('The PINs do not match. Start again.');
      setFirst('');
      setSecond('');
      setPhase('first');
      return;
    }
    onDone(first);
  };

  return (
    <>
      <p className="w-copy">
        {phase === 'first'
          ? 'Choose a PIN for this wallet. It unlocks the encrypted seed on this computer.'
          : 'Enter the same PIN once more.'}
      </p>
      <PinInput
        key={phase}
        value={phase === 'first' ? first : second}
        onChange={phase === 'first' ? setFirst : setSecond}
        onComplete={phase === 'first' ? submitFirst : submitSecond}
      />
      <ErrorLine>{error}</ErrorLine>
      <div className="w-stack">
        <Button
          onClick={() => (phase === 'first' ? submitFirst(first) : submitSecond(second))}
          disabled={phase === 'first' ? first.length < 6 : second.length < 6}
        >
          Continue
        </Button>
        <Button variant="ghost" onClick={phase === 'first' ? onBack : () => { setPhase('first'); setSecond(''); }}>
          Back
        </Button>
      </div>
      <p className="w-fineprint">
        Three wrong entries do not erase a software wallet, but five lock it for five minutes. The PIN is never
        written to disk — only a verifier sealed with scrypt.
      </p>
    </>
  );
}

function PhraseStep({ words, onDone, onBack }) {
  const [index, setIndex] = useState(0);
  const [ack, setAck] = useState(false);
  const shown = words.split(' ');
  const last = index === shown.length - 1;

  return (
    <>
      <p className="w-copy">
        Write these 24 words in order. This is the only copy of the phrase; the app will not show it again
        without your PIN.
      </p>
      <div className="w-word-stage">
        <span className="w-word-index">{index + 1} / {shown.length}</span>
        <span className="w-word">{shown[index]}</span>
      </div>
      <div className="w-word-actions">
        <Button variant="secondary" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
          Previous
        </Button>
        <Button onClick={() => (last ? null : setIndex((i) => i + 1))} disabled={last}>
          Next word
        </Button>
      </div>
      <label className="w-check">
        <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} />
        <span>I wrote down all 24 words in order.</span>
      </label>
      <div className="w-stack">
        <Button onClick={onDone} disabled={!ack || !last}>Continue</Button>
        <Button variant="ghost" onClick={onBack}>Start over</Button>
      </div>
    </>
  );
}

function ConfirmStep({ words, onDone }) {
  const list = useMemo(() => words.split(' '), [words]);
  const questions = useMemo(() => {
    const positions = shuffle(list.map((_, index) => index)).slice(0, 4).sort((a, b) => a - b);
    return positions.map((position) => {
      const correct = list[position];
      const options = new Set([correct]);
      while (options.size < 6) options.add(wordlist[Math.floor(Math.random() * wordlist.length)]);
      return { position, correct, options: shuffle([...options]) };
    });
  }, [list]);

  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const question = questions[step];

  const pick = (word) => {
    if (word !== question.correct) {
      setError(`That is not word #${question.position + 1}. The phrase has not been confirmed.`);
      setStep(0);
      return;
    }
    setError('');
    if (step + 1 >= questions.length) onDone();
    else setStep(step + 1);
  };

  return (
    <>
      <p className="w-copy">Confirm the phrase. Pick the word at each position from the choices below.</p>
      <div className="w-confirm-progress">{step + 1} of {questions.length}</div>
      <div className="w-confirm-question">
        Word #{question.position + 1}
      </div>
      <div className="w-word-grid">
        {question.options.map((word) => (
          <button key={word} type="button" className="w-word-choice" onClick={() => pick(word)}>
            {word}
          </button>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}

function RestoreStep({ onDone, onBack }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const words = text.trim().split(/\s+/).filter(Boolean);

  return (
    <>
      <p className="w-copy">Enter the 12 or 24 words of your recovery phrase, separated by spaces.</p>
      <Field label="Recovery phrase" hint={`${words.length} words`}>
        <textarea
          className="w-textarea"
          rows={5}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="word one two three…"
        />
      </Field>
      <ErrorLine>{error}</ErrorLine>
      <div className="w-stack">
        <Button
          onClick={() => {
            if (![12, 15, 18, 21, 24].includes(words.length)) {
              setError('A recovery phrase has 12, 15, 18, 21 or 24 words.');
              return;
            }
            onDone(text);
          }}
          disabled={words.length === 0}
        >
          Continue
        </Button>
        <Button variant="ghost" onClick={onBack}>Back</Button>
      </div>
    </>
  );
}

export default function SetupSheet() {
  const { closeSheet, openSheet, create, restore, confirmBackup } = useWallet();
  const [mode, setMode] = useState('intro');
  const [pin, setPin] = useState('');
  const [mnemonic, setMnemonic] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const finish = async (continueTo) => {
    setBusy(true);
    try {
      if (mnemonic) await confirmBackup();
      setMnemonic('');
      closeSheet();
      if (continueTo) window.setTimeout(() => openSheet(continueTo), 60);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  const doCreate = async (chosenPin) => {
    setBusy(true);
    setError('');
    try {
      const words = await create(chosenPin);
      setPin(chosenPin);
      setMnemonic(words);
      setMode('phrase');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async (text) => {
    setBusy(true);
    setError('');
    try {
      await restore(text, pin);
      await finish('add');
    } catch (cause) {
      setError(cause.message);
      setMode('restore');
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'intro' ? 'Set up your wallet'
      : mode === 'pin' ? 'Set a PIN'
        : mode === 'phrase' ? 'Recovery phrase'
          : mode === 'confirm' ? 'Confirm the phrase'
            : 'Restore a wallet';

  return (
    <Sheet title={title} onClose={closeSheet} width={480}>
      <ErrorLine>{error}</ErrorLine>
      {mode === 'intro' ? (
        <Intro
          onCreate={() => setMode('pin')}
          onRestore={() => { setMode('restore'); setError(''); }}
        />
      ) : null}
      {mode === 'pin' ? (
        <PinStep
          onDone={doCreate}
          onBack={() => setMode('intro')}
        />
      ) : null}
      {mode === 'phrase' ? (
        <PhraseStep
          words={mnemonic}
          onDone={() => setMode('confirm')}
          onBack={() => setMode('intro')}
        />
      ) : null}
      {mode === 'confirm' ? (
        <ConfirmStep words={mnemonic} onDone={() => finish('add')} />
      ) : null}
      {mode === 'restore' ? (
        pin ? (
          <RestoreStep onDone={doRestore} onBack={() => setPin('')} />
        ) : (
          <PinStep
            onDone={(value) => setPin(value)}
            onBack={() => setMode('intro')}
          />
        )
      ) : null}
      {busy ? <div className="w-busy">Working…</div> : null}
    </Sheet>
  );
}
