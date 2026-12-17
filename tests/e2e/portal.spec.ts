import { test, expect, type Page } from "@playwright/test";

const TEST_PASS = process.env.E2E_PASSWORD || process.env.SEED_INITIAL_PASSWORD || "";

async function loginViaUi(page: Page, username: string, expectedUrl: RegExp) {
  expect(TEST_PASS, "E2E_PASSWORD env var must be set for portal login E2E").toBeTruthy();
  await page.goto("/login");
  await page.getByLabel("Username or Email").fill(username);
  await page.locator("#password").fill(TEST_PASS);
  await page.getByRole("button", { name: /Sign In Securely/i }).click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 20000 });
}

async function logoutViaMenu(page: Page) {
  await page.locator("header button", { hasText: /Office|Managing|Employee/i }).first().click();
  await page.getByRole("menuitem", { name: /Sign Out/i }).click();
  await expect(page).toHaveURL(/\/login/, { timeout: 15000 });
}

async function assertDialogVisibleInViewport(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 5000 });
  const box = await dialog.boundingBox();
  const vp = page.viewportSize();
  expect(box).not.toBeNull();
  expect(vp).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp!.height + 2);
}

async function assertNoHorizontalOverflow(page: Page, routeLabel: string) {
  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  expect(
    overflow.scrollW,
    `Horizontal overflow detected on ${routeLabel}: scrollWidth=${overflow.scrollW} innerWidth=${overflow.innerW}`,
  ).toBeLessThanOrEqual(overflow.innerW + 1);
}

