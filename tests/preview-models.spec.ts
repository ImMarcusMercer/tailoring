import { expect, test } from "@playwright/test";
import { seedState } from "../lib/shop";
import { mkdir, readFile } from "node:fs/promises";

test("catalog preview loads the supplied bodies and switches sex with size and view controls", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const models: string[] = [];
  page.on("response", response => { if (response.url().endsWith(".glb") && response.ok()) models.push(response.url()); });
  await page.goto("/designs");
  await page.getByRole("button", { name: /Classic Oxford/ }).click();
  const dialog = page.getByRole("dialog", { name: /Classic Oxford design preview/ });
  const selector = dialog.getByRole("group", { name: "Preview sex", exact: true });
  await expect(selector.getByRole("button", { name: "Male", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => models.some(url => url.endsWith("/mannequin_male_M.glb"))).toBe(true);
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(dialog.getByRole("group", { name: "Male garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await expect(dialog.getByText("Loading garment...", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("male-preview.png") });
  await selector.getByRole("button", { name: "Female", exact: true }).click();
  await expect.poll(() => models.some(url => url.endsWith("/mannequin_female_M.glb"))).toBe(true);
  await expect(selector.getByRole("button", { name: "Female", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("group", { name: "Female garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await expect(dialog.getByText("Loading garment...", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("female-preview.png") });
  await dialog.getByRole("button", { name: "XL available", exact: true }).click();
  await expect.poll(() => models.some(url => url.endsWith("/garment_dress-shirt_female_XL.glb"))).toBe(true);
  await expect.poll(() => models.some(url => url.endsWith("/mannequin_female_XL.glb"))).toBe(true);
  await expect(selector.getByRole("button", { name: "Female", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Back", exact: true }).click();
  await dialog.getByRole("button", { name: "Side", exact: true }).click();
  await dialog.getByRole("button", { name: "Front", exact: true }).click();
  await selector.getByRole("button", { name: "Male", exact: true }).click();
  await expect(dialog.getByRole("group", { name: "Male garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  const canvasBounds = await dialog.locator("canvas").boundingBox();
  if (!canvasBounds) throw new Error("The preview canvas has no visible bounds.");
  // Crop to the garment so changing a DOM button cannot satisfy this assertion.
  const clip = { x: canvasBounds.x + canvasBounds.width * .30, y: canvasBounds.y + canvasBounds.height * .40, width: canvasBounds.width * .40, height: canvasBounds.height * .25 };
  const still = await page.screenshot({ clip });
  await dialog.getByRole("button", { name: "Rotate", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Pause", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await page.screenshot({ clip })).equals(still)).toBe(false);
  const turning = await page.screenshot({ clip });
  await expect.poll(async () => (await page.screenshot({ clip })).equals(turning)).toBe(false);
  await dialog.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(dialog.getByRole("link", { name: /Select XL/ })).toBeVisible();
  await expect(dialog.getByText(/3D preview unavailable/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("design editors expose the sex selector on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["/designs/admin", "/designs/admin?custom=1"]) {
    await page.goto(route);
    if (route === "/designs/admin") await page.getByRole("button", {name:"Edit",exact:true}).first().click();
    const dialog = page.getByRole("dialog");
    const selector = dialog.getByRole("group", { name: "Preview sex", exact: true });
    await selector.getByRole("button", { name: "Female", exact: true }).click();
    await expect(dialog.getByRole("group", { name: "Female garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
    await expect(selector.getByRole("button", { name: "Female", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const toolbar = await dialog.getByRole("group", { name: "3D preview controls", exact: true }).boundingBox();
    const canvas = await dialog.locator("canvas").boundingBox();
    expect(toolbar && canvas && toolbar.y + toolbar.height <= canvas.y + 1).toBeTruthy();
  }
});

test("front and back artwork stay on the garment from every view for both sexes", async ({ page }, testInfo) => {
  const state = seedState();
  const artwork = (label: string, color: string) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="${color}"/><path d="M160 10l-15 20h30z" fill="white"/><text x="160" y="105" fill="white" font-size="52" font-family="sans-serif" text-anchor="middle">${label}</text></svg>`).toString("base64")}`;
  const design = state.designs.find(design => design.id === "des-001")!;
  design.front_asset_path = artwork("FRONT", "#d52f32");
  design.back_asset_path = artwork("BACK", "#2450cf");
  await page.addInitScript(state => localStorage.setItem("salapang-tailors-shop-v3", JSON.stringify(state)), state);
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("/designs");
  await page.getByRole("button", { name: /Classic Oxford/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Artwork placement").selectOption("graphic");
  for (const sex of ["Male", "Female"]) {
    await dialog.getByRole("group", { name: "Preview sex", exact: true }).getByRole("button", { name: sex, exact: true }).click();
    await expect(dialog.getByRole("group", { name: `${sex} garment preview`, exact: true })).toHaveAttribute("aria-busy", "false");
    await expect(dialog.getByText("Loading garment...", { exact: true })).toHaveCount(0);
    await expect(dialog.getByText(/3D preview unavailable/)).toHaveCount(0);
    for (const view of ["Front", "Back", "Side"]) {
      await dialog.getByRole("button", { name: view, exact: true }).click();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await dialog.locator(".model-pane").screenshot({ path: testInfo.outputPath(`${sex}-${view}.png`) });
    }
  }
  expect(errors).toEqual([]);
});

test("AI textile passes through the design editor, catalog and order selection", async ({ page }) => {
  test.setTimeout(90000);
  const output = "artifacts/garment-quality/browser-after";
  await mkdir(output, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/designs/admin");
  await page.getByRole("button", {name:"Edit",exact:true}).first().click();
  const editor = page.getByRole("dialog", { name: /Edit / });
  await editor.getByLabel("Design name", { exact: true }).fill("QA Botanical Jersey");
  await editor.getByLabel("Description", { exact: true }).fill("AI generated botanical textile used for the garment atlas integration check.");
  await editor.getByLabel("Category", { exact: true }).selectOption("Jersey");
  for (const side of ["Front", "Back"]) {
    await editor.getByLabel(`${side} artwork (PNG, JPEG, or WebP)`, { exact: true }).setInputFiles("artifacts/garment-quality/fixtures/ai-editor-input.webp");
  }
  await expect(editor.getByLabel("Artwork placement")).toHaveValue("pattern");
  await editor.getByRole("group", { name: "Preview sex", exact: true }).getByRole("button", { name: "Female", exact: true }).click();
  await expect(editor.getByRole("group", { name: "Female garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await editor.screenshot({ path: `${output}/ai-editor-female.png` });
  await editor.getByRole("button", { name: "Update design", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.goto("/designs");
  await page.getByRole("button", { name: /QA Botanical Jersey/ }).click();
  const preview = page.getByRole("dialog", { name: /QA Botanical Jersey design preview/ });
  await expect(preview.getByRole("group", { name: "Male garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  for (const view of ["Front", "Back", "Side"]) {
    await preview.getByRole("button", { name: view, exact: true }).click();
    await preview.locator(".model-pane").screenshot({ path: `${output}/ai-catalog-${view}.png` });
  }
  await preview.getByRole("group", { name: "Preview sex", exact: true }).getByRole("button", { name: "Female", exact: true }).click();
  await expect(preview.getByRole("group", { name: "Female garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await preview.getByRole("link", { name: /Select M/ }).click();
  await expect(page).toHaveURL(/\/orders\/new\?design=/);
  await expect(page.getByLabel("Jersey 1 size", { exact: true })).toHaveValue("M");
  await expect(page.getByLabel("Jersey 1 sex", { exact: true })).toHaveValue("female");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await expect(page.getByLabel("Jersey 2 sex", { exact: true })).toHaveValue("female");
  await page.getByLabel("Jersey 2 sex", { exact: true }).selectOption("male");
  await expect(page.getByLabel("Jersey 1 sex", { exact: true })).toHaveValue("female");
  await page.screenshot({ path: `${output}/ai-order-selection.png` });
  expect(errors).toEqual([]);
});

test("existing shaded jersey can be reviewed as a reference without baking it into fabric", async ({ page }) => {
  await mkdir("artifacts/garment-quality/browser-after", { recursive: true });
  await page.goto("/designs/admin");
  await page.getByRole("button", {name:"Edit",exact:true}).first().click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Category", { exact: true }).selectOption("Jersey");
  await editor.getByLabel("Front artwork (PNG, JPEG, or WebP)", { exact: true }).setInputFiles("public/assets/3d/renders/jersey_male_M_front.png");
  await editor.getByLabel("Artwork placement").selectOption("reference");
  await expect(editor.getByRole("group", { name: "Male garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await editor.screenshot({ path: "artifacts/garment-quality/browser-after/existing-jersey-reference.png" });
});

test("fabric-pattern draft requests stay private and preview returned artwork before download", async ({ page }) => {
  const image = `data:image/png;base64,${(await readFile("artifacts/garment-quality/fixtures/ai-textile-source.png")).toString("base64")}`;
  const outputs: string[] = [];
  await page.route("**/api/custom-design/requests", route => route.fulfill({ json: { requests: [{ id: "qa-pattern", name: "Botanical pattern request", category: "Jersey", description: "Navy botanical sprigs with coral diagonals.", colors: "navy, teal, coral", fabric: "cotton", details: "flat repeat", status: "submitted" }] } }));
  await page.route("**/api/custom-design/generate", route => {
    outputs.push(route.request().postDataJSON().outputMode);
    return route.fulfill({ json: { image, outputMode: "fabric-pattern" } });
  });
  await page.goto("/designs/custom");
  await page.getByRole("button", { name: "Generate fabric pattern", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Fabric pattern draft", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Male garment preview", exact: true })).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("link", { name: "Download draft", exact: true })).toHaveAttribute("download", "fabric-pattern.webp");
  const prepared = await page.getByRole("link", { name: "Download draft", exact: true }).getAttribute("href");
  expect(Buffer.from(prepared!.split(",")[1], "base64").byteLength).toBeLessThanOrEqual(750 * 1024);
  await expect(page.getByRole("link", { name: "Download original", exact: true })).toHaveAttribute("href", image);
  await expect(page.getByText("This image is private and still requires admin approval.")).toBeVisible();
  expect(outputs).toEqual(["fabric-pattern"]);
});
