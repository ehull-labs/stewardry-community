import { test, expect } from "@playwright/test";

// Public routes only: fixtures never create invoices, accounts or payments.
test.use({ storageState: { cookies: [], origins: [] } });

const invoice = {
  invoice_no: "TEST-001",
  total: 100,
  subtotal: 100,
  due_amount: 100,
  payment_amount: 0,
  organization: { name: "Example Merchant", address_text_formatted: "Hull" },
  customer_name: "Example Customer",
  subtotal_formatted: "£100.00",
  total_formatted: "£100.00",
  due_amount_formatted: "£100.00",
  payment_amount_formatted: "£0.00",
  due_date_formatted: "30 September 2026",
  invoice_date_formatted: "23 September 2026",
  entries: [],
  taxes: [],
  branding_template: {},
  has_stripe_payment_method: true,
  is_receivable: true,
};
const endpoint = "**/api/payment-links/test-link/invoice";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const body =
      path === "/api/auth/meta"
        ? { signup_disabled: true }
        : path === "/api/system_db"
          ? { status: "ok" }
          : {};
    return route.fulfill({ json: body });
  });
});

for (const status of [401, 403, 404, 410, 429, 500]) {
  test(`rejected link ${status} has no invoice actions or automatic retries`, async ({
    page,
  }) => {
    let requests = 0;
    await page.route(endpoint, (route) => {
      requests++;
      return route.fulfill({ status, json: { message: "Unavailable" } });
    });
    await page.goto("/payment/test-link");
    await expect(
      page.getByRole("heading", { name: "Invoice link unavailable" }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Invoice link unavailable | Stewardry");
    await expect(
      page.getByRole("button", { name: /Download Invoice|View Invoice|^Pay / }),
    ).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(requests).toBe(1);
    await expect(page.getByText(/session expired/i)).toHaveCount(0);
  });
}

for (const body of [null, {}, { data: null }, { data: {} }]) {
  test(`empty invoice payload ${JSON.stringify(body)} is unavailable`, async ({
    page,
  }) => {
    await page.route(endpoint, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(body),
      }),
    );
    await page.goto("/payment/test-link");
    await expect(
      page.getByRole("heading", { name: "Invoice link unavailable" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Invoice|^Pay / }),
    ).toHaveCount(0);
  });
}

test("loading hides actions until a valid invoice arrives", async ({
  page,
}) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(endpoint, async (route) => {
    await hold;
    await route.fulfill({ json: { data: invoice } });
  });
  await page.goto("/payment/test-link");
  await expect(page.getByRole("status")).toContainText("Loading invoice");
  await expect(page.getByRole("button", { name: /Invoice|^Pay / })).toHaveCount(
    0,
  );
  release();
  await expect(
    page.getByRole("heading", { name: /Example Merchant: invoice for/ }),
  ).toBeVisible();
});

test("network failure can be retried deliberately", async ({ page }) => {
  await page.route(endpoint, (route) => route.abort("failed"));
  await page.goto("/payment/test-link");
  await expect(
    page.getByRole("heading", { name: "Invoice link unavailable" }),
  ).toBeVisible();
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { data: invoice } }),
  );
  await page.getByRole("button", { name: "Try again" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /Example Merchant: invoice for/ }),
  ).toBeVisible();
});

test("valid invoice keeps preview, download and merchant payment attribution", async ({
  page,
}) => {
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { data: invoice } }),
  );
  await page.route("**/api/payment-links/test-link/invoice/pdf", (route) =>
    route.fulfill({
      contentType: "application/pdf",
      body: "%PDF-1.4\n% synthetic download fixture\n%%EOF",
    }),
  );
  await page.goto("/payment/test-link");
  await expect(page).toHaveTitle("TEST-001 | Example Merchant");
  await expect(page.getByRole("button", { name: "Pay £100.00" })).toBeVisible();
  await expect(page.getByText(/you allow Example Merchant/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Stewardry", exact: true }),
  ).toHaveAttribute("href", "https://stewardry.co.uk");
  await expect(page.locator("body")).not.toContainText("Bigcapital Technology");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Invoice" }).click();
  expect((await download).suggestedFilename()).toContain("TEST-001");
  await page.getByRole("button", { name: "View Invoice" }).click();
  await expect(page.locator(".bp4-drawer")).toContainText("TEST-001");
  await expect(page.locator(".bp4-drawer")).not.toContainText(
    "Bigcapital Technology",
  );
  await expect(page.locator(".bp4-drawer")).not.toContainText(
    "All services provided are non-refundable",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".bp4-drawer")).toHaveCount(0);
});

