import { expect, test, type Page } from "@playwright/test";
import { estimate } from "../../src/domain/engine";
import { money, number, type Workspace } from "../../src/domain/model";
import { createDemo } from "../../src/domain/seed";

const key = "manalo-glass.workspace.v1";
const liveTakeoff = (page: Page) => page.locator("summary").filter({ hasText: "Live takeoff" });
const openTab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name, exact: true }).click();

test("a live cut list follows geometry and total quantity, then shares the saved job estimate", async ({ page }) => {
  const sample = createDemo();
  const project = sample.projects[0];
  const item = project.items[0];
  const headTrack = project.materials.find((material) => material.code === "798-HETR-BL")!;
  const sampleTakeoff = estimate(project, project.items, sample.settings.cutting);
  const headCut = sampleTakeoff.lines.find((line) => line.itemId === item.id && line.materialId === headTrack.id)!;
  const newWidth = item.width + 250;
  await page.goto("/");
  const summary = liveTakeoff(page);
  await expect(summary).toBeVisible();
  await expect(page.getByRole("table", { name: "Fabricator cut list" })).not.toBeVisible();
  await expect(summary.getByText(money(sampleTakeoff.byItem[item.id]), { exact: true })).toBeVisible();
  await summary.click();

  const cuts = page.getByRole("table", { name: "Fabricator cut list" });
  await expect(cuts.getByRole("columnheader", { name: /W × H/ })).toBeVisible();
  const cutRow = cuts.getByRole("row").filter({ hasText: headTrack.code });
  await expect(cutRow.getByRole("cell").first()).toHaveText(number(headCut.length!, 3));
  await expect(cutRow.getByRole("cell").nth(1)).toHaveText(headCut.angle ?? "—");
  const glazing = sampleTakeoff.lines.find((line) => line.itemId === item.id && line.category === "Glass")!;
  const glassSku = project.materials.find((material) => material.id === glazing.materialId)!.code;
  await expect(cuts.getByRole("row").filter({ hasText: glassSku }).getByRole("cell").first())
    .toHaveText(`${number(glazing.width!, 3)} × ${number(glazing.length!, 3)}`);

  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const width = properties.getByRole("textbox", { name: "Width", exact: true });
  await width.fill(String(newWidth));
  await expect(cutRow.getByRole("cell").first()).not.toHaveText(number(headCut.length!, 3));
  await width.press("Enter");
  const quantity = properties.getByLabel("Quantity", { exact: true });
  await quantity.fill("3");
  await quantity.press("Enter");
  await expect(cutRow.getByRole("cell").last()).toHaveText(String(headCut.quantity * 3));
  await expect.poll(async () => {
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined, key);
    return stored?.projects[0].items[0];
  }).toMatchObject({ width: newWidth, quantity: 3 });
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).workspace as Workspace, key);
  const current = stored.projects[0];
  const currentTakeoff = estimate(current, current.items, stored.settings.cutting);
  const currentAmount = money(currentTakeoff.byItem[item.id]);
  const currentGlass = currentTakeoff.lines.find((line) => line.itemId === item.id && line.category === "Glass")!;
  const currentSize = `${number(currentGlass.width!, 3)} × ${number(currentGlass.length!, 3)}`;
  await expect(cuts.getByRole("row").filter({ hasText: glassSku }).getByRole("cell").first()).toHaveText(currentSize);
  await expect(summary.getByText(currentAmount, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Materials and pricing", exact: true }).click();
  const prices = page.getByRole("table", { name: "Materials and pricing" });
  const priceRow = prices.getByRole("row").filter({ hasText: headTrack.code });
  const price = currentTakeoff.lines.find((line) => line.itemId === item.id && line.materialId === headTrack.id)!;
  await expect(priceRow.getByRole("cell").last()).toHaveText(money(price.cost));
  await expect(priceRow.getByRole("cell").nth(2)).toHaveText(`${money(headTrack.price)} / ${headTrack.unit}`);

  await openTab(page, "Estimate");
  await page.getByLabel("Scope", { exact: true }).selectOption("selected");
  const bill = page.getByRole("region", { name: "Bill of materials" });
  await expect(bill.getByRole("columnheader", { name: /W × H/ })).toBeVisible();
  await expect(bill.getByRole("row").filter({ hasText: glassSku }).getByRole("cell").nth(2)).toHaveText(currentSize);
  await expect(page.locator(".biz-estimate-summary .biz-summary-total dd")).toHaveText(currentAmount);
  await page.getByRole("button", { name: "Costing policies", exact: true }).click();
  await page.getByRole("combobox", { name: "Aluminum", exact: true }).selectOption("stock");
  await openTab(page, "Designer");
  await liveTakeoff(page).click();
  await expect(page.getByText("Takeoff incomplete", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Materials and pricing", exact: true }).click();
  await expect(page.getByRole("table", { name: "Materials and pricing" }).getByRole("row").filter({ hasText: headTrack.code }).getByRole("cell").last())
    .toHaveText("Pending");
});

test.describe("touch takeoff", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the takeoff expands and scrolls within the designer", async ({ page }) => {
    await page.goto("/");
    const summary = liveTakeoff(page);
    await expect(summary).toBeVisible();
    await summary.click();
    await expect(page.getByRole("table", { name: "Fabricator cut list" })).toBeVisible();
    await page.getByRole("button", { name: "Materials and pricing", exact: true }).click();
    const scroll = page.getByRole("region", { name: "Materials and pricing rows" });
    await expect(scroll).toBeVisible();
    expect(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await summary.click();
    await expect(page.getByRole("table", { name: "Materials and pricing" })).not.toBeVisible();
  });
});
