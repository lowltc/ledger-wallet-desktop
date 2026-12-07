import React, { useEffect, useRef, useState } from 'react';

export function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"
      />
    </svg>
  );
}

export function ChevronLeft() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="M10 3.5 5.5 8l4.5 4.5" />
    </svg>
  );
}

export function CoinIcon({ ticker, size = 36 }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [ticker]);
  if (failed) {
    return <span className="w-coin w-coin-fallback" style={{ width: size, height: size }}>{String(ticker).slice(0, 1)}</span>;
  }
  return (
    <img
      className="w-coin"
      style={{ width: size, height: size }}
      src={`../static/coins/${String(ticker).toUpperCase()}.png`}
      alt=""
      draggable="false"
      onError={() => setFailed(true)}
    />
  );
}

export function Sheet({ title, subtitle, onClose, children, footer, width = 460, onBack }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="w-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="w-sheet" style={{ width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="w-sheet-head">
          <div className="w-sheet-head-left">
            {onBack ? (
              <button type="button" className="w-icon-button" onClick={onBack} aria-label="Back">
                <ChevronLeft />
              </button>
            ) : null}
            <div>
              <div className="w-sheet-title">{title}</div>
              {subtitle ? <div className="w-sheet-subtitle">{subtitle}</div> : null}
            </div>
          </div>
          <button type="button" className="w-icon-button" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="w-sheet-body">{children}</div>
        {footer ? <div className="w-sheet-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Button({ children, variant = 'primary', ...rest }) {
  return (
    <button type="button" className={`w-button w-button-${variant}`} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="w-field">
      <span className="w-field-label">{label}</span>
      {children}
      {hint ? <span className="w-field-hint">{hint}</span> : null}
    </label>
  );
}

export function PinInput({ value, onChange, onComplete, length = 6, autoFocus = true, disabled }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!autoFocus) return undefined;
    const timer = window.setTimeout(() => ref.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);

  const change = (event) => {
    const next = event.target.value.replace(/[^0-9]/g, '').slice(0, length);
    onChange(next);
    if (next.length === length) onComplete?.(next);
  };

  return (
    <div className="w-pin-wrap">
      <div className="w-pin-slots" data-filled={value.length || undefined}>
        {Array.from({ length }).map((_, index) => (
          <span key={index} className="w-pin-slot" data-on={index < value.length || undefined} />
        ))}
      </div>
      <input
        ref={ref}
        className="w-pin-input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        value={value}
        disabled={disabled}
        onChange={change}
        aria-label="PIN"
      />
    </div>
  );
}

export function Spinner({ size = 18 }) {
  return (
    <span className="w-spinner" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size}>
        <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
        <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite" />
        </path>
      </svg>
    </span>
  );
}

export function ErrorLine({ children }) {
  if (!children) return null;
  return <div className="w-error">{children}</div>;
}

export function Empty({ title, sub }) {
  return (
    <div className="w-empty">
      <div className="w-empty-title">{title}</div>
      {sub ? <div className="w-empty-sub">{sub}</div> : null}
    </div>
  );
}
