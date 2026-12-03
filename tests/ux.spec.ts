import { expect, test } from "@playwright/test";
import { seedState } from "../lib/shop";

test("mobile navigation closes after selecting a destination", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.locator(".mobile-navigation").getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Orders");
  await expect(page.locator(".mobile-navigation")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAttribute("aria-expanded", "false");
});

test("dialog padding preserves the draft and Escape restores focus", async ({ page }) => {
  await page.goto("/designs/admin");
  const trigger = page.getByRole("button", { name: "Create design", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Create design", exact: true });
  await dialog.getByLabel("Design name", { exact: true }).fill("Keep this draft");
  await dialog.click({ position: { x: 4, y: 4 } });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Design name", { exact: true })).toHaveValue("Keep this draft");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("checkout offers only the design's available sizes for each jersey", async ({ page }) => {
  const state = seedState();
  state.designs.find(design => design.id === "des-001")!.available_sizes = ["L", "XL"];
  await page.addInitScript(state => localStorage.setItem("salapang-tailors-shop-v3", JSON.stringify(state)), state);
  await page.goto("/orders/new?design=des-001&size=M");
  await expect(page.getByLabel("Jersey 1 size", { exact: true })).toHaveValue("L");
  await expect(page.getByLabel("Jersey 1 size", { exact: true }).locator("option")).toHaveText(["L", "XL"]);
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await expect(page.getByLabel("Jersey 2 size", { exact: true })).toHaveValue("L");
  await page.getByLabel("Jersey 2 size", { exact: true }).selectOption("XL");
  await expect(page.getByLabel("Jersey 1 size", { exact: true })).toHaveValue("L");
});

test("removing an incomplete jersey re-enables an otherwise complete order", async ({ page }) => {
  await page.goto("/orders/new?design=des-001&size=M");
  await page.getByLabel("Existing customer").selectOption({ label: "Juan Dela Cruz" });
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Santos");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("7");
  const submit = page.getByRole("button", { name: "Place order", exact: true });
  await expect(submit).toBeEnabled();
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Quantity", { exact: true }).fill("1");
  await expect(submit).toBeEnabled();
});

test("moderation errors are shown without losing the page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/designs/admin");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "salapang-tailors-shop-v3") throw new DOMException("Storage full", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Hide", exact: true }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "Browser storage is full or unavailable" })).toBeVisible();
  await expect(page.locator("h1")).toHaveText("Design management");
  expect(errors).toEqual([]);
});

test("workspace loading can recover from invalid browser data", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("salapang-tailors-shop-v3", "{}"));
  await page.goto("/dashboard");
  await expect(page.getByRole("alert").filter({ hasText: "Stored shop data is invalid" })).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("salapang-tailors-shop-v3"));
  await page.getByRole("button", { name: "Retry loading", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Dashboard");
});

test("signup validates passwords and reports unavailable account services", async ({ page }) => {
  await page.goto("/auth");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Audit Customer");
  await page.getByLabel("Email", { exact: true }).fill("audit@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("weak");
  await expect(page.getByText("Use at least 12 characters.", { exact: true })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("AuditPassword123!");
  await page.getByLabel("Confirm password", { exact: true }).fill("DifferentPassword123!");
  await expect(page.getByText("Passwords do not match.", { exact: true })).toBeVisible();
  const submit = page.getByRole("button", { name: "Create account", exact: true });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Confirm password", { exact: true }).fill("AuditPassword123!");
  await submit.click();
  await expect(page.getByRole("status")).toContainText("temporarily unavailable");
});

for (const width of [390, 768, 1280]) {
  test(`main screens fit a ${width}px viewport`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["dashboard", "designs", "orders", "customers", "measurements", "inventory", "suppliers", "fittings", "payments", "reports", "audit", "settings", "designs/admin", "orders/ORD-2026-0018", "orders/new?design=des-001&size=M"]) {
      await page.goto(`/${route}`);
      await expect(page.locator("h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route).toBe(true);
    }
    await page.screenshot({ path: testInfo.outputPath(`checkout-${width}.png`), fullPage: true });
    await page.goto("/designs");
    await page.getByRole("button", { name: /Classic Oxford/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`preview-${width}.png`), fullPage: true });
  });
}
