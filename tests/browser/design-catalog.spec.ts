import { expect, test, type Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/model";

const slidingWindow = "798 Series sliding window, 2 tracks · 2 panels";
const projectName = "Catalog workflow project";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const catalog = (page: Page, name = "Choose a design") => page.getByRole("dialog", { name, exact: true });

async function createProject(page: Page) {
  await button(page, "New Project").click();
  await page.getByLabel("Project name", { exact: true }).fill(projectName);
  await button(page, "Create project").click();
}

async function savedProject(page: Page) {
  return page.evaluate((name) => {
    const workspace = JSON.parse(localStorage.getItem("manalo-glass.workspace.v1") ?? "{}").workspace as Workspace | undefined;
    return workspace?.projects.find((project) => project.name === name);
  }, projectName);
}

test("a sliding template saves from Standard design and a tubular insert carries through outputs", async ({ page }) => {
  await page.goto("/");
  await createProject(page);
  await button(page, "Add item").click();
  const promoted = catalog(page).getByRole("button", { name: slidingWindow, exact: true });
  await expect(promoted).toBeInViewport();
  await promoted.click();
  await expect(button(page, "Standard design")).toHaveAttribute("aria-pressed", "true");
  const properties = page.getByRole("complementary", { name: "Designer properties" });
  const stage = page.getByRole("region", { name: "Elevation workspace" });
  const elevation = stage.locator("svg[aria-label^='Editable elevation']");
  const material = properties.getByText("Item material estimate", { exact: true }).locator("..").locator("strong");
  const starting = await material.innerText();
  await properties.getByLabel("Width", { exact: true }).fill("1560");
  await expect(stage.getByRole("button", { name: "Edit opening width" })).toContainText("1560");
  await properties.getByLabel("Width", { exact: true }).press("Enter");
  await properties.getByLabel("Height", { exact: true }).fill("1050");
  await properties.getByLabel("Height", { exact: true }).press("Enter");
  await properties.getByLabel("Finish", { exact: true }).selectOption("Wood");
  await properties.getByLabel("Glass", { exact: true }).selectOption("Tinted 6 mm");
  await properties.getByLabel("Lock", { exact: true }).selectOption("fab-lock-sliding");
  await properties.getByLabel("Roller", { exact: true }).selectOption("fab-roller-sealed");
  await properties.getByLabel("Location", { exact: true }).fill("Front room");
  await properties.getByLabel("Location", { exact: true }).press("Enter");
  await expect(elevation.locator('[data-frame-finish="Wood"]')).not.toHaveCount(0);
  await expect(material).not.toHaveText(starting);
  await button(page, "View live takeoff").click();
  await expect(page.getByRole("row", { name: /Keyed sliding lock/ })).toBeVisible();
  await button(page, "Materials and pricing").click();
  await expect(page.getByText("Fabrication · 30%", { exact: true })).toBeVisible();
  await expect.poll(async () => (await savedProject(page))?.items.length).toBe(0);
  await button(page, "Save item").click();
  await expect.poll(async () => (await savedProject(page))?.items[0]).toMatchObject({
    width: 1560, height: 1050, location: "Front room", finish: "Wood", glass: "Tinted 6 mm", series: "798",
    scene: { options: { lock: "fab-lock-sliding", roller: "fab-roller-sealed" } },
  });
  await button(page, "Duplicate item").click();
  await properties.getByLabel("Width", { exact: true }).fill("1440");
  await properties.getByLabel("Width", { exact: true }).press("Enter");
  await button(page, "Save item").click();
  await expect.poll(async () => (await savedProject(page))?.items[1]).toMatchObject({ width: 1440, finish: "Wood", scene: { options: { roller: "fab-roller-sealed" } } });

  await button(page, "Add item").click();
  await expect(catalog(page).getByRole("button", { name: `Recent ${slidingWindow}`, exact: true })).toBeVisible();
  await catalog(page).getByLabel("Search designs").fill("divided tubular");
  await button(page, "Divided tubular frame, Vertical divider · 2 fixed panes").click();
  await button(page, "Advanced designer").click();
  await elevation.getByRole("button", { name: "Panel B, Fixed", exact: true }).click();
  await button(page, "Choose panel insert").click();
  const insert = catalog(page, "Choose a panel insert");
  await insert.getByLabel("Search designs").fill("YC 38 awning");
  await insert.getByRole("button", { name: "YC 38 awning window, 1 opening sash", exact: true }).click();
  const configuration = catalog(page, "Configure YC 38 insert");
  await expect(configuration.getByRole("img", { name: "Insert elevation" })).toBeVisible();
  await configuration.getByLabel("Hinge", { exact: true }).selectOption("stay");
  await configuration.getByRole("button", { name: "Confirm insert", exact: true }).click();
  await expect(elevation.locator('[data-assembly-series="YC 38"][data-insert-frame="true"]')).toHaveCount(1);
  await button(page, "Change design").click();
  await catalog(page, "Change design").getByRole("button", { name: slidingWindow, exact: true }).click();
  await expect(button(page, "Replace design")).toBeVisible();
  await button(page, "Keep current design").click();
  await button(page, "Close dialog").click();
  await expect(elevation.locator('[data-assembly-series="YC 38"][data-insert-frame="true"]')).toHaveCount(1);
  await button(page, "Save item").click();
  await expect.poll(async () => (await savedProject(page))?.items[2]?.scene).toMatchObject({ kind: "split", second: { series: "YC 38", type: "Awning", options: { hinge: "stay" } } });
  const sections = page.getByRole("navigation", { name: "Project sections" });
  await sections.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.getByRole("region", { name: "Bill of materials" }).getByText("W-03").first()).toBeVisible();
  await sections.getByRole("button", { name: "Cutting Plans", exact: true }).click();
  await button(page, "Generate cutting plan").click();
  await expect(page.getByRole("img", { name: /Stock bar/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Glass\s+\d+$/ }).click();
  await expect(page.getByRole("img", { name: /Tinted 6 mm layout/ }).first()).toBeVisible();
  await sections.getByRole("button", { name: "Quotation", exact: true }).click();
  await expect(page.getByRole("article", { name: "Customer quotation" }).getByRole("img", { name: /W-0[1-3] elevation/ })).toHaveCount(3);
  await expect.poll(async () => (await savedProject(page))?.plan?.scope.length).toBe(3);
  await page.reload();
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  expect((await savedProject(page))?.items.map((item) => item.width)).toEqual([1560, 1440, 1600]);
  await stage.getByRole("button", { name: "Edit opening width" }).waitFor();
});

test.describe("mobile design catalog", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a new sliding opening is visible above the fold and unavailable rules stay explicit", async ({ page }) => {
    await page.goto("/");
    await createProject(page);
    await button(page, "Add item").tap();
    const dialog = catalog(page);
    await expect(dialog.getByRole("button", { name: slidingWindow, exact: true })).toBeInViewport();
    await dialog.getByRole("button", { name: "Sliding Doors", exact: true }).tap();
    await expect(dialog.getByText(/Needs a sliding-door-specific supplier rule/).first()).toBeVisible();
    await expect(dialog.getByRole("button", { name: "900 Series sliding glass door, 2 tracks · 2 panels", exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Use reference geometry: 900 Series sliding glass door, 2 tracks · 2 panels", exact: true })).toBeVisible();
    await dialog.getByLabel("Search designs").fill("798 3 tracks");
    await expect(dialog.getByText(/Needs the 798 three-track/).first()).toBeVisible();
    await button(page, "All designs").tap();
    await dialog.getByRole("button", { name: slidingWindow, exact: true }).tap();
    await page.locator('[data-standard="true"]').getByRole("button", { name: "Settings", exact: true }).tap();
    const width = page.getByRole("complementary", { name: "Designer properties" }).getByLabel("Width", { exact: true });
    await width.fill("1470");
    await width.press("Enter");
    await button(page, "View live takeoff").tap();
    await expect(page.getByRole("table", { name: "Fabricator cut list" })).toBeVisible();
    await button(page, "Save item").tap();
    await expect.poll(async () => (await savedProject(page))?.items[0]?.width).toBe(1470);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
