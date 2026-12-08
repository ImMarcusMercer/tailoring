import { expect, test } from "@playwright/test";
import { seedState } from "../lib/shop";
import { readFile } from "node:fs/promises";

test("profile changes persist and update navigation", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Display name", { exact: true }).fill("Regression Owner");
  await page.getByLabel("Phone", { exact: true }).fill("+63 917 123 4567");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Your profile has been updated.");
  await expect(page.getByRole("link", { name: "Manage my account" })).toContainText("Regression Owner");
  await page.reload();
  await expect(page.getByLabel("Display name", { exact: true })).toHaveValue("Regression Owner");
  await expect(page.getByLabel("Phone", { exact: true })).toHaveValue("+63 917 123 4567");
  await page.getByLabel("Phone", { exact: true }).fill("invalid phone");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "valid phone number" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Phone", { exact: true })).toHaveValue("+63 917 123 4567");
});

test("preferences persist, apply, and reset on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings#preferences");
  await page.getByLabel("Layout density").selectOption("compact");
  await page.getByLabel("Motion", { exact: true }).selectOption("reduced");
  await page.getByLabel("Contrast", { exact: true }).selectOption("high");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await page.getByRole("button", { name: "Reset preferences" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-density", "comfortable");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "system");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "standard");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("profile export contains only personal account fields", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole('region',{name:'Demo sign-in status'})).toContainText('no active sign-in session');
  await expect(page.getByRole('region',{name:'Demo sign-in status'}).getByRole('button')).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('region',{name:'Demo sign-in status'})).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my profile" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("quijada-my-profile.json");
  const path = await file.path();
  expect(path).not.toBeNull();
  const profile = JSON.parse(await readFile(path!, "utf8"));
  expect(Object.keys(profile).sort()).toEqual(["display_name", "email", "phone", "role"]);
  await page.getByRole("link", { name: "Security", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Account security", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Update password", exact: true })).toHaveCount(0);
});

test("owner can filter users and persist a role change", async ({ page }) => {
  const state = seedState();
  state.profiles.push({ id: "demo-staff", display_name: "Tailor Example", role: "staff" }, { id: "demo-customer", display_name: "Customer Example", role: "customer" });
  await page.goto("/settings");
  await page.evaluate(state => localStorage.setItem("salapang-tailors-shop-v3", JSON.stringify(state)), state);
  await page.goto("/settings#access");
  await page.reload();
  await page.getByLabel("Search users").fill("Tailor");
  await expect(page.getByRole("heading", { name: "Customer Example", exact: true })).toHaveCount(0);
  await page.getByLabel("Role for Tailor Example", { exact: true }).selectOption("admin");
  await page.getByRole("button", { name: "Update role", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Access updated for Tailor Example.");
  await page.reload();
  await expect(page.getByLabel("Role for Tailor Example", { exact: true })).toHaveValue("admin");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("salapang-tailors-shop-v3") || "{}"));
  expect(stored.profiles.find((profile: { id: string }) => profile.id === "demo-staff").role).toBe("admin");
  expect(stored.audit_logs.some((entry: { action: string }) => entry.action === "profile.role")).toBe(true);
});
