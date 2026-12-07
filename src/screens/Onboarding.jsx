import React, { useEffect, useRef, useState } from 'react';

// First run: the welcome carousel, then the analytics consent. Both are the
// shipped screens; geometry and copy are measured from the live app.

const SLIDES = [
  {
    video: '../static/assets/ledgerWalletBuySell-642b7d8d4f19e41c.webm',
    title: 'A wallet that protects and puts you in control',
  },
  {
    video: '../static/assets/ledgerWalletThousandsCrypto-d8c64182c2897e32.webm',
    title: 'Send, receive, swap and stake thousands of crypto',
  },
  {
    video: '../static/assets/ledgerWalletSecureWallet-083ac57430db9595.webm',
    title: 'Verify all your transactions with peace of mind',
  },
];

const WORDMARK_PATHS = (
  <>
    <path
      d="M0 42.9632V60H25.9539V56.2217H3.78153V42.9632H0ZM65.2185 42.9632V56.2217H43.0461V59.9991H69V42.9632H65.2185ZM25.9915 17.0368V42.9623H43.0461V39.5551H29.7731V17.0368H25.9915ZM0 0V17.0368H3.78153V3.7774H25.9539V0H0ZM43.0461 0V3.7774H65.2185V17.0368H69V0H43.0461Z"
      fill="#FFFFFF"
    />
    <path
      d="M86.7939 17.75H90.5814L92.1189 39.725H92.6439L94.4814 22.2125H100.144L102.019 39.725H102.544L104.156 17.75H107.794L105.356 44H99.5439L97.5564 26.4875H97.0314L95.0439 44H89.2314L86.7939 17.75Z"
      fill="#FFFFFF"
    />
    <path
      d="M129.904 44H125.892L124.204 37.625H115.317L113.554 44H109.654L117.229 17.75H122.554L129.904 44ZM116.254 34.175H123.304L120.117 22.025H119.592L116.254 34.175Z"
      fill="#FFFFFF"
    />
    <path d="M134.577 17.75H138.402V40.55H151.827V44H134.577V17.75Z" fill="#FFFFFF" />
    <path d="M157.062 17.75H160.887V40.55H174.312V44H157.062V17.75Z" fill="#FFFFFF" />
    <path
      d="M179.173 17.75H195.673V21.2H182.998V29.075H194.548V32.525H182.998V40.55H196.235V44H179.173V17.75Z"
      fill="#FFFFFF"
    />
    <path d="M207.808 21.2H199.596V17.75H219.846V21.2H211.633V44H207.808V21.2Z" fill="#FFFFFF" />
  </>
);

function WalletWordmark({ height }) {
  return (
    <svg width="220" height={height} viewBox="0 0 220 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      {WORDMARK_PATHS}
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" className="icon">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.333 8h9.334m-6 3.333L3.333 8l3.334-3.333"
      />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg fill="none" aria-hidden="true" viewBox="0 0 16 16" className="icon">
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M14 4.667h-2.04m-3.333 0H2m9.473-1.18a1.67 1.67 0 0 1 0 2.353 1.68 1.68 0 0 1-2.36 0 1.666 1.666 0 0 1 0-2.36 1.66 1.66 0 0 1 2.354 0m-4.094 7.853H14m-12 0h2.04m2.84-1.17a1.67 1.67 0 0 1 0 2.354 1.68 1.68 0 0 1-2.36 0 1.666 1.666 0 0 1 0-2.36 1.66 1.66 0 0 1 2.353 0"
      />
    </svg>
  );
}

