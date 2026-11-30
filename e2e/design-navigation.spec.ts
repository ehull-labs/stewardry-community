import { test, expect } from "@playwright/test";
import { answeredConsentState } from "./_utils";

// Synthetic boot responses only. No customer accounts or records are modified.
test.use({ storageState: answeredConsentState() });

const isoDay = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// A small but complete home dashboard payload (see DashboardSummary.types.ts).
const dashboardSummary = {
  as_of_date: isoDay(0),
  currency_code: "GBP",
  fiscal_year_start_month: 4,
  months: Array.from({ length: 24 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 23 + i);
    const income = 3000 + i * 100;
    return {
      month: d.toISOString().slice(0, 7),
      income,
      expenses: 2000,
      net_profit: income - 2000,
    };
  }),
  cash: {
    balance: 4000,
    uncategorized_count: 0,
    history: Array.from({ length: 60 }, (_, i) => ({
      date: isoDay(i - 59),
      balance: 3000 + i * 17,
    })),
    forecast: Array.from({ length: 31 }, (_, i) => ({
      date: isoDay(i),
      balance: 4000,
    })),
    accounts: [],
  },
  receivables: {
    total: 0,
    count: 0,
    aging: [],
    overdue_count: 0,
    overdue_amount: 0,
    overdue_invoices: [],
    draft_count: 0,
  },
  payables: {
    total: 0,
    count: 0,
    aging: [],
    due_soon_count: 0,
    due_soon_amount: 0,
  },
  vat: {
    from_date: isoDay(-30),
    to_date: isoDay(60),
    due_date: isoDay(98),
    output_tax: 0,
    input_tax: 0,
    net_tax: 0,
    sales_excluding_tax: 0,
    has_activity: false,
  },
  top_expenses: [],
  top_items: [],
};

test.beforeEach(async ({ page, context, baseURL }) => {
  const org = {
    organization_id: "design-fixture",
    is_ready: true,
    metadata: {
      name: "Example Business",
      language: "en",
      base_currency: "GBP",
      location: "GB",
      timezone: "Europe/London",
    },
  };
  await context.addCookies([
    { name: "token", value: "synthetic-design-only", url: baseURL! },
    { name: "organization_id", value: "design-fixture", url: baseURL! },
    { name: "authenticated_user_id", value: "1", url: baseURL! },
    { name: "locale", value: "en", url: baseURL! },
  ]);
  await page.route("**/api/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    let json: unknown = {
      data: [],
      pagination: { page: 1, page_size: 20, total: 0 },
      meta: {},
    };
    if (p === "/api/organization/current") json = org;
    else if (p.includes("/user") || p.includes("/account"))
      json = {
        id: 1,
        first_name: "Example",
        last_name: "User",
        email: "audit@example.test",
        verified: true,
      };
    else if (p === "/api/dashboard/boot")
      json = {
        abilities: [{ action: "manage", subject: "all" }],
        features: [],
        subscriptions: [],
      };
    else if (p === "/api/dashboard/summary") json = dashboardSummary;
    else if (p === "/api/auth/meta") json = { signup_disabled: true };
    else if (p === "/api/system_db") json = { status: "ok" };
    else if (p === "/api/workspaces") json = [org];
    else if (p === "/api/subscription")
      json = { subscriptions: [{ slug: "main", active: true }] };
    else if (
      p.startsWith("/api/views/") ||
      [
        "/api/settings",
        "/api/date-formats",
        "/api/organization/base-currency-mutate",
      ].includes(p)
    )
      json = [];
    else if (p.startsWith("/api/resources/")) json = { fields: [] };
    return route.fulfill({ json });
  });
  await page.route("**/socket/**", (route) => route.fulfill({ json: {} }));
});

test("mobile navigation traps focus, returns from submenu, and restores its opener", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Navigation", exact: true });
  await expect(drawer).toBeVisible();
  await expect(
    page.locator(".dashboard-compact-shell__content"),
  ).toHaveAttribute("inert", "");
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () =>
          !!document.activeElement?.closest(
            ".dashboard-compact-shell__sidebar",
          ),
      ),
    ).toBe(true);
  }
  const sales = drawer.getByRole("button", { name: "Sales", exact: true });
  await sales.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Back to main menu" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sales).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(
    page.locator(".dashboard-compact-shell__sidebar"),
  ).toHaveAttribute("inert", "");
});

test("mobile preferences has reachable sections and a working return link", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/preferences/general");
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  const general = nav.getByRole("link", { name: "General", exact: true });
  await expect(general).toBeVisible();
  await expect(general).toHaveAttribute("aria-current", "page");
  expect((await general.boundingBox())!.height).toBeGreaterThan(20);
  await page.getByRole("link", { name: "Back to app" }).click();
  await expect(
    page.getByRole("heading", { name: "Income and expenses" }),
  ).toBeVisible();
  const shortcuts = page.getByRole("region", { name: "Jump to" });
  await expect(shortcuts.getByRole("link")).toHaveCount(6);
  await shortcuts.getByRole("link", { name: /^Sales invoices/ }).click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(
    page.getByText("No invoices yet", { exact: true }),
  ).toBeVisible();
});

test("mobile import flow keeps controls inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/items/import");
  await expect(page.locator(".dashboard-compact-shell")).toBeVisible();

  const layout = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const clippedElements = Array.from(
      document.querySelectorAll(".dashboard-compact-shell__content *"),
    ).filter(
      (element) => element.getBoundingClientRect().right > viewportWidth + 1,
    );

    return {
      viewportWidth,
      documentWidth: document.documentElement.scrollWidth,
      clippedCount: clippedElements.length,
    };
  });

  expect(layout.documentWidth).toBe(layout.viewportWidth);
  expect(layout.clippedCount).toBe(0);
});

test("closed registration keeps the sign-in link visibly distinct from body copy", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.clearCookies();
  await page.goto("/auth/register");
  await expect(
    page.getByRole("heading", { name: "Registration is currently closed" }),
  ).toBeVisible();
  const signInLink = page.getByRole("link", { name: "Sign in", exact: true });
  await expect(signInLink).toBeVisible();
  expect(
    await signInLink.evaluate(
      (element) => getComputedStyle(element).textDecorationLine,
    ),
  ).toContain("underline");
});
