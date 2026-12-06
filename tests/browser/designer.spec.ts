import { expect, test } from "@playwright/test";

test("sliding preview moves only the movable sash and leaves the estimate unchanged", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const stage = page.getByRole("region", { name: "Elevation workspace" });
  const preview = stage.getByRole("button", { name: "Sliding sash preview" });
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const estimate = properties.getByText("Item material estimate").locator("..").locator("strong");
  await properties.getByText("Tracks and arrangement", { exact: true }).click();
  await properties.getByRole("combobox", { name: "Panel arrangement" }).selectOption("left-fixed");
  const before = await estimate.innerText();
  await preview.press("Enter");
  await expect(preview).toHaveAttribute("aria-pressed", "true");
  const sash = stage.locator("[data-sash-open]");
  await expect(sash).toHaveCount(1);
  await expect(sash).toHaveAttribute("data-pane-motion", "left");
  expect(await sash.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m41)).toBeLessThan(0);
  await expect(estimate).toHaveText(before);
  await preview.press("Enter");
  await expect(sash).toHaveCount(0);
  await preview.click();
  await page.reload();
  await expect(preview).toHaveAttribute("aria-pressed", "false");
  await expect(stage.locator("[data-pane-motion='fixed']")).toHaveCount(1);
});

test("elevation dimensions update immediately and survive display-unit changes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const stage = page.getByRole("region", { name: "Elevation workspace" });
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const width = properties.getByRole("textbox", { name: "Width", exact: true });
  const estimate = properties.getByText("Item material estimate").locator("..").locator("strong");
  const dimension = stage.getByRole("button", { name: "Edit opening width" });
  const canvas = stage.getByRole("textbox", { name: "Canvas width", exact: true });
  await expect(width).toHaveValue("1800");
  const before = await estimate.innerText();

  await dimension.click();
  await expect(canvas).toBeFocused();
  await canvas.fill("1910");
  await expect(dimension).toContainText("1910");
  await expect(width).toHaveValue("1910");
  await expect(estimate).not.toHaveText(before);
  await canvas.press("Enter");
  await expect(canvas).not.toBeVisible();

  await stage.getByLabel("Drawing units").selectOption("fraction");
  await expect(width).toHaveValue("75 3/16");
  await stage.getByLabel("Drawing units").selectOption("mm");
  await expect(width).toHaveValue("1910");
  await stage.getByRole("button", { name: "Undo designer change" }).click();
  await expect(width).toHaveValue("1800");
  await expect(estimate).toHaveText(before);
  await stage.getByRole("button", { name: "Redo designer change" }).click();
  await expect(width).toHaveValue("1910");
});

test("zoomed and panned divider drag uses opening coordinates and supports undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const stage = page.getByRole("region", { name: "Elevation workspace" });
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const title = page.getByRole("group", { name: "Design workflow" }).locator("..").locator("strong");
  await expect(title).toHaveText("2-panel sliding");
  await stage.getByRole("button", { name: "Add vertical divider" }).click();
  await expect(title).toHaveText("Divided opening");
  await stage.getByRole("button", { name: "Undo designer change" }).click();
  await expect(title).toHaveText("2-panel sliding");
  await stage.getByRole("button", { name: "Add vertical divider" }).click();
  const center = properties.getByRole("textbox", { name: "Centerline position" });
  const right = properties.getByRole("textbox", { name: "From right edge", exact: true });
  await expect(center).toHaveValue("900");
  await right.fill("850");
  await right.press("Enter");
  await expect(center).toHaveValue("950");
  await stage.getByRole("button", { name: "Undo designer change" }).click();
  await expect(right).toHaveValue("900");
  await stage.getByRole("button", { name: "Zoom in" }).click();
  await stage.getByRole("button", { name: "Pan drawing" }).click();

  const svg = stage.locator("svg[aria-label^='Editable elevation']");
  const stageBounds = await svg.boundingBox();
  if (!stageBounds) throw new Error("The elevation SVG has no visible bounds.");
  await page.mouse.move(stageBounds.x + 38, stageBounds.y + 110);
  await page.mouse.down();
  await page.mouse.move(stageBounds.x + 94, stageBounds.y + 131, { steps: 5 });
  await page.mouse.up();
  await stage.getByRole("button", { name: "Select panels" }).click();

  const divider = stage.getByRole("button", { name: "Move vertical divider" });
  const bounds = await divider.boundingBox();
  if (!bounds) throw new Error("The selected divider has no visible handle.");
  const pixelsPerMillimeter = await svg.locator("g[data-mm-scale]").evaluate((drawing: SVGGElement) =>
    Math.abs(drawing.getScreenCTM()!.a * Number(drawing.dataset.mmScale)));
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + pixelsPerMillimeter * 100, bounds.y + bounds.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(Math.abs(Number(await center.inputValue()) - 1000)).toBeLessThan(3);
  await stage.getByRole("button", { name: "Undo designer change" }).click();
  await expect(center).toHaveValue("900");
  await divider.press("ArrowRight");
  await expect(center).toHaveValue("901");
  await center.fill("22");
  await center.press("Enter");
  await expect(center).toHaveAttribute("aria-invalid", "true");
});

test("phone layout keeps the elevation visible and exposes a usable properties sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const stage = page.getByRole("region", { name: "Elevation workspace" });
  await expect(stage).toBeVisible();
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  await expect(properties).toBeHidden();
  await page.getByRole("button", { name: "Properties", exact: true }).click();
  await expect(properties).toBeVisible();
  const width = properties.getByRole("textbox", { name: "Width", exact: true });
  await width.fill("1840");
  await width.press("Enter");
  await properties.getByRole("button", { name: "Close properties" }).click();
  await expect(properties).toBeHidden();
  await expect(stage.getByRole("button", { name: "Edit opening width" })).toContainText("1840");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
