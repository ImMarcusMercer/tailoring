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
