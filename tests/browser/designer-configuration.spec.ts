import { expect, test } from "@playwright/test";

test("a child of a tubular layout keeps its own insert series, type and finish", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const items = page.getByRole("complementary", { name: "Designer items" });
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const elevation = page.getByRole("region", { name: "Elevation workspace" });
  await items.getByRole("button", { name: /W-04 .*Stair landing/ }).click();
  await elevation.getByRole("button", { name: "Panel B, Fixed" }).click();
  const type = properties.getByRole("combobox", { name: "Panel type" });
  await expect(type.locator("option")).toHaveText(["Fixed"]);
  await properties.getByRole("checkbox", { name: "Independent insert frame", exact: true }).check();
  await expect(elevation.locator("[data-insert-frame='true'][data-assembly-series='Tubular']")).toHaveCount(1);
  await properties.getByRole("combobox", { name: "Series" }).selectOption("900");
  await type.selectOption("Door");
  await properties.getByRole("combobox", { name: "Finish", exact: true }).selectOption("Black");
  await expect(elevation.getByRole("button", { name: "Panel B, Door" })).toBeVisible();
  await expect(elevation.locator("[data-insert-frame='true'][data-assembly-series='900']")).toHaveCount(1);
  await expect(elevation.getByRole("button", { name: "Panel A, Fixed" })).toBeVisible();
  await expect(properties.getByText(/Inside insert/)).toBeVisible();

  await elevation.getByRole("button", { name: "Move horizontal divider" }).click();
  await expect(properties.getByRole("combobox", { name: "Shared frame finish" })).toHaveValue("White");
  const fromTop = properties.getByRole("textbox", { name: "Centerline position" });
  const fromBottom = properties.getByRole("textbox", { name: "From bottom edge" });
  await expect(fromTop).toHaveValue("406");
  await fromBottom.fill("1000");
  await fromBottom.press("Enter");
  await expect(fromTop).toHaveValue("450");
  await elevation.getByRole("button", { name: "Undo designer change" }).click();
  await expect(fromTop).toHaveValue("406");
  await expect(fromBottom).toHaveValue("1044");
});

test("a supported three-track layout exposes screen and compatible hardware controls", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const items = page.getByRole("complementary", { name: "Designer items" });
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const elevation = page.getByRole("region", { name: "Elevation workspace" });
  await items.getByRole("button", { name: /W-02 .*Primary bedroom/ }).click();
  await properties.getByText("Tracks and arrangement", { exact: true }).click();
  const tracks = properties.getByRole("combobox", { name: "Tracks" });
  await tracks.selectOption("3");
  await properties.getByRole("combobox", { name: "Panel arrangement" }).selectOption("left-fixed");
  await properties.getByRole("combobox", { name: "Sliding screen mesh" }).selectOption("mesh-roll");
  await expect(properties.getByRole("combobox", { name: "Opening direction" })).toBeHidden();
  await expect(elevation.getByText("F", { exact: true })).toBeVisible();
  await expect(elevation.locator("[data-sliding-tracks='3']")).toHaveCount(1);
  await expect(elevation.locator("[data-screen-pane]")).toHaveCount(1);

  await properties.getByText("Hardware", { exact: true }).click();
  const lock = properties.getByRole("combobox", { name: "Lock", exact: true });
  await expect(lock.locator('option[value="fab-lock-900"]')).toHaveCount(0);
  await lock.selectOption("fab-lock-sliding");
  await expect(lock).toHaveValue("fab-lock-sliding");
  await expect(properties.getByText("Item material estimate").locator("..").locator("strong")).toContainText("₱");
  await page.locator("summary").filter({ hasText: "Live takeoff" }).click();
  const cuts = page.getByRole("table", { name: "Fabricator cut list" });
  await expect(cuts.getByRole("row").filter({ hasText: "ME-ROLL" }).getByRole("cell").last()).toHaveText("2");
  await expect(cuts.getByRole("row").filter({ hasText: "900-H3-BL" }).getByRole("cell").last()).toHaveText("2");
});
