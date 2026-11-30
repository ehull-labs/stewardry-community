import { test, expect, type Page } from "@playwright/test";
import { faker } from "@faker-js/faker";
import {
  API_BASE,
  createCustomerViaApi,
  createItemViaApi,
  readApiAuth,
} from "./_api";

/*
 * Phone layout for sales document lines (#120), on the Pixel 7 project: a
 * quote's lines show as cards under 640px, and lines are added and edited in
 * a full-screen line editor.
 */

const suffix = () => faker.string.alphanumeric(6).toUpperCase();

/** Picks the customer in the form header's customer select. */
async function selectCustomer(page: Page, name: string) {
  await page.getByRole("button", { name: /Select Customer Account/ }).click();
  await page.getByRole("menuitem", { name }).click();
}

/** The open line editor (Blueprint Drawer, full screen on a phone). */
const lineEditor = (page: Page) => page.getByTestId("entries-line-editor");

/** The input inside one of the line editor's fields. */
const editorInput = (page: Page, field: string) =>
  lineEditor(page).getByTestId(`entries-line-editor-${field}`).locator("input");

test.describe("quote lines on a phone", () => {
  test("adds an item line and a free-text line as cards and saves them", async ({
    page,
  }) => {
    const auth = readApiAuth();
    const customerName = `Phone Customer ${suffix()}`;
    const itemName = `Boiler service ${suffix()}`;
    const freeText = `Call-out charge ${suffix()}`;

    const customer = await createCustomerViaApi(API_BASE, auth, {
      displayName: customerName,
    });
    await createItemViaApi(API_BASE, auth, {
      name: itemName,
      type: "service",
      sellPrice: 120,
    });
    expect(customer).toBeTruthy();

    await page.goto("/quotes/new");
    const cards = page.getByTestId("entries-card");
    await expect(page.getByTestId("entries-add-line")).toBeVisible({
      timeout: 30_000,
    });
    // The grid is not shown on a phone, only cards.
    await expect(page.getByTestId("entries-cards")).toBeVisible();
    await expect(cards).toHaveCount(0);

    await selectCustomer(page, customerName);

    // An item line: choosing the item fills in its price.
    await page.getByTestId("entries-add-line").click();
    await expect(lineEditor(page)).toBeVisible();
    // The item list opens on typing, as it does in the grid.
    await editorInput(page, "itemId").pressSequentially(itemName);
    // The item itself, not the 'Create "…"' option for the typed text.
    await page
      .getByRole("menuitem")
      .filter({ hasText: itemName })
      .filter({ hasNotText: '"' })
      .first()
      .click();
    await expect(editorInput(page, "rate")).toHaveValue(/120/);
    await editorInput(page, "quantity").fill("2");
    await editorInput(page, "quantity").blur();
    await page.getByTestId("entries-line-editor-done").click();
    await expect(lineEditor(page)).toBeHidden();

    await expect(cards).toHaveCount(1);
    await expect(cards.nth(0)).toContainText(itemName);
    await expect(cards.nth(0)).toContainText("2 ×");

    // A free-text line: no item, just a description, quantity and rate.
    await page.getByTestId("entries-add-line").click();
    await expect(lineEditor(page)).toBeVisible();
    await editorInput(page, "description").fill(freeText);
    await editorInput(page, "quantity").fill("1");
    await editorInput(page, "rate").fill("45");
    await editorInput(page, "rate").blur();
    await page.getByTestId("entries-line-editor-done").click();
    await expect(lineEditor(page)).toBeHidden();

    await expect(cards).toHaveCount(2);
    await expect(cards.nth(1)).toContainText(freeText);
    await expect(cards.nth(1)).toContainText("1 ×");
    // Each card is a button named after its line.
    await expect(
      page.getByRole("button", {
        name: new RegExp(`Edit line 2: ${freeText}`),
      }),
    ).toBeVisible();

    // A card opens its line in the editor; Escape closes it unchanged.
    await cards.nth(0).click();
    await expect(editorInput(page, "quantity")).toHaveValue("2");
    await page.keyboard.press("Escape");
    await expect(lineEditor(page)).toBeHidden();
    await expect(cards).toHaveCount(2);

    // Save the quote and read back what was saved.
    const created = page.waitForResponse(
      (res) =>
        res.url().includes("/api/sale-estimates") &&
        res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save as Draft" }).click();
    const response = await created;
    expect(response.ok()).toBe(true);
    const body = await response.json();
    const estimateId = body?.id ?? body?.data?.id;
    expect(estimateId).toBeTruthy();

    const saved = await page.request.get(
      `${API_BASE}/api/sale-estimates/${estimateId}`,
      {
        headers: {
          authorization: `Bearer ${auth.accessToken}`,
          "organization-id": auth.organizationId,
        },
      },
    );
    expect(saved.ok()).toBe(true);
    const savedBody = await saved.json();
    const estimate = savedBody?.data ?? savedBody;
    const entries = estimate.entries ?? [];
    expect(entries).toHaveLength(2);

    const itemLine = entries.find((e: any) => e.item_id ?? e.itemId);
    const freeTextLine = entries.find((e: any) => !(e.item_id ?? e.itemId));
    expect(itemLine?.item?.name).toBe(itemName);
    expect(Number(itemLine?.quantity)).toBe(2);
    expect(Number(itemLine?.rate)).toBe(120);
    expect(freeTextLine?.description).toBe(freeText);
    expect(Number(freeTextLine?.quantity)).toBe(1);
    expect(Number(freeTextLine?.rate)).toBe(45);

    // Reopened, the saved quote shows both lines as cards.
    await page.goto(`/quotes/${estimateId}/edit`);
    await expect(cards).toHaveCount(2, { timeout: 30_000 });
    await expect(cards.filter({ hasText: itemName })).toHaveCount(1);
    await expect(cards.filter({ hasText: freeText })).toHaveCount(1);
  });
});
