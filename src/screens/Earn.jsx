import React, { useState } from 'react';
import { ChevronRightIcon } from '../components/Icons';
import earn from '../data/earn.json';
import {
  EarnAssetSheet,
  EarnCalcSheet,
  EarnCatalogueSheet,
  EarnInfoSheet,
} from '../earn/sheets';

// The Earn route in the shipped build hosts a remote view at 836x625. This is
// that view's markup rebuilt at the same measurements: header, two asset
// carousels and the explainer list.

function RewardsIcon() {
  return (
    <svg fill="none" viewBox="0 0 16 16" className="icon-24" aria-hidden="true">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        d="M14 2 2 14m11.6-2.4a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6.4 4.4a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"
      />
    </svg>
  );
}

function TimeIcon() {
  return (
    <svg fill="none" viewBox="0 0 16 16" className="icon-24" aria-hidden="true">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 2v12M9.445 2.947 8 4.387 6.552 2.941m6.781 1.979L2.667 11.08m10.426-4.355-1.98-.533.527-1.98M2.902 9.273l1.973.527-.533 1.973M2.667 4.92l10.666 6.16M2.902 6.725l1.973-.533-.533-1.98m8.751 5.061-1.98.527.527 1.973m-5.085 1.274 1.44-1.447 1.44 1.44"
      />
    </svg>
  );
}

function SecurityIcon() {
  return (
    <svg fill="none" viewBox="0 0 16 16" className="icon-24" aria-hidden="true">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.118 7.549c.06.06.06.166 0 .233a.18.18 0 0 1-.24 0 .17.17 0 0 1 0-.24.16.16 0 0 1 .233 0m2.669.007c.06.06.06.166 0 .233a.18.18 0 0 1-.24 0 .17.17 0 0 1 0-.24.16.16 0 0 1 .233 0m-5.322.007c.06.06.06.166 0 .233a.18.18 0 0 1-.24 0 .17.17 0 0 1 0-.24.16.16 0 0 1 .234 0m7.888-.087c0 3.027-2.28 5.858-5.333 6.545-3.058-.693-5.333-3.52-5.333-6.545V4.82c0-.546.326-1.033.766-1.213l3.334-1.364c.806-.333 1.646-.333 2.4-.027l3.333 1.36c.5.2.827.687.827 1.234v2.627z"
      />
    </svg>
  );
}

const EXPLAINERS = [
  { label: 'Rewards', icon: <RewardsIcon /> },
  { label: 'Time Commitment', icon: <TimeIcon /> },
  { label: 'Security', icon: <SecurityIcon /> },
];

function AssetCard({ item, onOpen }) {
  return (
    <div className="earn-card">
      <button type="button" className="earn-card-button" onClick={() => onOpen(item)}>
        <span className="earn-card-icon">
          <span className="earn-card-media">
            <span className="earn-card-coin">
              <img src={`../static/coins/earn/${item.ticker}.png`} alt="" draggable="false" />
            </span>
            {item.network ? (
              <span className="earn-card-net">
                <img src={`../static/coins/earn/${item.network}.png`} alt="" draggable="false" />
              </span>
            ) : null}
          </span>
        </span>
        <span className="earn-card-text">
          <span className="earn-card-name">{item.name}</span>
          <span className="earn-card-rate-row">
            <span className="earn-card-rate">{item.rate}</span>
          </span>
        </span>
      </button>
    </div>
  );
}

function ViewAllCard({ onOpen }) {
  return (
    <div className="earn-card">
      <button type="button" className="earn-card-button earn-card-button--center" onClick={onOpen}>
        <span className="earn-card-icon">
          <ChevronRightIcon />
        </span>
      </button>
    </div>
  );
}

