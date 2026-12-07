import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CardOutlineIcon, CardsStackIcon } from '../components/Icons';
import { Sheet } from '../wallet/ui';

// Card: hero copy, two actions, then the product panel. Geometry read from the
// live route; the 3D wallet render is the shipped webp.
const CARD_PROGRAM = 'https://www.ledger.com/card-program';
const CL_CARD = 'https://www.withcl.com';
const SPEND_CARD = 'https://www.ledger.com/mercuryo-spend';

function CardHelpSheet({ onClose }) {
  return createPortal(
    <Sheet title="Manage your card" subtitle="Card accounts are issued and hosted by the card programme." onClose={onClose} width={460}>
      <p className="w-copy">
        Ledger Wallet can hold the crypto you fund a card with, but the card balance and its KYC record live with the
        issuer. Open your programme below.
      </p>
      <div className="cardx-providers">
        <a className="cardx-provider" href={CL_CARD} target="_blank" rel="noreferrer">
          <span>
            <span className="cardx-provider-name">CL Card</span>
            <span className="cardx-provider-note">Provided by Baanx · US, EEA, UK and LATAM</span>
          </span>
          <span aria-hidden="true">↗</span>
        </a>
        <a className="cardx-provider" href={SPEND_CARD} target="_blank" rel="noreferrer">
          <span>
            <span className="cardx-provider-name">Spend card</span>
            <span className="cardx-provider-note">Powered by Mercuryo · EEA</span>
          </span>
          <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className="cardx-note">
        To fund a card from this wallet, open the account, choose Receive and send only the assets the card programme
        supports. Card issuers may require identity verification and regional eligibility.
      </p>
      <a className="w-button w-button-primary cardx-support" href="https://support.ledger.com" target="_blank" rel="noreferrer">
        Open Ledger support
      </a>
    </Sheet>,
    document.body,
  );
}

export default function Card() {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="page card-page">
      <div className="route-head">
        <h1 className="page-title">Card</h1>
      </div>

      <div className="card-hero">
        <span className="card-hero-title">Spend your crypto</span>
        <span className="card-hero-sub">Pay online or in stores with a crypto card.</span>
        <div className="card-hero-actions">
          <button
            type="button"
            className="card-action-primary"
            onClick={() => window.open(CARD_PROGRAM, '_blank', 'noopener,noreferrer')}
          >
            <CardsStackIcon />
            <span>Explore Cards</span>
          </button>
          <button type="button" className="card-action-secondary" onClick={() => setHelpOpen(true)}>
            <CardOutlineIcon />
            <span>I have a card</span>
          </button>
        </div>
        <div className="card-divider" />
      </div>

      <div className="card-panel">
        <div className="card-panel-artcell">
          <img
            className="card-panel-art"
            src="../static/assets/cardWallet-db0f21fc81062c15.webp"
            alt=""
            draggable="false"
          />
        </div>
        <div className="card-panel-copy">
          <span className="card-panel-title">Spend crypto in real life</span>
          <span className="card-panel-body">Explore our crypto cards and find the one that suits you best.</span>
        </div>
      </div>

      {helpOpen ? <CardHelpSheet onClose={() => setHelpOpen(false)} /> : null}
    </div>
  );
}