function Toggle({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`onb-toggle${on ? ' is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span className="onb-toggle-knob" />
    </button>
  );
}

// Each clip plays once and hands over to the next; the last one loops.
function Carousel({ onStart }) {
  const [index, setIndex] = useState(0);
  const refs = useRef([]);

  useEffect(() => {
    const video = refs.current[index];
    if (!video) return;
    const play = video.play();
    if (play && typeof play.catch === 'function') play.catch(() => {});
  }, [index]);

  return (
    <div className="onb-screen">
      {SLIDES.map((slide, i) => (
        <video
          key={slide.video}
          ref={(node) => {
            refs.current[i] = node;
          }}
          className={`onb-video${i === index ? ' is-active' : ''}`}
          src={slide.video}
          muted
          playsInline
          preload="auto"
          loop={i === SLIDES.length - 1}
          onEnded={() => {
            if (i === index && i < SLIDES.length - 1) setIndex(i + 1);
          }}
        />
      ))}
      <div className="onb-scrim" />

      <div className="onb-top">
        <div className="onb-wordmark">
          <WalletWordmark height={32} />
        </div>
        <div className="onb-dashes">
          {SLIDES.map((slide, i) => (
            <div key={slide.video} className={`onb-dash${i < index ? ' is-done' : ''}`} />
          ))}
        </div>
        <span className="onb-headline" data-testid="onbording-welcome-title">
          {SLIDES[index].title}
        </span>
      </div>

      <div className="onb-spacer" />

      <div className="onb-bottom">
        <button
          type="button"
          className="onb-cta"
          onClick={onStart}
          data-testid="v3-onboarding-get-started-button"
        >
          <div>Get started</div>
        </button>
        <span className="onb-legal">
          {"By continuing, you agree to Ledger's "}
          <a
            className="onb-legal-link"
            href="https://shop.ledger.com/pages/ledger-live-terms-of-use"
            target="_blank"
            rel="noreferrer"
          >
            Terms &amp; Conditions
          </a>
          {' and '}
          <a
            className="onb-legal-link"
            href="https://shop.ledger.com/pages/privacy-policy"
            target="_blank"
            rel="noreferrer"
          >
            Privacy Policy
          </a>
          {'. Ledger provides no financial advice.'}
          <br />
          {'Swap and staking services are provided by third parties.'}
        </span>
      </div>
    </div>
  );
}

function Consent({ onBack, onDone }) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [appPerformance, setAppPerformance] = useState(false);
  const [personalized, setPersonalized] = useState(false);

  return (
    <div className="onb-screen">
      <div className="onb-consent">
        <div className="onb-consent-top">
          <button type="button" className="onb-back" onClick={onBack}>
            <ArrowLeftIcon />
            <span>Previous</span>
          </button>
          <div className="onb-consent-wordmark">
            <WalletWordmark height={24} />
          </div>
          <button type="button" className="onb-prefs-link" onClick={() => setPrefsOpen(true)}>
            <SlidersIcon />
            <span>Set preferences</span>
          </button>
        </div>

        <span className="onb-consent-title">Help us improve Ledger</span>
        <span className="onb-consent-sub">
          With your consent, we&rsquo;ll collect usage data to improve features and fix bugs. We won&rsquo;t track your
          assets or portfolio details
        </span>
        <img
          className="onb-consent-art"
          src="../static/assets/analyticsConsentIllustrationDark-c59e54fbf6e8ce88.webp"
          alt=""
          draggable="false"
        />

        <div className="onb-consent-actions">
          <button type="button" className="onb-btn onb-btn-secondary" onClick={() => onDone(false)}>
            Refuse all
          </button>
          <button type="button" className="onb-btn onb-btn-primary" onClick={() => onDone(true)}>
            Accept all
          </button>
        </div>

        <span className="onb-consent-foot">
          You can revoke your consent any time in the app settings. Learn more about our{' '}
          <a
            className="onb-consent-foot-link"
            href="https://shop.ledger.com/pages/ledger-live-tracking-policy"
            target="_blank"
            rel="noreferrer"
          >
            Tracking Policy
          </a>
        </span>
      </div>

      {prefsOpen ? (
        <div className="onb-modal-scrim">
          <div className="onb-modal">
            <button type="button" className="onb-modal-back" aria-label="Back" onClick={() => setPrefsOpen(false)}>
              <ArrowLeftIcon />
            </button>
            <span className="onb-modal-title">Set preferences</span>

            <div className="onb-modal-row">
              <span className="onb-modal-row-label">App performance</span>
              <Toggle on={appPerformance} onChange={setAppPerformance} label="App performance" />
            </div>
            <span className="onb-modal-row-desc">
              Enable Ledger to collect app usage to enhance the experience
            </span>

            <div className="onb-modal-row">
              <span className="onb-modal-row-label">Personalized experience</span>
              <Toggle on={personalized} onChange={setPersonalized} label="Personalized experience" />
            </div>
            <span className="onb-modal-row-desc">
              Enable Ledger to collect app usage to provide personalized content
            </span>

            <button
              type="button"
              className="onb-modal-confirm"
              onClick={() => {
                setPrefsOpen(false);
                onDone(appPerformance, personalized);
              }}
            >
              Confirm
            </button>
            <span className="onb-modal-foot">
              You can revoke your consent anytime in settings.{' '}
              <a
                className="onb-modal-foot-link"
                href="https://shop.ledger.com/pages/privacy-policy"
                target="_blank"
                rel="noreferrer"
              >
                Privacy policy
              </a>
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState('welcome');

  const finish = (shareAnalytics, sharePersonalized = false) => {
    window.api?.writeAppState?.({
      hasCompletedOnboarding: true,
      shareAnalytics,
      sharePersonalizedRecommandations: sharePersonalized,
      hasSeenAnalyticsOptInPrompt: true,
      analyticsConsentInfo: { consentDate: new Date().toISOString(), privacyPolicyVersion: '1' },
    });
    onComplete();
  };

  return step === 'welcome' ? (
    <Carousel onStart={() => setStep('consent')} />
  ) : (
    <Consent onBack={() => setStep('welcome')} onDone={finish} />
  );
}

