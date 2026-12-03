import { test, expect } from "@playwright/test";

test("routes render without browser errors, including mobile navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  for (const path of [
    "/dashboard",
    "/customers",
    "/measurements",
    "/orders",
    "/inventory",
    "/suppliers",
    "/fittings",
    "/payments",
    "/reports",
    "/audit",
    "/settings",
    "/designs/admin",
    "/designs/custom",
    "/orders/ORD-2026-0018",
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
  }
  await expect(page.locator("h1")).toHaveText("ORD-2026-0018");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.locator(".mobile-navigation")).toBeVisible();
  await page
    .locator(".mobile-navigation")
    .getByRole("link", { name: "Customers", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText("Customers");
  expect(errors).toEqual([]);
});

test("customer, measurements, order, receipt and production persist across reloads", async ({
  page,
}) => {
  await page.goto("/customers");
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Full name").fill("Regression Customer");
  await page.getByLabel("Phone", { exact: true }).fill("09123456789");
  await page
    .getByLabel("Email", { exact: true })
    .fill("regression@example.com");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(
    page.getByRole("cell", { name: "Regression Customer", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("cell", { name: "Regression Customer", exact: true }),
  ).toBeVisible();
  await page.goto("/measurements");
  await page.getByRole("button", { name: "Add measurements" }).click();
  await page
    .getByLabel("Customer", { exact: true })
    .selectOption({ label: "Regression Customer" });
  await page.getByLabel("Profile name").fill("Formal fit");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByRole("cell", { name: /Formal fit/ })).toBeVisible();
  await page.goto("/designs");
  await page.getByRole("button", { name: /Modern Polo/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "XL available", exact: true }).click();
  await dialog.getByRole("link", { name: /Select XL/ }).click();
  await expect(page).toHaveURL(/design=des-002&size=XL/);
  await page
    .getByLabel("Existing customer")
    .selectOption({ label: "Regression Customer" });
  await page
    .getByLabel("Measurement profile")
    .selectOption({ label: "Formal fit" });
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Regression");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("7");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
  const orderUrl = page.url();
  await expect(
    page.getByRole("heading", { name: "Modern Polo · XL × 1" }),
  ).toBeVisible();
  await page.getByLabel("Amount", { exact: true }).fill("1390");
  await page.getByLabel("Receipt / reference").fill("RCPT-TEST-1");
  await page.getByRole("button", { name: "Save payment record" }).click();
  await expect(page.getByRole("cell", { name: /RCPT-TEST-1/ })).toBeVisible();
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  await expect(page.locator(".page-header")).toContainText("Payment received");
  await page.reload();
  await expect(page.locator(".page-header")).toContainText("Payment received");
  await expect(page.getByText("Formal fit", { exact: false })).toBeVisible();
  await page.goto("/orders");
  await page.getByLabel("Search orders").fill("Regression Customer");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.locator("tbody a").click();
  await expect(page).toHaveURL(orderUrl);
  await page.goto("/audit");
  await expect(
    page.getByRole("cell", { name: "order.create", exact: true }).first(),
  ).toBeVisible();
});

test("supplier and stock ledger reject over-reservation and persist purchases", async ({
  page,
}) => {
  await page.goto("/suppliers");
  await page.getByRole("button", { name: "Add supplier" }).click();
  await page.getByLabel("Supplier name").fill("Regression Textiles");
  await page.getByRole("button", { name: "Save supplier" }).click();
  await expect(
    page.getByText("Regression Textiles", { exact: true }),
  ).toBeVisible();
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("SKU", { exact: true }).fill("REG-FAB-01");
  await page.getByLabel("Item name").fill("Regression fabric");
  await page
    .getByLabel("Supplier", { exact: true })
    .selectOption({ label: "Regression Textiles" });
  await page.getByRole("button", { name: "Save item" }).click();
  await page.getByRole("button", { name: "Record stock movement" }).click();
  await page
    .getByLabel("Inventory item")
    .selectOption({ label: "Regression fabric (m)" });
  await page.getByLabel("Quantity", { exact: true }).fill("10");
  await page.getByLabel("Reason / reference").fill("Opening purchase");
  await page.getByRole("button", { name: "Save movement" }).click();
  // Wait for the asynchronous save to update the ledger before testing reload persistence.
  await expect(page.getByRole("row").filter({ hasText: "REG-FAB-01" })).toContainText("10 m");
  await page.reload();
  const row = page.getByRole("row").filter({ hasText: "REG-FAB-01" });
  await expect(row).toContainText("10 m");
  await page.getByRole("button", { name: "Record stock movement" }).click();
  await page
    .getByLabel("Inventory item")
    .selectOption({ label: "Regression fabric (m)" });
  await page.getByLabel("Movement", { exact: true }).selectOption("reserve");
  await page
    .getByLabel("Order (required for reserve/release/consume)")
    .selectOption({ label: "ORD-2026-0018" });
  await page.getByLabel("Quantity", { exact: true }).fill("11");
  await page.getByLabel("Reason / reference").fill("Reservation");
  await page.getByRole("button", { name: "Save movement" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("Insufficient");
  await page.getByLabel("Quantity", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Save movement" }).click();
  await expect(row).toContainText("7");
});

test("reviews save and report CSV downloads", async ({ page }) => {
  await page.goto("/designs");
  await page.getByRole("button", { name: /Classic Oxford/ }).click();
  await page
    .getByLabel("Comment", { exact: true })
    .fill("Excellent fit from the regression test.");
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(
    page
      .locator(".comment p")
      .filter({ hasText: "Excellent fit from the regression test." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.reload();
  await page.getByRole("button", { name: /Classic Oxford/ }).click();
  await expect(
    page
      .locator(".comment p")
      .filter({ hasText: "Excellent fit from the regression test." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.goto("/reports");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("shop-report.csv");
});

test("design uploads publish to the catalog and custom artwork reaches the order", async ({
  page,
}) => {
  const png = {
    name: "artwork.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  await page.goto("/designs/admin");
  await page.getByRole("button", { name: "Create design", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Create design", exact: true });
  await editor
    .getByLabel("Design name", { exact: true })
    .fill("Regression Shirt");
  await editor
    .getByLabel("Description", { exact: true })
    .fill("Custom regression shirt with printed artwork.");
  await editor.locator('input[name="front"]').setInputFiles(png);
  await editor.locator('input[name="back"]').setInputFiles(png);
  await editor.getByRole("button", { name: "Save design" }).click();
  await expect(
    page.getByText("Regression Shirt", { exact: true }),
  ).toBeVisible();
  await page.goto("/designs");
  await expect(
    page.getByRole("button", { name: /Regression Shirt/ }),
  ).toBeVisible();
  await page.goto("/designs/admin?custom=1");
  await page.getByLabel("Front artwork", { exact: true }).setInputFiles(png);
  await page.getByLabel("Back artwork", { exact: true }).setInputFiles(png);
  await expect(page.getByText("Back artwork ready")).toBeVisible();
  await page
    .getByLabel("Design notes")
    .fill("Green stitching, front and back print.");
  await page
    .getByRole("button", { name: "Continue to checkout" })
    .click();
  await page
    .getByLabel("Customer name", { exact: true })
    .fill("Custom Customer");
  await page.getByLabel("Contact number").fill("09123456789");
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Custom");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
  await page.reload();
  await expect(
    page.getByText("Green stitching, front and back print.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByAltText("Front artwork", { exact: true }),
  ).toBeVisible();
});

test("unknown orders and failed callbacks show useful destinations", async ({
  page,
}) => {
  await page.goto("/orders/missing");
  await expect(page.locator("h1")).toHaveText("Order not found");
  await page.goto("/auth/callback");
  await expect(page).toHaveURL(/\/auth\?error=/);
  await expect(page.getByText("The authentication link is invalid or expired.", { exact: true })).toBeVisible();
});

test("fitting updates and simulated checkout are retained", async ({page}) => {
  await page.goto("/fittings");
  await page.getByRole("button",{name:"Schedule fitting"}).click();
  await page.getByLabel("Order",{exact:true}).selectOption({label:"ORD-2026-0018 · Juan Dela Cruz"});
  await page.getByLabel("Date and time").fill("2099-11-10T10:00");
  await page.getByLabel("Notes",{exact:true}).fill("First fitting");
  await page.getByRole("button",{name:"Save fitting"}).click();
  await expect(page.getByRole("cell",{name:/First fitting/})).toBeVisible();
  await page.getByRole("button",{name:"Edit",exact:true}).click();
  await page.getByLabel("Status",{exact:true}).selectOption("completed");
  await page.getByLabel("Alteration notes").fill("Shorten sleeves one inch");
  await page.getByRole("button",{name:"Save fitting"}).click();
  await page.reload();await expect(page.getByRole("cell",{name:/Shorten sleeves one inch/})).toBeVisible();
  await page.goto("/orders/new?design=des-001&size=L");
  await page.getByLabel("Existing customer").selectOption({label:"Juan Dela Cruz"});
  await page.getByLabel("Payment method").selectOption("ewallet");
  await page.getByLabel("Payment simulation").selectOption("true");
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Dela Cruz");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("12");
  await page.getByRole("button",{name:"Place order",exact:true}).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
  await expect(page.locator(".page-header")).toContainText("Payment received");
  await expect(page.getByRole("cell",{name:/Simulation/})).toBeVisible();
});
