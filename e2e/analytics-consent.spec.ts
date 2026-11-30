import { test, expect, type Page } from '@playwright/test';

const CONSENT_KEY = 'stewardry.analytics-consent.v2';

/** The shared session has already answered, so forget that for each page. */
const forgetConsent = (page: Page) =>
  page.addInitScript(
    (key) => window.localStorage.removeItem(key),
    CONSENT_KEY,
  );

test.describe('analytics consent banner', () => {
  test('stays out of the way of an open dialog', async ({ page }) => {
    await forgetConsent(page);
    await page.goto('/accounts');

    const banner = page.getByRole('region', { name: 'Optional analytics' });
    await expect(banner).toBeVisible({ timeout: 30_000 });

    await page
      .getByRole('button', { name: 'New Account' })
      .first()
      .click();
    const dialog = page.getByTestId('account-form-dialog');
    await expect(dialog.getByTestId('account-name-input')).toBeVisible({
      timeout: 30_000,
    });

    // Fails on a second dialog, and on anything over the button.
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Submit' }).click();
    await expect(dialog).toBeVisible();
  });

  test('can still be answered, and loads nothing before that', async ({
    page,
  }) => {
    await forgetConsent(page);
    await page.goto('/accounts');

    const banner = page.getByRole('region', { name: 'Optional analytics' });
    await expect(banner).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('script[data-stewardry-analytics]')).toHaveCount(
      0,
    );

    await banner.getByRole('button', { name: 'Reject analytics' }).click();

    await expect(banner).toBeHidden();
    await expect(page.locator('script[data-stewardry-analytics]')).toHaveCount(
      0,
    );
    await expect(
      page.getByRole('button', { name: 'Privacy choices' }),
    ).toBeVisible();
  });
});
