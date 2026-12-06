import { expect, test, type Page } from "@playwright/test";
import { money, type Workspace } from "../../src/domain/model";
import { createDemo } from "../../src/domain/seed";
import { duplicateItem } from "../../src/domain/transactions";

const workspaceKey = "manalo-glass.workspace.v1";
const quoteAmount = (page: Page) => page.locator(".biz-letter-grand dd");
const estimateAmount = (page: Page) => page.locator(".biz-estimate-summary .biz-summary-total dd");
const balance = (page: Page) => page.locator(".biz-payment-summary .biz-summary-total dd");
const openTab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name, exact: true }).click();

async function savedSample(page: Page) {
  return page.evaluate((key) => {
    const workspace = JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined;
    return workspace?.projects.find((project) => project.id === "demo-residence");
  }, workspaceKey);
}

test("sheet playback follows saved cuts, supports keyboard scrubbing, and keeps all cuts in print", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await openTab(page, "Cutting Plans");
  await page.getByRole("button", { name: "Generate cutting plan" }).click();
  await page.getByRole("button", { name: /^Glass\s+\d+$/ }).click();
  const sheet = page.locator(".biz-sheet-record").first();
  const markers = sheet.locator(".biz-cut-marker");
  const slider = sheet.getByRole("slider", { name: "Cut step" });
  await expect.poll(async () => Boolean((await savedSample(page))?.plan)).toBe(true);
  const savedPlan = (await savedSample(page))!.plan!;
  const stock = savedPlan.sheets.find(({ category }) => category === "Glass")!;
  expect(stock.cuts.length).toBeGreaterThan(1);
  await expect(markers).toHaveCount(stock.cuts.length);
  await sheet.getByRole("button", { name: "Play cuts", exact: true }).click();
  await expect(slider).toHaveValue("2");
  await sheet.getByRole("button", { name: "Pause cuts", exact: true }).click();
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await expect(markers.first()).toHaveAttribute("data-cut-state", "active");
  const cut = stock.cuts[0];
  const scale = 760 / Math.max(stock.width, stock.length);
  const coordinate = await markers.first().locator("line").first().getAttribute(cut.axis === "x" ? "x1" : "y1");
  expect(Number(coordinate)).toBeCloseTo(cut.at * scale, 4);
  await expect(markers.nth(1)).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(markers.nth(1)).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await sheet.getByRole("button", { name: "Show all cuts", exact: true }).click();
  await expect(markers.nth(1)).toBeVisible();
  expect((await savedSample(page))!.plan).toEqual(savedPlan);
});

