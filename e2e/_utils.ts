import { Browser, Page } from '@playwright/test';

export const clearLocalStorage = (page: Page) => {
  return page.evaluate(`window.localStorage.clear()`);
};

export const defaultPageConfig = () => {
  return {
    extraHTTPHeaders: {
      'ngrok-skip-browser-warning': 'any-value',
    },
  };
};

/**
 * A browser that has already answered the analytics consent banner, so the
 * banner stays out of specs that aren't about it.
 */
export const answeredConsentState = (
  webappUrl = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:4000'
) => ({
  cookies: [],
  origins: [
    {
      origin: new URL(webappUrl).origin,
      localStorage: [
        { name: 'stewardry.analytics-consent.v2', value: 'denied' },
      ],
    },
  ],
});

/**
 * Opens a fresh browser page without the shared authenticated session.
 *
 * Contexts created directly via `browser.newPage()`/`browser.newContext()`
 * inherit the project-level `use.storageState`, so `test.use({ storageState:
 * undefined })` does not apply to them. An explicit storage state with no
 * cookies overrides the inherited one.
 */
export const newUnauthenticatedPage = async (browser: Browser) => {
  const context = await browser.newContext({
    ...defaultPageConfig(),
    storageState: answeredConsentState(),
  });
  return context.newPage();
};
