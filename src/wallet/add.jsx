import React, { useMemo, useState } from 'react';
import { useWallet } from './context';
import { useSettings } from '../settings/context';
import { hiddenTokenSet } from '../settings/store';
import { Button, CoinIcon, ErrorLine, Field, Sheet, Spinner } from './ui';

export default function AddAccountSheet() {
  const { accounts, supported, addAccount, closeSheet, openSheet } = useWallet();
  useSettings();
  const hidden = hiddenTokenSet();
  const visibleAssets = supported.filter((asset) => !hidden.has(String(asset.ticker).toUpperCase()));
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const counts = useMemo(() => {
    const map = {};
    for (const account of accounts) map[account.ticker] = (map[account.ticker] || 0) + 1;
    return map;
  }, [accounts]);

  const add = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const account = await addAccount(selected, name);
      setCreated(account);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Sheet title="Account added" onClose={closeSheet} width={440}>
        <div className="w-added">
          <CoinIcon ticker={created.ticker} size={48} />
          <div className="w-added-name">{created.name}</div>
          <div className="w-address-block">
            <div className="w-address-text">{created.address}</div>
          </div>
        </div>
        <div className="w-stack">
          <Button onClick={() => { closeSheet(); openSheet('receive', { accountId: created.id }); }}>
            Receive to this account
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              closeSheet();
              openSheet('detail', { accountId: created.id });
            }}
          >
            View account
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Add account" subtitle="Each account derives its own address from the wallet seed." onClose={closeSheet} width={480}>
      <div className="w-asset-list">
        {visibleAssets.length === 0 ? (
          <p className="w-copy">Every supported asset is hidden. Restore one in Settings → Accounts → Hidden tokens.</p>
        ) : null}
        {visibleAssets.map((asset) => {
          const count = counts[asset.ticker] || 0;
          return (
            <button
              key={asset.ticker}
              type="button"
              className="w-asset-row"
              data-active={selected === asset.ticker || undefined}
              onClick={() => { setSelected(asset.ticker); setName(`${asset.name} ${count + 1}`); }}
            >
              <CoinIcon ticker={asset.ticker} size={36} />
              <span className="w-asset-meta">
                <span className="w-asset-name">{asset.name}</span>
                <span className="w-asset-sub">{asset.ticker}{count ? ` · ${count} account${count > 1 ? 's' : ''}` : ''}</span>
              </span>
              {selected === asset.ticker ? <span className="w-asset-check">✓</span> : null}
            </button>
          );
        })}
      </div>

      {selected ? (
        <Field label="Account name">
          <input
            className="w-input"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </Field>
      ) : null}

      <ErrorLine>{error}</ErrorLine>
      <div className="w-stack">
        <Button onClick={add} disabled={!selected || busy}>
          {busy ? <Spinner /> : 'Add account'}
        </Button>
        <button type="button" className="w-link-button" onClick={() => { closeSheet(); openSheet('manage'); }}>
          Wallet settings
        </button>
      </div>
    </Sheet>
  );
}
