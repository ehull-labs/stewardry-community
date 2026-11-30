import React from 'react';
import { useLocation } from 'react-router-dom';

import './AnalyticsConsent.scss';

const MATOMO_URL = 'https://stats.ehull.co.uk/';
const MATOMO_SITE_ID = '16';
const APP_HOST = 'app.stewardry.co.uk';
// Bumped from v1: an answer given for Google Analytics does not cover Matomo.
const STORAGE_KEY = 'stewardry.analytics-consent.v2';

declare global {
  interface Window {
    _paq?: unknown[][];
    __stewardryAnalyticsLoaded?: boolean;
  }
}

type Consent = 'granted' | 'denied' | null;

const readConsent = (): Consent => {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
};

const saveConsent = (value: Exclude<Consent, null>) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage is optional. A visitor who blocks it will be asked again later.
  }
};

/** Only our own deployment reports, so forks and local runs send nothing. */
const loadAnalytics = () => {
  if (window.__stewardryAnalyticsLoaded) return;
  if (window.location.hostname !== APP_HOST) return;
  window.__stewardryAnalyticsLoaded = true;
  window._paq = window._paq || [];
  window._paq.push(['disableCookies']);
  window._paq.push(['setTrackerUrl', `${MATOMO_URL}matomo.php`]);
  window._paq.push(['setSiteId', MATOMO_SITE_ID]);
  const script = document.createElement('script');
  script.async = true;
  script.src = `${MATOMO_URL}matomo.js`;
  script.dataset.stewardryAnalytics = 'true';
  document.head.append(script);
};

/** Password reset and invite links carry a secret in the path. */
const redactPath = (pathname: string) =>
  pathname.replace(
    /^\/auth\/(reset_password|invite)\/[^/]+/,
    '/auth/$1/:token',
  );

/** A fixed, non-identifying product milestone. Never pass customer data here. */
export const trackAnalyticsEvent = (name: 'login' | 'sign_up') => {
  window._paq?.push(['trackEvent', 'core', name]);
};

/**
 * Optional, consent-gated product analytics. It deliberately sends only a
 * route and the fixed product surface: never user, tenant or accounting data.
 */
export function AnalyticsConsent() {
  const location = useLocation();
  const [consent, setConsent] = React.useState<Consent>(readConsent);
  const [isOpen, setIsOpen] = React.useState(() => readConsent() === null);

  React.useEffect(() => {
    if (consent !== 'granted') return;
    loadAnalytics();
    window._paq?.push(['setCustomUrl', redactPath(location.pathname)]);
    window._paq?.push(['setDocumentTitle', document.title]);
    window._paq?.push(['trackPageView']);
  }, [consent, location.pathname]);

  const grant = () => {
    saveConsent('granted');
    setConsent('granted');
    setIsOpen(false);
  };

  const deny = () => {
    const hadAnalytics = consent === 'granted';
    saveConsent('denied');
    setConsent('denied');
    setIsOpen(false);
    if (hadAnalytics) window.location.reload();
  };

  return (
    <>
      <button
        className="stewardry-analytics-settings"
        type="button"
        aria-expanded={isOpen}
        aria-controls="stewardry-analytics-consent"
        onClick={() => setIsOpen(true)}
      >
        Privacy choices
      </button>
      {isOpen && (
        <section
          className="stewardry-analytics-consent"
          id="stewardry-analytics-consent"
          aria-labelledby="stewardry-analytics-title"
        >
          <h2 id="stewardry-analytics-title">Optional analytics</h2>
          <p>
            With your permission, Stewardry uses Matomo, hosted on our own
            server without cookies, to understand which product screens are
            useful. It never receives accounting records, names, email
            addresses, organisation IDs or financial amounts.{' '}
            <a href="https://stewardry.co.uk/legal/privacy">Privacy details</a>.
          </p>
          <div className="stewardry-analytics-consent__actions">
            <button type="button" className="bp4-button" onClick={deny}>
              Reject analytics
            </button>
            <button
              type="button"
              className="bp4-button bp4-intent-primary"
              onClick={grant}
            >
              Accept analytics
            </button>
          </div>
        </section>
      )}
    </>
  );
}
