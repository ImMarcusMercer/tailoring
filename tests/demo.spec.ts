import { expect, test } from "@playwright/test";

test("browser demo opens dashboard and design reference dialog", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible();

  await page.goto("/designs");
  await expect(page.getByRole("heading", { name: "Design catalog" })).toBeVisible();
  await page.getByRole("button", { name: /Classic Oxford/i }).click();

  const dialog = page.getByRole("dialog", { name: /Classic Oxford design preview/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Ratings & comments")).toBeVisible();
  await dialog.getByRole("button", { name: "XL available", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "XL available", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("link", { name: /Select XL/ })).toBeVisible();
});

test("browser demo supports customer-to-order navigation", async ({ page }) => {
  await page.goto("/designs");
  await page.getByRole("button", { name: /Modern Polo/i }).click();
  const dialog = page.getByRole("dialog", { name: /Modern Polo design preview/i });
  await dialog.getByRole("link", { name: /Continue/i }).click();
  await expect(page).toHaveURL(/\/orders\/new\?/);
  await expect(page.getByRole("heading", { name: /checkout|new order/i })).toBeVisible();
});

test("browser demo opens the bounded AI help assistant", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "AI help", exact: true }).click();
  await expect(page.getByRole("region", { name: "Salapang Tailors AI help" })).toBeVisible();
  await expect(page.getByText("Shop guidance only", { exact: true })).toBeVisible();
});

test("one jersey requires details before placing an order", async ({ page }) => {
  await page.goto("/orders/new?design=des-001&size=M");
  await expect(page.locator(".bulk-jersey-row")).toHaveCount(1);
  await page.getByLabel("Customer name", { exact: true }).fill("Single Jersey Customer");
  await page.getByLabel("Contact number", { exact: true }).fill("09123456789");

  const surname = page.getByLabel("Jersey 1 surname", { exact: true });
  const number = page.getByLabel("Jersey 1 number", { exact: true });
  const submit = page.getByRole("button", { name: "Place order", exact: true });
  await expect(surname).toHaveAttribute("required", "");
  await expect(number).toHaveAttribute("required", "");
  await expect(submit).toBeDisabled();
  await surname.fill("Santos");
  await expect(submit).toBeDisabled();
  await number.fill("7");
  await page.getByLabel("Jersey 1 size", { exact: true }).selectOption("L");
  await page.getByLabel("Jersey 1 sex", { exact: true }).selectOption("female");
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
  await expect(page.getByText("Santos", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "L", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Female", exact: true })).toBeVisible();
});

test("quantity changes keep one editable card per jersey and preserve existing details", async ({ page }) => {
  await page.goto("/orders/new?design=des-001&size=M");
  const quantity = page.getByLabel("Quantity", { exact: true });
  const cards = page.locator(".bulk-jersey-row");
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Santos");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("7");
  await quantity.fill("2");
  await expect(cards).toHaveCount(2);
  await page.getByLabel("Jersey 2 surname", { exact: true }).fill("Reyes");
  await page.getByLabel("Jersey 2 number", { exact: true }).fill("10");
  await page.getByLabel("Jersey 2 size", { exact: true }).selectOption("XL");
  await page.getByLabel("Jersey 2 sex", { exact: true }).selectOption("male");
  await quantity.fill("3");
  await expect(cards).toHaveCount(3);
  await expect(page.getByLabel("Jersey 1 surname", { exact: true })).toHaveValue("Santos");
  await expect(page.getByLabel("Jersey 2 surname", { exact: true })).toHaveValue("Reyes");
  await expect(page.getByLabel("Jersey 2 number", { exact: true })).toHaveValue("10");
  await expect(page.getByLabel("Jersey 2 size", { exact: true })).toHaveValue("XL");
  await expect(page.getByLabel("Jersey 2 sex", { exact: true })).toHaveValue("male");
  await expect(page.getByLabel("Jersey 3 surname", { exact: true })).toHaveValue("");
  await quantity.fill("2.5");
  await expect(quantity).toHaveValue("2");
  await expect(cards).toHaveCount(2);
  await quantity.fill("1");
  await expect(cards).toHaveCount(1);
  await expect(page.getByLabel("Jersey 1 surname", { exact: true })).toHaveValue("Santos");
});

test("bulk orders capture individual jersey details", async ({ page }) => {
  await page.goto("/orders/new?design=des-001&size=M");
  await page.getByLabel("Customer name", { exact: true }).fill("Bulk Jersey Customer");
  await page.getByLabel("Contact number", { exact: true }).fill("09123456789");
  await page.getByLabel("Quantity", { exact: true }).fill("3");
  await page.getByLabel("Jersey 1 surname", { exact: true }).fill("Santos");
  await page.getByLabel("Jersey 1 number", { exact: true }).fill("7");
  await page.getByLabel("Jersey 1 sex", { exact: true }).selectOption("female");
  await page.getByLabel("Jersey 2 surname", { exact: true }).fill("Reyes");
  await page.getByLabel("Jersey 2 number", { exact: true }).fill("10");
  await page.getByLabel("Jersey 2 sex", { exact: true }).selectOption("male");
  await page.getByLabel("Jersey 3 surname", { exact: true }).fill("Lim");
  await page.getByLabel("Jersey 3 number", { exact: true }).fill("99");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
  await expect(page.getByText("Santos", { exact: true })).toBeVisible();
  await expect(page.getByText("Reyes", { exact: true })).toBeVisible();
  await expect(page.getByText("Lim", { exact: true })).toBeVisible();
});
