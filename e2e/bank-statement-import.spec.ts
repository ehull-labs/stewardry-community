import { test, expect, type Page } from '@playwright/test';
import {
  API_BASE,
  readApiAuth,
  findBankAccount,
  fetchUncategorizedTransactions,
} from './_api';

/**
 * A Lloyds-shaped export: separate Debit/Credit columns, day-first dates, and
 * a currency symbol plus thousands separator on one of the debits. The
 * description carries a per-run tag so the API assertions only look at the
 * rows this test imported.
 */
function lloydsCsv(tag: string) {
  const header =
    'Transaction Date,Transaction Type,Sort Code,Account Number,' +
    'Transaction Description,Debit Amount,Credit Amount,Balance';
  const rows = [
    `03/04/2026,DEB,30-99-50,12345678,${tag} TESCO STORES 2041,42.17,,1957.83`,
    `04/04/2026,FPI,30-99-50,12345678,${tag} ACME LTD INVOICE 1042,,1250.00,3207.83`,
    `05/04/2026,DD,30-99-50,12345678,${tag} LANDLORD RENT,"£1,200.00",,2007.83`,
  ];
  return [header, ...rows].join('\n') + '\n';
}

/** The mapping table row for the given Stewardry field label. */
function mappingRow(page: Page, fieldLabel: string) {
  return page.getByRole('row').filter({
    has: page.locator('td', { hasText: new RegExp(`^${fieldLabel}`) }),
  });
}

async function expectAutoMapped(page: Page, field: string, header: string) {
  await expect(mappingRow(page, field).getByRole('button')).toHaveText(header);
}

/**
 * The API serialises the DATE column as a timestamp in the server's local
 * time zone; reading it back in the same zone recovers the calendar date.
 */
function localIsoDate(value: string): string {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test.describe('bank statement import', () => {
  test('imports a two-column (Debit/Credit) CSV through the wizard.', async ({
    page,
  }) => {
    const auth = readApiAuth();
    const account = await findBankAccount(API_BASE, auth);
    const tag = `E2E-${Date.now()}`;

    await page.goto(`/cashflow-accounts/${account.id}/import`);
    // The TanStack Query devtools panel (rendered in dev with `initialIsOpen`)
    // overlays the app and intercepts pointer events, blocking UI clicks.
    await page.addStyleTag({
      content: '[class*="tsqd"] { pointer-events: none !important; }',
    });

    // Step 1: upload.
    await expect(
      page.getByRole('button', { name: 'Upload File' }),
    ).toBeVisible({ timeout: 30_000 });
    await page.locator('input[type=file]').setInputFiles({
      name: 'lloyds.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(lloydsCsv(tag), 'utf8'),
    });
    await expect(page.getByText('lloyds.csv')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 2: mapping. The UK headers are matched to the fields automatically.
    await expect(page.getByText('Sheet Column Headers')).toBeVisible({
      timeout: 30_000,
    });
    await expectAutoMapped(page, 'Date', 'Transaction Date');
    await expectAutoMapped(page, 'Description', 'Transaction Description');
    await expectAutoMapped(page, 'Paid in', 'Credit Amount');
    await expectAutoMapped(page, 'Paid out', 'Debit Amount');
    // Signed Amount stays unmapped, otherwise the row would be ambiguous.
    await expect(mappingRow(page, 'Amount').getByRole('button')).toHaveText(
      'Select an item ...',
    );
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 3: preview, then commit.
    await expect(
      page.getByText('3 of 3 Items in your file are ready to be imported.'),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(
      page.getByText('The 3 of 3 has imported successfully.'),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(
      new RegExp(`/cashflow-accounts/${account.id}/transactions`),
    );

    // The committed rows carry the sign convention: credit = deposit (+),
    // debit = withdrawal (-), with "£1,200.00" read as 1200.
    const imported = (
      await fetchUncategorizedTransactions(API_BASE, auth, account.id)
    ).filter((row) => row.description?.startsWith(tag));

    expect(imported).toHaveLength(3);

    const byDescription = (needle: string) => {
      const row = imported.find((r) => r.description?.includes(needle));
      expect(row, `row "${needle}" was imported`).toBeTruthy();
      return row!;
    };
    const tesco = byDescription('TESCO STORES');
    const acme = byDescription('ACME LTD');
    const rent = byDescription('LANDLORD RENT');

    expect(Number(acme.amount)).toBe(1250);
    expect(Number(acme.deposit)).toBe(1250);
    expect(localIsoDate(acme.date)).toBe('2026-04-04');

    expect(Number(tesco.amount)).toBe(-42.17);
    expect(Number(tesco.withdrawal)).toBe(42.17);
    expect(localIsoDate(tesco.date)).toBe('2026-04-03');

    expect(Number(rent.amount)).toBe(-1200);
    expect(Number(rent.withdrawal)).toBe(1200);
    expect(localIsoDate(rent.date)).toBe('2026-04-05');

    const deposits = imported.filter((r) => Number(r.amount) > 0);
    const withdrawals = imported.filter((r) => Number(r.amount) < 0);
    expect(deposits).toHaveLength(1);
    expect(withdrawals).toHaveLength(2);
  });
});
