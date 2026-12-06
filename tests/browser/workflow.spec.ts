import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { estimate, quoteTotals } from "../../src/domain/engine";
import { companyName, money, type Workspace } from "../../src/domain/model";

const workspaceKey = "manalo-glass.workspace.v1";
const projectName = "Harbor View Extension";
const customerName = "Sample Harbour Client";
const review = ".impeccable/review";

async function stored(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined, workspaceKey);
}

async function savedProject(page: Page) {
  const workspace = await stored(page);
  return workspace?.projects.find((project) => project.name === projectName);
}

const quoteTotal = (page: Page) => page.locator("[aria-label='Customer quotation'] .biz-letter-grand dd");
const takeoffBase = (page: Page) => page.locator(".biz-estimate-summary .biz-summary-total dd");

test("new customer through project, estimate, recosted print and deposit", async ({ page }, testInfo) => {
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  mkdirSync(review, { recursive: true });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Puerto Princesa Residence" })).toBeVisible();
  await expect(page).toHaveTitle(`${companyName} · Fabrication Studio`);
  await expect(page.getByRole("complementary", { name: "Main navigation" }).getByText(companyName, { exact: true })).toBeVisible();
  await page.screenshot({ path: `${review}/desktop.png`, fullPage: true, animations: "disabled" });

  const workspaceNav = page.getByRole("navigation", { name: "Workspace", exact: true });
  const tabs = page.getByRole("navigation", { name: "Project sections", exact: true });
  await page.getByRole("button", { name: "New Project", exact: true }).click();
  await page.getByLabel("Project name", { exact: true }).fill(projectName);
  await page.getByLabel("Project site", { exact: true }).fill("Puerto Princesa, Palawan");
  await page.getByRole("button", { name: "Add new customer", exact: true }).click();
  await page.getByLabel("Customer name", { exact: true }).fill(customerName);
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: projectName, exact: true })).toBeVisible();
  await expect(page.getByText(customerName, { exact: true })).toBeVisible();
  await expect.poll(async () => {
    const current = await stored(page);
    const project = current?.projects.find((item) => item.name === projectName);
    return current?.customers.find((customer) => customer.id === project?.customerId)?.name;
  }).toBe(customerName);
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: "798 Series sliding window, 2 tracks · 2 panels", exact: true }).click();
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  await page.getByRole("combobox", { name: "Panel count", exact: true }).selectOption("3");
  await expect(page.getByRole("button", { name: "Panel A, Sliding", exact: true }).getByText("A3", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Change design", exact: true }).click();
  await page.getByRole("button", { name: "Tubular Frames", exact: true }).click();
  await page.getByRole("button", { name: "Tubular fixed frame, 1 fixed pane", exact: true }).click();
  const drawing = page.locator('svg[aria-label="Editable elevation of W-01"]');
  await expect(drawing).toBeVisible();
  const beforeDrawing = await drawing.innerHTML();
  const width = page.getByLabel(/^Width/);
  const height = page.getByLabel(/^Height/);
  await width.fill("1500"); await width.press("Enter");
  await height.fill("1050"); await height.press("Enter");
  await page.getByRole("combobox", { name: "Finish", exact: true }).selectOption("Black");
  await page.getByRole("combobox", { name: "Glass", exact: true }).selectOption("Tinted 6 mm");
  await page.getByLabel("Quantity", { exact: true }).fill("2");
  await page.getByLabel("Quantity", { exact: true }).press("Enter");
  await page.getByRole("button", { name: "Add vertical divider", exact: true }).click();
  const center = page.getByLabel(/^Centerline position/);
  await center.fill("720"); await center.press("Enter");
  await expect(drawing.getByRole("button", { name: "Move vertical divider" })).toBeVisible();
  expect(await drawing.innerHTML()).not.toBe(beforeDrawing);
  await page.getByRole("button", { name: "Save item", exact: true }).click();
  await expect.poll(async () => (await savedProject(page))?.items[0]).toMatchObject({
    width: 1500, height: 1050, finish: "Black", glass: "Tinted 6 mm", quantity: 2, scene: { kind: "split", ratio: 0.48 },
  });

  await tabs.getByRole("button", { name: "Estimate", exact: true }).click();
  const bill = page.getByRole("region", { name: "Bill of materials" });
  await expect(bill.getByText("W-01").first()).toBeVisible();
  await expect(bill.getByText("Glass", { exact: false }).first()).toBeVisible();
  const firstState = (await stored(page))!;
  const firstProject = firstState.projects.find((project) => project.name === projectName)!;
  const calculated = estimate(firstProject, firstProject.items, firstState.settings.cutting);
  expect(calculated.problems).toEqual([]);
  await expect(takeoffBase(page)).toHaveText(money(calculated.base));
  await page.screenshot({ path: `${review}/estimate.png`, fullPage: true, animations: "disabled" });

  await tabs.getByRole("button", { name: "Quotation", exact: true }).click();
  await expect(quoteTotal(page)).toHaveText(money(quoteTotals(firstProject, firstState.settings.cutting).total));
  await tabs.getByRole("button", { name: "Cutting Plans", exact: true }).click();
  await page.getByRole("button", { name: "Generate cutting plan" }).click();
  await expect(page.getByRole("img", { name: /Stock bar/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Glass\s+\d+$/ }).click();
  await expect(page.getByRole("img", { name: /Tinted 6 mm layout/ }).first()).toBeVisible();
  await expect.poll(async () => (await savedProject(page))?.plan?.problems).toEqual([]);
  const beforePlan = (await savedProject(page))!.plan!;
  expect(beforePlan.scope).toEqual([firstProject.items[0].id]);
  expect(beforePlan.sheets.flatMap((sheet) => sheet.placements)).toHaveLength(4);
  await page.screenshot({ path: `${review}/cutting.png`, fullPage: true, animations: "disabled" });

  await workspaceNav.getByRole("button", { name: "Materials", exact: true }).click();
  await page.getByLabel("Search materials", { exact: true }).fill("GL-06-TI");
  await page.getByRole("button", { name: "Edit GL-06-TI", exact: true }).click();
  await page.getByLabel("Unit price (PHP)", { exact: true }).fill("95.00");
  await page.getByRole("button", { name: "Save material", exact: true }).click();
  await expect(page.getByRole("cell", { name: /95\.00/ })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(projectName) }).click();
  await tabs.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(takeoffBase(page)).toHaveText(money(calculated.base));
  await page.getByRole("button", { name: "Reprice draft", exact: true }).click();
  await page.getByRole("button", { name: "Apply price snapshot", exact: true }).click();
  await expect.poll(async () => (await savedProject(page))?.materials.find((material) => material.code === "GL-06-TI")?.price).toBe(9500);
  const pricedProject = (await savedProject(page))!;
  const priced = estimate(pricedProject, pricedProject.items, firstState.settings.cutting);
  expect(priced.base).toBeGreaterThan(calculated.base);
  await expect(takeoffBase(page)).toHaveText(money(priced.base));

  await tabs.getByRole("button", { name: "Cutting Plans", exact: true }).click();
  await expect(page.getByText(/Needs regeneration|Regenerate|stale/i).first()).toBeVisible();
  await page.getByRole("button", { name: "Generate cutting plan" }).click();
  await tabs.getByRole("button", { name: "Quotation", exact: true }).click();
  const markup = page.getByLabel("Markup", { exact: true });
  await markup.fill("42"); await markup.press("Enter");
  await expect.poll(async () => (await savedProject(page))?.pricing.markup).toBe(42);
  const latest = quoteTotals((await savedProject(page))!, firstState.settings.cutting);
  await expect(quoteTotal(page)).toHaveText(money(latest.total));
  await page.getByRole("button", { name: "Issue quotation", exact: true }).click();
  await page.getByRole("button", { name: "Accept revision", exact: true }).click();
  await expect(quoteTotal(page)).toHaveText(money(latest.total));
  await page.evaluate(() => { window.print = () => { document.body.dataset.printInvoked = "yes"; }; });
  await page.getByRole("button", { name: "Print / Save as PDF", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-print-invoked", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Quotation", exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "Customer quotation" }).getByText(companyName, { exact: true })).toBeVisible();
  await expect(page.locator(".app-sidebar")).not.toBeVisible();
  await expect(page.getByRole("img", { name: "W-01 elevation" })).toBeVisible();
  await page.pdf({ path: testInfo.outputPath("fresh-project-quotation.pdf"), printBackground: true, preferCSSPageSize: true });
  await page.screenshot({ path: `${review}/quotation.png`, fullPage: true, animations: "disabled" });
  await page.emulateMedia({ media: "screen" });

  await tabs.getByRole("button", { name: "Payments", exact: true }).click();
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  await page.getByLabel("Amount", { exact: true }).fill("1000.00");
  await page.getByLabel("Reference", { exact: true }).fill("SAMPLE-DEPOSIT");
  await page.getByRole("button", { name: "Save payment", exact: true }).click();
  const summary = page.locator(".biz-payment-summary");
  await expect(summary.getByText(money(latest.total), { exact: true })).toBeVisible();
  await expect(summary.getByText(money(latest.total - 100000), { exact: true })).toBeVisible();
  await expect.poll(async () => (await savedProject(page))?.payments[0]?.amount).toBe(100000);
  await page.reload();
  await expect(page.getByRole("heading", { name: projectName, exact: true })).toBeVisible();
  await expect(page.getByLabel(/^Width/)).toHaveValue("1500");
  await tabs.getByRole("button", { name: "Payments", exact: true }).click();
  await expect(page.getByText("SAMPLE-DEPOSIT")).toBeVisible();
  await expect(summary.getByText(money(latest.total - 100000), { exact: true })).toBeVisible();
  await expect(summary.getByText(money(latest.total), { exact: true })).toBeVisible();
  expect(failures).toEqual([]);
});

test("390 px designer and estimate remain within the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Puerto Princesa Residence" })).toBeVisible();
  await expect(page.locator(".topbar-mobile-brand").getByText(companyName, { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Elevation workspace" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  mkdirSync(review, { recursive: true });
  await page.screenshot({ path: `${review}/mobile.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Properties", exact: true }).click();
  await expect(page.getByLabel(/^Width/)).toBeVisible();
  await page.getByRole("button", { name: "Close properties" }).click();
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(takeoffBase(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
