import React, { useEffect, useRef, useState } from 'react';

// Gates the renderer when the Password lock setting is enabled. The verifier
// lives in the main process; this component only carries the typed password
// across IPC and never stores it.
export default function AuthGate({ children }) {
  const [phase, setPhase] = useState('loading');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    let alive = true;
    window.api?.appLock?.status?.().then((status) => {
      if (!alive) return;
      setPhase(status?.enabled ? 'locked' : 'open');
    }).catch(() => {
      if (alive) setPhase('open');
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (phase === 'locked') {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase]);

  const unlock = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await window.api.appLock.verify(password);
      if (result?.ok) {
        setPassword('');
        setPhase('open');
      } else {
        setError('That password is not correct.');
        setPassword('');
        inputRef.current?.focus();
      }
    } catch {
      setError('The password could not be checked.');
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'loading') return <div className="app-lock app-lock-boot" aria-busy="true" />;

  if (phase === 'locked') {
    return (
      <div className="app-lock">
        <form
          className="app-lock-card"
          onSubmit={(event) => { event.preventDefault(); unlock(); }}
        >
          <img className="app-lock-mark" src="../static/assets/sidebar-logo.png" alt="" draggable="false" />
          <h1 className="app-lock-title">Welcome back</h1>
          <p className="app-lock-copy">Enter the password that protects this Ledger Wallet installation.</p>
          <label className="app-lock-field">
            <span>Password</span>
            <input
              ref={inputRef}
              type="password"
              value={password}
              autoComplete="current-password"
              spellCheck={false}
              onChange={(event) => setPassword(event.target.value)}
              aria-label="Password"
            />
          </label>
          {error ? <div className="app-lock-error" role="alert">{error}</div> : null}
          <button type="submit" className="app-lock-submit" disabled={!password || busy}>
            {busy ? 'Checking…' : 'Unlock'}
          </button>
        </form>
      </div>
    );
  }

  return children;
}