export default function Earn() {
  const [modal, setModal] = useState(null);
  const crowd = earn.crowdFavorites.items;
  const stablecoins = earn.topStablecoins.items;
  const all = [...crowd, ...stablecoins];
  const openCatalogue = (title, items) => setModal({ type: 'catalogue', title, items });

  return (
    <div className="page earn-page">
      <div className="earn-inner">
        <header className="earn-head">
          <nav className="earn-nav">
            <h1 className="earn-crumb">Earn</h1>
          </nav>
          <div className="earn-hero">
            <h1 className="earn-title">Make your assets earn for you</h1>
            <p className="earn-sub">Join 2 million people who have deposited.</p>
          </div>
          <div className="earn-actions">
            <button
              type="button"
              className="button-primary"
              onClick={() => openCatalogue('Start earning rewards', all)}
            >
              <span>Start earning rewards</span>
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setModal({ type: 'calc', item: null })}
            >
              <span>Simulate rewards</span>
            </button>
          </div>
          <div className="earn-divider" />
        </header>

        <section className="earn-section">
          <div className="earn-section-head">
            <button
              type="button"
              className="earn-section-title"
              onClick={() => openCatalogue('Crowd favorites', crowd)}
            >
              Crowd favorites
            </button>
            <span className="earn-count">({earn.crowdFavorites.total})</span>
            <span className="earn-chevron">
              <ChevronRightIcon />
            </span>
          </div>
          <div className="earn-strip">
            {crowd.map((item) => (
              <AssetCard
                key={`${item.ticker}-${item.name}`}
                item={item}
                onOpen={(asset) => setModal({ type: 'asset', item: asset })}
              />
            ))}
            <ViewAllCard onOpen={() => openCatalogue('Crowd favorites', crowd)} />
          </div>
        </section>

        <section className="earn-section">
          <div className="earn-section-head">
            <button
              type="button"
              className="earn-section-title"
              onClick={() => openCatalogue('Top stablecoins', stablecoins)}
            >
              Top stablecoins
            </button>
          </div>
          <div className="earn-strip">
            {stablecoins.map((item, index) => (
              <AssetCard
                key={`${item.ticker}-${index}`}
                item={item}
                onOpen={(asset) => setModal({ type: 'asset', item: asset })}
              />
            ))}
          </div>
        </section>

        <section className="earn-section earn-section--how">
          <div className="earn-section-head">
            <button
              type="button"
              className="earn-section-title"
              onClick={() => setModal({ type: 'info', label: 'Rewards' })}
            >
              How does it work?
            </button>
          </div>
          <div className="earn-rows">
            {EXPLAINERS.map((row) => (
              <button
                type="button"
                className="earn-row"
                key={row.label}
                onClick={() => setModal({ type: 'info', label: row.label })}
              >
                <span className="earn-row-icon">{row.icon}</span>
                <span className="earn-row-label">{row.label}</span>
                <span className="earn-row-chevron">
                  <ChevronRightIcon />
                </span>
              </button>
            ))}
          </div>
        </section>

        <p className="earn-disclaimer">{earn.disclaimer}</p>
      </div>

      {modal?.type === 'catalogue' ? (
        <EarnCatalogueSheet
          title={modal.title}
          items={modal.items}
          onSelect={(item) => setModal({ type: 'asset', item })}
          onClose={() => setModal(null)}
        />
      ) : null}
      {modal?.type === 'asset' ? (
        <EarnAssetSheet
          item={modal.item}
          onClose={() => setModal(null)}
          onSimulate={(item) => setModal({ type: 'calc', item })}
        />
      ) : null}
      {modal?.type === 'calc' ? (
        <EarnCalcSheet
          initialItem={modal.item || null}
          crowd={crowd}
          stablecoins={stablecoins}
          onClose={() => setModal(null)}
          onOpenAsset={(item) => setModal({ type: 'asset', item })}
        />
      ) : null}
      {modal?.type === 'info' ? (
        <EarnInfoSheet label={modal.label} onClose={() => setModal(null)} />
      ) : null}
    </div>
  );
}