test("scoped stock plans gate quotation pricing while issued revisions and deposits stay intact", async ({ page }) => {
  await page.goto("/");
  await openTab(page, "Items");
  for (const tag of ["W-01", "W-02"]) {
    await page.getByRole("checkbox", { name: `Mark ${tag} for estimate or cutting scope`, exact: true }).check();
  }
  await openTab(page, "Estimate");
  await page.getByLabel("Scope", { exact: true }).selectOption("selected");
  const bill = page.getByRole("region", { name: "Bill of materials" });
  await expect(bill.getByText("W-01", { exact: true }).first()).toBeVisible();
  await expect(bill.getByText("W-02", { exact: true }).first()).toBeVisible();
  await expect(bill.getByText("W-03", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Costing policies" }).click();
  await page.getByRole("combobox", { name: "Aluminum", exact: true }).selectOption("stock");

  await openTab(page, "Cutting Plans");
  await page.getByLabel("Scope", { exact: true }).selectOption("selected");
  await page.getByRole("button", { name: "Generate cutting plan", exact: true }).click();
  await expect(page.getByText("Current plan", { exact: true })).toBeVisible();
  await expect.poll(async () => (await savedSample(page))?.plan?.scope).toEqual(["demo-w01", "demo-w02"]);

  await openTab(page, "Quotation");
  const print = page.getByRole("button", { name: "Print / Save as PDF", exact: true });
  const issue = page.getByRole("button", { name: "Issue quotation", exact: true });
  const pending = "Pending cutting plan";
  const quoteRow = page.getByRole("article", { name: "Customer quotation" }).getByRole("row").filter({ hasText: "W-01" });
  const materialBase = page.locator(".biz-side-breakdown > div").filter({ hasText: "Material base" }).locator("dd");
  await expect(issue).toBeDisabled();
  await expect(print).toBeDisabled();
  await expect(quoteAmount(page)).toHaveText(pending);
  await expect(quoteRow.getByRole("cell", { name: pending, exact: true })).toHaveCount(2);
  await expect(materialBase).toHaveText(pending);
  await page.getByRole("button", { name: "Generate whole-project plan", exact: true }).click();
  await expect(issue).toBeEnabled();
  await issue.click();
  await page.getByRole("button", { name: "Accept revision", exact: true }).click();
  await expect.poll(async () => (await savedSample(page))?.quotes.length).toBe(1);
  const first = (await savedSample(page))!.quotes[0];
  await expect(quoteAmount(page)).toHaveText(money(first.totals.total));

  await openTab(page, "Payments");
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("1200.50");
  await page.getByLabel("Reference", { exact: true }).fill("STOCK-DEPOSIT");
  await page.getByRole("button", { name: "Save payment", exact: true }).click();
  await expect(balance(page)).toHaveText(money(first.totals.total - 120050));

  await openTab(page, "Designer");
  const width = page.getByRole("complementary", { name: "Designer properties" }).getByRole("textbox", { name: "Width", exact: true });
  await width.fill("1900");
  await width.press("Enter");
  await openTab(page, "Quotation");
  const revise = page.getByRole("button", { name: "Issue revision", exact: true });
  await expect(revise).toBeDisabled();
  await expect(print).toBeDisabled();
  await expect(quoteAmount(page)).toHaveText(pending);
  await expect(quoteRow.getByRole("cell", { name: pending, exact: true })).toHaveCount(2);
  await expect(materialBase).toHaveText(pending);
  const versions = page.getByLabel("Quotation version", { exact: true });
  await versions.selectOption(first.id);
  await expect(print).toBeEnabled();
  await expect(quoteAmount(page)).toHaveText(money(first.totals.total));
  await versions.selectOption("draft");
  await expect(quoteAmount(page)).toHaveText(pending);
  await page.getByRole("button", { name: "Generate whole-project plan", exact: true }).click();
  await expect(revise).toBeEnabled();
  await expect(print).toBeEnabled();
  await expect(quoteRow.getByRole("cell").last()).toHaveText(/^₱[\d,]+\.\d{2}$/);
  const markup = page.getByLabel("Markup", { exact: true });
  await markup.fill("65");
  await markup.press("Enter");
  await revise.click();
  await page.getByRole("button", { name: "Accept revision", exact: true }).click();
  await expect.poll(async () => (await savedSample(page))?.quotes.length).toBe(2);
  const second = (await savedSample(page))!.quotes[1];
  await expect(quoteAmount(page)).toHaveText(money(second.totals.total));
  expect(first.totals.lines[0].item.width).toBe(1800);
  expect(second.totals.lines[0].item.width).toBe(1900);
  expect(second.totals.total).not.toBe(first.totals.total);
  expect(second.number).toBe(first.number);

  await openTab(page, "Payments");
  await expect(balance(page)).toHaveText(money(second.totals.total - 120050));
  const deposit = page.getByRole("row").filter({ hasText: "STOCK-DEPOSIT" });
  await expect(deposit.getByText("Rev. 1", { exact: true })).toBeVisible();
  await deposit.getByRole("button", { name: "Void", exact: true }).click();
  await page.getByLabel("Correction reason", { exact: true }).fill("Duplicate bank entry");
  await page.getByRole("button", { name: "Void payment", exact: true }).click();
  await expect(deposit.getByText("Voided", { exact: true })).toBeVisible();
  await expect(balance(page)).toHaveText(money(second.totals.total));
  await expect.poll(async () => (await savedSample(page))?.payments[0]).toMatchObject({
    amount: 120050, quoteId: first.id, voidReason: "Duplicate bank entry",
  });
});

test("a long A4 quotation renders all elevations and produces a multipage PDF", async ({ page }, testInfo) => {
  const workspace = createDemo();
  const project = workspace.projects[0];
  for (let index = 0; index < 23; index += 1) {
    const item = duplicateItem(project.items[0], project.items);
    project.items.push({
      ...item,
      description: "Two-panel sliding window with exterior-grade finish and an opening-side note for client review.",
      location: `Residential wing, position ${index + 1}`,
    });
  }
  await page.addInitScript(({ key, workspace }) => {
    localStorage.setItem(key, JSON.stringify({ revision: 1, workspace }));
  }, { key: workspaceKey, workspace });
  await page.goto("/");
  await openTab(page, "Quotation");
  await page.getByRole("button", { name: "Issue quotation", exact: true }).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("article", { name: "Customer quotation" }).getByRole("img")).toHaveCount(project.items.length);
  await expect(page.getByRole("columnheader", { name: "Opening", exact: true })).toBeVisible();
  await expect(page.locator(".app-sidebar")).not.toBeVisible();
  const pdf = await page.pdf({ path: testInfo.outputPath("multi-page-quotation.pdf"), preferCSSPageSize: true, printBackground: true });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0).toBeGreaterThan(1);
});

test.describe("390 px touch workspace", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a material dialog saves without moving the viewport and repricing is deliberate", async ({ page }) => {
    await page.goto("/");
    await openTab(page, "Estimate");
    const original = await estimateAmount(page).innerText();
    await page.getByRole("button", { name: "Edit materials", exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByLabel("Search materials", { exact: true }).fill("798-HETR-BL");
    await page.getByRole("button", { name: "Edit 798-HETR-BL", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Edit material" });
    await dialog.getByLabel("Unit price (PHP)", { exact: true }).fill("830");
    await dialog.getByRole("button", { name: "Save material", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await page.getByRole("button", { name: "Back to project estimate", exact: true }).click();
    await expect(estimateAmount(page)).toHaveText(original);
    await page.getByRole("button", { name: "Reprice draft", exact: true }).click();
    await expect(page.getByText("Current catalog", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Apply price snapshot", exact: true }).click();
    await expect(estimateAmount(page)).not.toHaveText(original);

    await openTab(page, "Quotation");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole("button", { name: "Edit pricing", exact: true }).click();
    await expect(page.getByLabel("Contingency", { exact: true })).toBeFocused();
  });
});
