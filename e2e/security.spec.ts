import { devices, expect, test, type Page } from "@playwright/test";

/**
 * The security page on a phone. It used to borrow the dashboard's own
 * container, which on compact screens is a fixed 100dvh box with overflow
 * hidden: the bottom of the page could not be reached, and jumping to a
 * section after confirming shifted content inside that box, where no finger
 * could scroll it back.
 */
test.use({ ...devices["Pixel 5"] });

/** Scrolls only what a finger can: the window and overflow auto/scroll boxes. */
async function scrollLikeAPerson(page: Page, to: "top" | "bottom") {
  await page.evaluate((to) => {
    const boxes = [
      document.scrollingElement as Element,
      ...document.querySelectorAll("*"),
    ];
    for (const box of boxes) {
      const overflowY = getComputedStyle(box).overflowY;
      const scrollable =
        box === document.scrollingElement ||
        overflowY === "auto" ||
        overflowY === "scroll";
      if (scrollable && box.scrollHeight > box.clientHeight)
        box.scrollTop = to === "top" ? 0 : box.scrollHeight;
    }
  }, to);
}

async function openSecurity(page: Page) {
  await page.goto("/security");
  await expect(page.getByRole("heading", { name: "Passkeys" })).toBeVisible({
    timeout: 30_000,
  });
}

test("the bottom of the page can be scrolled into view", async ({ page }) => {
  await openSecurity(page);
  await scrollLikeAPerson(page, "bottom");

  const lastCard = page
    .getByRole("heading", { name: "Authenticator app" })
    .locator('xpath=ancestor::*[contains(@class,"bp4-card")][1]');
  const box = await lastCard.boundingBox();

  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

test("confirming leaves nothing scrolled out of reach", async ({ page }) => {
  await page.route("**/api/auth/security/reauth", (route) =>
    route.fulfill({
      json: {
        token: "e2e-token",
        expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
    }),
  );
  await openSecurity(page);
  await page.getByLabel("Password", { exact: true }).fill("any password");
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForTimeout(800); // the reveal scroll

  const stranded = await page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((box) => {
        const overflowY = getComputedStyle(box).overflowY;
        return (
          (overflowY === "hidden" || overflowY === "clip") && box.scrollTop > 0
        );
      })
      .map((box) => `${box.tagName}.${box.className}`),
  );

  expect(stranded).toEqual([]);
});