test.describe("Office Resource Portal Full E2E", () => {
  test("guards private portals, exposes invite-only signup notice, and navigates forgot-password", async ({
    page,
    request,
  }) => {
    await page.goto("/md/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByLabel("Username or Email")).toBeVisible();

    await page.getByRole("link", { name: /Account Access Policy/i }).click();
    await expect(page).toHaveURL(/\/signup/);
    await expect(page.getByText(/Public Self-Registration Is Disabled/i)).toBeVisible();

    await page.getByRole("link", { name: /Forgot \/ Activate Password/i }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await expect(page.getByText(/Request Password Reset/i)).toBeVisible();

    const apiRes = await request.get("/api/purchases");
    expect(apiRes.status()).toBe(401);
  });

  test("complete Employee -> Notification Box redirect -> Admin Approve -> Purchase redirect & hard reload flow", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const uniqueReason = `E2E automated office stationery check ${Date.now()}`;

    // 1. Employee submits a request
    await loginViaUi(page, "emp1", /\/employee\/dashboard/);
    await expect(page.getByRole("heading", { name: /Employee Dashboard/i })).toBeVisible();

    await page.goto("/employee/new-request");
    const prodSelect = page.locator("#prod");
    await expect(prodSelect).toBeVisible();
    await expect.poll(async () => prodSelect.locator("option").count()).toBeGreaterThan(1);
    const firstOptVal = await prodSelect.locator("option").nth(1).getAttribute("value");
    expect(firstOptVal).toBeTruthy();
    await prodSelect.selectOption(firstOptVal!);
    await page.locator("#reason").fill(uniqueReason);
    await page.getByRole("button", { name: /Submit Request/i }).click();

    await expect(page).toHaveURL(/\/employee\/my-requests/, { timeout: 15000 });
    const createdReqCode =
      (await page.locator("tbody tr td").first().textContent())?.trim() || "";
    expect(createdReqCode).toMatch(/^REQ-/);
    await expect(page.locator("tbody tr", { hasText: createdReqCode })).toContainText(
      /Submitted/i,
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("tbody tr", { hasText: createdReqCode })).toBeVisible();

    await logoutViaMenu(page);

    // 2. Admin Notification Bell Box -> redirect -> close cleans URL -> Table Approve click -> Purchase redirect
    await loginViaUi(page, "admin1", /\/admin\/dashboard/);
    await expect(page.getByText(/Admin Operational Dashboard/i)).toBeVisible();

    await page.getByRole("button", { name: "Notifications" }).click();
    const notifItem = page
      .locator('[role="menu"] button', {
        hasText: /New Employee Product Request/i,
      })
      .first();
    await expect(notifItem).toBeVisible({ timeout: 5000 });
    await notifItem.click();

    await expect(page).toHaveURL(/\/admin\/requests\?request=/, { timeout: 15000 });
    await assertDialogVisibleInViewport(page);

    // Closing detail dialog clears ?request= cleanly so page reload stays unblocked
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 5000 });
    await expect(page).toHaveURL(/\/admin\/requests$/, { timeout: 5000 });

    const targetRow = page.locator("tbody tr", { hasText: createdReqCode });
    await expect(targetRow).toBeVisible({ timeout: 10000 });
    await targetRow.getByRole("button", { name: `Approve ${createdReqCode}` }).click();

    await assertDialogVisibleInViewport(page);
    await expect(
      page.getByRole("dialog").getByText(new RegExp(`Approved Request ${createdReqCode}`, "i")),
    ).toBeVisible();

    await page
      .getByRole("dialog")
      .getByPlaceholder(/Optional admin notes/i)
      .fill("Approved via E2E verification");
    await page.getByRole("dialog").getByRole("button", { name: /^Confirm$/i }).click();

    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 10000 });
    await expect(targetRow).toContainText(/Approved/i, { timeout: 10000 });

    // Hard reload on /admin/requests preserves session & approved state without popping any stale modal
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const purchaseBtn = page
      .locator("tbody tr", { hasText: createdReqCode })
      .getByRole("button", { name: /Purchase/i });
    await expect(purchaseBtn).toBeVisible({ timeout: 10000 });
    await purchaseBtn.click();

    await expect(page).toHaveURL(/\/admin\/purchases\?request=/, { timeout: 15000 });
    await assertDialogVisibleInViewport(page);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/admin\/purchases$/, { timeout: 5000 });

    await logoutViaMenu(page);

    // 3. Super Admin / MD strict read-only + reports verification
    await loginViaUi(page, "md1", /\/md\/dashboard/);
    await expect(page.getByText(/Managing Director Dashboard/i)).toBeVisible();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Managing Director Dashboard/i)).toBeVisible();

    await page.goto("/md/employees");
    await expect(page.getByRole("button", { name: /Create Employee/i })).toHaveCount(0);

    await page.goto("/md/reports");
    await expect(page.getByRole("button", { name: /Export Excel/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Export PDF/i })).toBeVisible();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toHaveLength(0);
  });

  test("all 33 portal routes load cleanly without errors or horizontal overflow", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginViaUi(page, "emp1", /\/employee\/dashboard/);
    for (const r of [
      "/employee/dashboard",
      "/employee/products",
      "/employee/new-request",
      "/employee/my-requests",
      "/employee/my-assets",
      "/employee/notifications",
      "/employee/profile",
    ]) {
      const res = await page.goto(r);
      expect(res?.status()).toBeLessThan(400);
      await assertNoHorizontalOverflow(page, r);
    }
    await logoutViaMenu(page);

    await loginViaUi(page, "admin1", /\/admin\/dashboard/);
    for (const r of [
      "/admin/dashboard",
      "/admin/employees",
      "/admin/products",
      "/admin/categories",
      "/admin/requests",
      "/admin/approvals",
      "/admin/purchases",
      "/admin/vendors",
      "/admin/invoices",
      "/admin/inventory",
      "/admin/stock-movements",
      "/admin/expiry",
      "/admin/assets",
      "/admin/warranty",
      "/admin/reports",
      "/admin/notifications",
      "/admin/activity-logs",
      "/admin/settings",
    ]) {
      const res = await page.goto(r);
      expect(res?.status()).toBeLessThan(400);
      await assertNoHorizontalOverflow(page, r);
    }
    await logoutViaMenu(page);

    await loginViaUi(page, "md1", /\/md\/dashboard/);
    for (const r of [
      "/md/dashboard",
      "/md/employees",
      "/md/products",
      "/md/requests",
      "/md/purchases",
      "/md/inventory",
      "/md/assets",
      "/md/reports",
      "/md/audit-logs",
      "/md/notifications",
    ]) {
      const res = await page.goto(r);
      expect(res?.status()).toBeLessThan(400);
      await assertNoHorizontalOverflow(page, r);
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toHaveLength(0);
  });

  test("mobile viewport (390x844) drawer, notification box, tables & modals render cleanly without horizontal overflow", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginViaUi(page, "admin1", /\/admin\/dashboard/);
    await assertNoHorizontalOverflow(page, "mobile /admin/dashboard");

    // Open and close mobile drawer
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("button", { name: "Close navigation" })).toBeVisible();
    await page.getByRole("button", { name: "Close navigation" }).click();

    // Open Notification box on mobile and ensure it fits inside 390px
    await page.getByRole("button", { name: "Notifications" }).click();
    const menuBox = await page.locator('[role="menu"]').boundingBox();
    expect(menuBox).not.toBeNull();
    expect(menuBox!.x).toBeGreaterThanOrEqual(0);
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Escape");

    // Open Purchases & Record Purchase dialog on 390px mobile + verify centered fit
    await page.goto("/admin/purchases");
    await assertNoHorizontalOverflow(page, "mobile /admin/purchases");
    await page.getByRole("button", { name: /Record Purchase/i }).click();
    await assertDialogVisibleInViewport(page);
    await page.keyboard.press("Escape");

    // Verify Requests & Inventory tables do not stretch mobile viewport
    await page.goto("/admin/requests");
    await assertNoHorizontalOverflow(page, "mobile /admin/requests");
    await page.goto("/admin/inventory");
    await assertNoHorizontalOverflow(page, "mobile /admin/inventory");

    expect(pageErrors).toHaveLength(0);
    await context.close();
  });
});