for (const changes of [
  { is_receivable: false },
  { has_stripe_payment_method: false },
]) {
  test(`non-payable invoice hides payment controls and consent ${JSON.stringify(changes)}`, async ({
    page,
  }) => {
    await page.route(endpoint, (route) =>
      route.fulfill({ json: { data: { ...invoice, ...changes } } }),
    );
    await page.goto("/payment/test-link");
    await expect(
      page.getByRole("button", { name: "View Invoice" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
    await expect(page.getByText(/By confirming your payment/)).toHaveCount(0);
  });
}

test("login exposes autofill hints and accessible password toggle without changing submission", async ({
  page,
}) => {
  let loginBody: unknown;
  await page.route("**/api/auth/signin", (route) => {
    loginBody = route.request().postDataJSON();
    return route.fulfill({
      status: 401,
      json: { errors: [{ type: "CREDENTIALS_NOT_CORRECT" }] },
    });
  });
  await page.goto("/auth/login");
  const email = page.getByLabel("Email Address", { exact: false });
  const password = page.getByLabel("Password", { exact: true });
  await expect(email).toHaveAttribute("type", "email");
  await expect(email).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await email.fill("qa@example.test");
  await password.fill("synthetic-password");
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "text");
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect
    .poll(() => loginBody)
    .toEqual({ email: "qa@example.test", password: "synthetic-password" });
});

for (const state of [
  {
    name: "Part-paid",
    due: 75,
    payments: 25,
    formattedDue: "£75.00",
    formattedPayments: "£25.00",
  },
  {
    name: "Paid",
    due: 0,
    payments: 100,
    formattedDue: "£0.00",
    formattedPayments: "£100.00",
  },
  {
    name: "Settled",
    due: 0,
    payments: 0,
    formattedDue: "£0.00",
    formattedPayments: "£0.00",
  },
]) {
  test(`${state.name} is derived from the invoice balance, not return URL parameters`, async ({
    page,
  }) => {
    await page.route(endpoint, (route) =>
      route.fulfill({
        json: {
          data: {
            ...invoice,
            due_amount: state.due,
            payment_amount: state.payments,
            due_amount_formatted: state.formattedDue,
            payment_amount_formatted: state.formattedPayments,
          },
        },
      }),
    );
    await page.goto("/payment/test-link?success=true&session_id=untrusted");
    await expect(page.getByRole("status")).toContainText(state.name);
    if (state.due > 0) {
      await expect(
        page.getByRole("button", { name: "Pay £75.00", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Pay £100.00", exact: true }),
      ).toHaveCount(0);
    } else {
      await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
      await expect(
        page.getByText("No outstanding balance.", { exact: false }),
      ).toBeVisible();
    }
    if (state.name === "Settled")
      await expect(
        page.getByText("Balance includes credits or other adjustments."),
      ).toBeVisible();
  });
}

test("refresh confirms the server balance after a pending payment", async ({
  page,
}) => {
  let paid = false;
  await page.route(endpoint, (route) =>
    route.fulfill({
      json: {
        data: paid
          ? {
              ...invoice,
              due_amount: 0,
              payment_amount: 100,
              due_amount_formatted: "£0.00",
              payment_amount_formatted: "£100.00",
            }
          : invoice,
      },
    }),
  );
  await page.goto("/payment/test-link?success=true");
  await expect(page.getByRole("status")).toContainText("Unpaid");
  paid = true;
  await page.getByRole("button", { name: "Refresh payment status" }).click();
  await expect(page.getByRole("status")).toContainText("Paid");
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
});

for (const form of [
  { path: "/auth/login", submit: "Log in", field: "Email Address" },
  {
    path: "/auth/send_reset_password",
    submit: "Send reset link",
    field: "Email Address",
  },
  {
    path: "/auth/reset_password/synthetic-token",
    submit: "Save new password",
    field: "New Password",
  },
]) {
  test(`${form.path} focuses its first linked validation error`, async ({
    page,
  }) => {
    await page.goto(form.path);
    await page.getByRole("button", { name: form.submit, exact: true }).click();
    const input = page.getByLabel(form.field, { exact: true });
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    const errorId = await input.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();
    await expect(page.locator(`[id="${errorId}"]`)).not.toBeEmpty();
  });
}

test("closed registration hides signup links and direct registration form", async ({
  page,
}) => {
  await page.goto("/auth/login");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /sign up|create account/i }),
  ).toHaveCount(0);
  await page.goto("/auth/register");
  await expect(
    page.getByRole("heading", { name: /registration.*closed/i }),
  ).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);
});
