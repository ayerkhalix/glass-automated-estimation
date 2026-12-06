import { expect, test, type Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/model";

const control = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const stage = (page: Page) => page.getByRole("region", { name: "Elevation workspace" });
const props = (page: Page) => page.getByRole("complementary", { name: "Designer properties" });
const sections = (page: Page) => page.getByRole("navigation", { name: "Project sections" });
const phone = (page: Page) => (page.viewportSize()?.width ?? 1440) <= 640;

async function field(page: Page, label: string, value: number) {
  if (phone(page) && !await props(page).isVisible()) await control(page, "Properties").click();
  const field = props(page).getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.press("Enter");
}

async function hideProperties(page: Page) {
  if (phone(page) && await props(page).isVisible()) await props(page).getByRole("button", { name: "Close properties", exact: true }).click();
}

async function startProject(page: Page, name: string) {
  await page.goto("/");
  await control(page, "New Project").click();
  await page.getByLabel("Project name", { exact: true }).fill(name);
  await control(page, "Create project").click();
}

async function custom(page: Page, width: number, height: number, quantity = 1, finish = "Wood", profile = "fab-t45-wood") {
  await sections(page).getByRole("button", { name: "Items", exact: true }).click();
  await control(page, "Add item").click();
  await page.getByRole("button", { name: /^Custom Tubular Frame/ }).click();
  await expect(control(page, "Advanced designer")).toHaveAttribute("aria-pressed", "true");
  await field(page, "Width", width);
  await field(page, "Height", height);
  await field(page, "Quantity", quantity);
  await props(page).getByRole("combobox", { name: "Finish", exact: true }).selectOption(finish);
  await props(page).getByText("Frame connection", { exact: true }).click();
  await props(page).getByLabel("Frame profile", { exact: true }).selectOption(profile);
  await hideProperties(page);
}

async function panel(page: Page, letter: string) {
  await hideProperties(page);
  await stage(page).getByRole("button", { name: new RegExp(`^Panel ${letter},`) }).click();
}

async function divide(page: Page, axis: "vertical" | "horizontal", value: number, fromFarEdge = false) {
  await stage(page).getByRole("button", { name: `Add ${axis} divider`, exact: true }).click();
  await field(page, fromFarEdge ? axis === "vertical" ? "From right edge" : "From bottom edge" : "Centerline position", value);
  await hideProperties(page);
}

async function insert(page: Page, search: string, match: RegExp) {
  await stage(page).getByRole("button", { name: "Choose panel insert", exact: true }).click();
  const catalog = page.getByRole("dialog", { name: "Choose a panel insert", exact: true });
  await catalog.getByLabel("Search designs").fill(search);
  await catalog.getByRole("button", { name: match }).click();
  const editor = page.getByRole("dialog", { name: /^Configure .* insert$/ });
  await expect(editor.getByRole("img", { name: "Insert elevation" })).toBeVisible();
  return editor;
}

async function setOfferedTotal(page: Page, tag: string, value: string) {
  await sections(page).getByRole("button", { name: "Items", exact: true }).click();
  await control(page, tag).click();
  await control(page, "Edit item").click();
  const amount = page.getByLabel("Offered line total", { exact: true });
  await amount.fill(value);
  await amount.press("Enter");
  await control(page, "Done").click();
}

async function stored(page: Page, name: string) {
  return page.evaluate((name) => {
    const workspace = JSON.parse(localStorage.getItem("manalo-glass.workspace.v1") || "{}").workspace as Workspace | undefined;
    return workspace?.projects.find((project) => project.name === name);
  }, name);
}

test("the storefront and cashier can be laid out from scratch and supplier gaps block fabrication", async ({ page }) => {
  test.setTimeout(150_000);
  const title = "Tutorial storefront rebuild";
  await startProject(page, title);
  await custom(page, 2700, 2500);
  await divide(page, "vertical", 1800);
  await panel(page, "A"); await divide(page, "horizontal", 400);
  await panel(page, "A"); await divide(page, "vertical", 900);
  await panel(page, "D"); await divide(page, "horizontal", 430);
  if (!await props(page).isVisible()) await control(page, "Properties").click();
  await props(page).getByLabel("Align with adjacent divider", { exact: true }).selectOption("400");
  for (const section of ["A", "B", "D"]) {
    await panel(page, section);
    const editor = await insert(page, "YC 38 awning", /^YC 38 awning window, 1 opening sash$/);
    await editor.getByLabel("Hinge", { exact: true }).selectOption("stay");
    await editor.getByRole("button", { name: "Confirm insert", exact: true }).click();
  }
  await panel(page, "C");
  const door = await insert(page, "900 sliding glass door 2 tracks 2 panels", /^Use reference geometry: 900 Series sliding glass door, 2 tracks · 2 panels$/);
  await expect(door.getByText(/threshold, stiles/).first()).toBeVisible();
  await door.getByRole("button", { name: "Confirm insert", exact: true }).click();
  await control(page, "Inspect lower frame").click();
  await expect(stage(page).locator('[data-frame-inspection="bottom"]')).toHaveCount(1);
  await expect(stage(page).getByText(/verified threshold and frame-joint rule/)).toBeVisible();
  await control(page, "Save item").click();
  await expect.poll(async () => (await stored(page, title))?.items[0]?.width).toBe(2700);

  await custom(page, 2000, 1350);
  await divide(page, "horizontal", 450, true);
  await panel(page, "B");
  const cashier = await insert(page, "798 F/S/S/F", /^798 Series sliding window, 2 tracks · 4 panels · F\/S\/S\/F$/);
  await cashier.getByLabel("Lock", { exact: true }).selectOption("latch");
  await cashier.getByLabel("Roller", { exact: true }).selectOption("roller");
  await cashier.getByRole("button", { name: "Confirm insert", exact: true }).click();
  await expect(stage(page).locator('[data-pane-motion="fixed"]')).toHaveCount(2);
  await props(page).getByLabel("Outer frame glass", { exact: true }).selectOption("Reflective Clear 6 mm");
  await control(page, "Save item").click();
  await expect.poll(async () => (await stored(page, title))?.items[1]?.referenceGlass).toBe("Reflective Clear 6 mm");
  await page.reload();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  expect((await stored(page, title))?.items[0]?.scene).toMatchObject({ axis: "vertical", ratio: 1800 / 2700, first: { axis: "horizontal", ratio: 400 / 2500 }, second: { ratio: 400 / 2500 } });
});

test.describe("tutorial reproduction at phone width", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a side window keeps its 1 by 2 reference and exact line offer after reload", async ({ page }) => {
    test.setTimeout(100_000);
    const title = "Tutorial side window rebuild";
    await startProject(page, title);
    await custom(page, 600, 1800, 3, "Wood", "fab-t25-wood");
    await divide(page, "horizontal", 1000);
    await panel(page, "A");
    const editor = await insert(page, "YC 38 awning grid", /^Use reference geometry: YC 38 awning grid,/);
    await expect(editor.getByLabel("Reference rows", { exact: true })).toHaveValue("2");
    await editor.getByLabel("Reference columns", { exact: true }).selectOption("2");
    await expect(editor.locator('[data-reference-sash-grid="2x2"]')).toHaveCount(1);
    await editor.getByLabel("Reference columns", { exact: true }).selectOption("1");
    await editor.getByRole("button", { name: "Confirm insert", exact: true }).tap();
    await expect(stage(page).locator('[data-reference-sash-grid="1x2"]')).toHaveCount(1);
    await control(page, "Save item").tap();
    await setOfferedTotal(page, "W-01", "25000");
    await sections(page).getByRole("button", { name: "Quotation", exact: true }).click();
    await expect(page.locator(".biz-letter-grand dd")).toHaveText("₱25,000.00");
    await expect(control(page, "Print / Save as PDF")).toBeDisabled();
    await page.reload();
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect.poll(async () => (await stored(page, title))?.items[0]).toMatchObject({ quantity: 3, offeredTotal: 2_500_000 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});

test("the desktop tutorial's 647 mm column and 1227 mm division stay independent", async ({ page }) => {
  test.setTimeout(100_000);
  const title = "Older tutorial mixed frame rebuild";
  await startProject(page, title);
  await custom(page, 2320, 2150, 1, "Black", "fab-t45-black");
  await divide(page, "vertical", 1673, true);
  await panel(page, "A");
  await divide(page, "horizontal", 923, true);
  await panel(page, "A");
  const awning = await insert(page, "YC 38 awning grid", /^Use reference geometry: YC 38 awning grid,/);
  await awning.getByRole("button", { name: "Confirm insert", exact: true }).click();
  await panel(page, "C");
  const door = await insert(page, "900 sliding glass door 3 tracks 2 panels", /^Use reference geometry: 900 Series sliding glass door, 3 tracks · 2 panels$/);
  await door.getByRole("button", { name: "Confirm insert", exact: true }).click();
  await expect(stage(page).locator('[data-sliding-tracks="3"]')).toHaveCount(1);
  await control(page, "Save item").click();
  await expect.poll(async () => (await stored(page, title))?.items[0]?.scene).toMatchObject({
    axis: "vertical", ratio: 647 / 2320, first: { axis: "horizontal", ratio: 1227 / 2150 }, second: { series: "900", options: { tracks: 3 } },
  });
  await sections(page).getByRole("button", { name: "Cutting Plans", exact: true }).click();
  await control(page, "Generate cutting plan").click();
  await expect(control(page, "Print aluminum plan")).toBeDisabled();
  await expect.poll(async () => (await stored(page, title))?.plan?.bars.length).toBe(0);
});

test("French grid editing, Copy Last and quotation layouts use the saved design", async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto("/");
  await props(page).getByRole("button", { name: "Configure French grid", exact: true }).click();
  const grid = page.getByRole("dialog", { name: "Configure French grid", exact: true });
  await expect(grid.getByText("9 lights and 4 grid bars per panel")).toBeVisible();
  await grid.getByLabel("Rows per panel").fill("2");
  await expect(grid.getByText("6 lights and 3 grid bars per panel")).toBeVisible();
  await grid.getByRole("button", { name: "Apply French grid", exact: true }).click();
  await expect(stage(page).locator('[data-french-grid="3x2"]')).toHaveCount(2);
  await control(page, "Save item").click();
  await sections(page).getByRole("button", { name: "Items", exact: true }).click();
  await control(page, "Copy last item").click();
  await expect(props(page).getByText(/W-05/)).toBeVisible();
  await field(page, "Width", 860);
  await control(page, "Save item").click();
  await sections(page).getByRole("button", { name: "Quotation", exact: true }).click();
  const quote = page.getByRole("article", { name: "Customer quotation" });
  await expect(quote.getByRole("img", { name: "W-01 elevation" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Show elevation drawings", exact: true }).uncheck();
  await expect(quote.getByRole("img")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Show elevation drawings", exact: true }).check();
  await expect(quote.getByRole("img", { name: "W-05 elevation" })).toBeVisible();
});

test("tutorial projects show the exact manual quotation totals with fabrication holds", async ({ page }) => {
  await page.goto("/");
  const projects = page.getByRole("navigation", { name: "Workspace", exact: true }).getByRole("button", { name: "Projects", exact: true });
  await projects.click();
  await control(page, "Add tutorial references").click();
  for (const [project, total] of [["storefront", "₱70,000.00"], ["mixed frame", "₱53,217.10"]]) {
    await page.getByRole("row").filter({ hasText: `Tutorial reference · ${project}` }).getByRole("button", { name: "Open", exact: true }).click();
    await sections(page).getByRole("button", { name: "Quotation", exact: true }).click();
    await expect(page.locator(".biz-letter-grand dd")).toHaveText(total);
    await expect(control(page, "Print / Save as PDF")).toBeDisabled();
    await projects.click();
  }
});
