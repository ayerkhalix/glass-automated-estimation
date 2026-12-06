import { expect, test, type Page } from "@playwright/test";
import { demoFabricationMaterials } from "../../src/domain/catalog";
import { estimate } from "../../src/domain/engine";
import { money, type Workspace } from "../../src/domain/model";
import { createDemo } from "../../src/domain/seed";

const workspaceKey = "manalo-glass.workspace.v1";
const stage = (page: Page) => page.getByRole("region", { name: "Elevation workspace" });
const inspector = (page: Page) => page.getByRole("complementary", { name: "Designer properties" });
const takeoff = (page: Page) => page.locator("summary").filter({ hasText: "Live takeoff" });
const cuts = (page: Page) => page.getByRole("table", { name: "Fabricator cut list" });

test("798 panel arrangement, hardware, French grid and wood finish change the drawing and priced takeoff", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const properties = inspector(page);
  const drawing = stage(page).locator("svg[aria-label^='Editable elevation']");
  await properties.locator("summary").getByText("Tracks and arrangement", { exact: true }).click();
  await expect(properties.getByRole("combobox", { name: "Tracks", exact: true }).locator("option")).toHaveText(["2 tracks"]);
  await properties.getByRole("combobox", { name: "Panel arrangement", exact: true }).selectOption("left-fixed");
  await expect(drawing.locator("[data-pane-motion='fixed']")).toHaveCount(1);
  await expect(drawing.locator("[data-pane-motion='left']")).toHaveCount(1);
  await expect(drawing.locator("[data-sliding-tracks='2']")).toHaveCount(1);
  await properties.getByRole("combobox", { name: "Finish", exact: true }).selectOption("Wood");
  await expect(drawing.locator("[data-frame-finish='Wood']")).toHaveCount(1);
  await properties.getByRole("combobox", { name: "French grid", exact: true }).selectOption("2");
  await expect(drawing.locator("[data-french-grid='2']")).toHaveCount(2);

  await properties.locator("summary").getByText("Hardware", { exact: true }).click();
  await properties.getByRole("combobox", { name: "Lock", exact: true }).selectOption("fab-lock-sliding");
  await properties.getByRole("combobox", { name: "Roller", exact: true }).selectOption("fab-roller-sealed");
  await takeoff(page).click();
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-RL-SEA" }).getByRole("cell").last()).toHaveText("2");
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-SL-KEY" }).getByRole("cell").last()).toHaveText("1");
  await expect(cuts(page).getByRole("row").filter({ hasText: "798-FX-WO" })).toHaveCount(2);
  const decorative = cuts(page).getByRole("row").filter({ hasText: "798-DEBA-WO" });
  await expect(decorative).toHaveCount(4);
  await expect(decorative.locator("td:last-child")).toHaveText(["2", "2", "2", "2"]);

  await expect.poll(async () => page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined;
    return state?.projects[0]?.items[0]?.scene;
  }, workspaceKey)).toMatchObject({ decorative: 2, options: { arrangement: "left-fixed", roller: "fab-roller-sealed", lock: "fab-lock-sliding" } });
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).workspace as Workspace, workspaceKey);
  const project = saved.projects[0];
  const result = estimate(project, project.items, saved.settings.cutting);
  expect(result.problems).toEqual([]);
  await expect(takeoff(page).getByText(money(result.byItem[project.items[0].id]), { exact: true })).toBeVisible();
  await page.reload();
  await expect(stage(page).locator("[data-pane-motion='fixed']")).toHaveCount(1);
  await expect(stage(page).locator("[data-frame-finish='Wood']")).toHaveCount(1);
});

test("unsupported saved tubular awning stays explicitly unpriced", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Projects", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Fabrication Validation" }).getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("complementary", { name: "Designer items" }).getByRole("button", { name: /W-02/ }).click();
  await expect(inspector(page).getByText(/need a fabrication rule/i)).toBeVisible();
  await expect(inspector(page).getByRole("combobox", { name: "Panel type", exact: true }).locator("option:checked")).toContainText("unavailable");
  await takeoff(page).click();
  await expect(page.getByText("Takeoff unavailable", { exact: true })).toBeVisible();
  await expect(page.getByText(/Tubular · Awning has no fabrication rule/i).first()).toBeVisible();
  await expect(cuts(page)).not.toBeVisible();
});

test("a legacy project can add priced profiles, calculate miter cuts and carry angles into its cutting plan", async ({ page }) => {
  const legacy = createDemo();
  const additions = new Set(demoFabricationMaterials.map((material) => material.id));
  legacy.materials = legacy.materials.filter((material) => !additions.has(material.id));
  legacy.projects[0].materials = legacy.projects[0].materials.filter((material) => !additions.has(material.id));
  legacy.projects[0].materials[0].price += 1300;
  await page.addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ revision: 1, workspace: data }));
  }, { key: workspaceKey, data: legacy });
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  const properties = inspector(page);
  await page.getByRole("complementary", { name: "Designer items" }).getByRole("button", { name: /W-03/ }).click();
  await properties.getByRole("button", { name: "Add demo profiles and hardware" }).click();
  await expect(properties.getByRole("button", { name: "Add demo profiles and hardware" })).not.toBeVisible();
  await properties.locator("summary").getByText("Frame connection", { exact: true }).click();
  await properties.getByRole("combobox", { name: "Frame profile", exact: true }).selectOption({ label: "Tubular 45 mm" });
  const corner = properties.getByRole("combobox", { name: "Corner connection", exact: true });
  await takeoff(page).click();
  const frame = cuts(page).getByRole("row").filter({ hasText: "T45-WH" });
  await expect(frame.filter({ hasText: "960" })).toHaveCount(1);
  await corner.selectOption("head-sill-overlap");
  await expect(frame.filter({ hasText: "560" })).toHaveCount(1);
  await corner.selectOption("miter");
  await expect(stage(page).locator("[data-corner-connection='miter']")).toHaveCount(1);
  await expect(frame.filter({ hasText: /45° × 2 \(long points\)/ })).toHaveCount(2);
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Cutting Plans", exact: true }).click();
  await page.getByRole("combobox", { name: "Scope", exact: true }).selectOption("selected");
  await page.getByRole("button", { name: "Generate cutting plan" }).click();
  await expect(page.getByText("T45-WH · Tubular 45 mm · miter", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Cut sequence" }).getByText(/45° × 2 \(long points\)/).first()).toBeVisible();
  await expect.poll(async () => page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined;
    return state?.projects[0]?.plan?.bars.flatMap((bar) => bar.pieces).some((piece) => piece.angle?.includes("long points"));
  }, workspaceKey)).toBe(true);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).workspace as Workspace, workspaceKey);
  expect(saved.projects[0].materials[0].price).toBe(legacy.projects[0].materials[0].price);
});

test("YC 38, YC 50 and standalone screen options generate the configured hardware and mesh cuts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
  await page.getByRole("complementary", { name: "Designer items" }).getByRole("button", { name: /W-03/ }).click();
  const properties = inspector(page);
  const series = properties.getByRole("combobox", { name: "Series", exact: true });
  const type = properties.getByRole("combobox", { name: "Panel type", exact: true });
  const hardware = properties.locator("summary").getByText("Hardware", { exact: true });
  const hinge = properties.getByRole("combobox", { name: "Hinge", exact: true });
  const bracket = properties.getByRole("combobox", { name: "Bracket", exact: true });
  await series.selectOption("YC 38");
  await type.selectOption("Awning");
  await hardware.click();
  await hinge.selectOption("fab-stay-adjust");
  await bracket.selectOption("fab-bracket-angle");
  await expect(stage(page).locator("[data-assembly-series='YC 38'][data-assembly-type='Awning']")).toBeVisible();
  await takeoff(page).click();
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-ST-ADJ" }).getByRole("cell").last()).toHaveText("2");
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-BR-90" }).getByRole("cell").last()).toHaveText("2");

  await series.selectOption("YC 50");
  await type.selectOption("Casement");
  if (!await hinge.isVisible()) await hardware.click();
  await hinge.selectOption("fab-casement-hinge");
  await expect(stage(page).locator("[data-assembly-series='YC 50'][data-assembly-type='Casement']")).toBeVisible();
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-CS-SS" }).getByRole("cell").last()).toHaveText("2");
  await expect(cuts(page).getByRole("row").filter({ hasText: "HW-ST-ADJ" })).toHaveCount(0);
  await series.selectOption("Screen");
  await expect(type).toHaveValue("Screen");
  await properties.getByRole("combobox", { name: "Mesh", exact: true }).selectOption("mesh-hard");
  await expect(stage(page).locator("[data-assembly-series='Screen'][data-assembly-type='Screen']")).toBeVisible();
  await expect(cuts(page).getByRole("row").filter({ hasText: "ME-HARD" }).getByRole("cell").first()).toHaveText("1,045 × 645");
  await expect(cuts(page).getByRole("row").filter({ hasText: "GL-06-" })).toHaveCount(0);
});

test.describe("mobile canvas dimension entry", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("height entry previews, cancels, validates and persists from the canvas", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Advanced designer", exact: true }).click();
    const height = stage(page).getByRole("button", { name: "Edit opening height", exact: true });
    const input = stage(page).getByRole("textbox", { name: "Canvas height", exact: true });
    await height.tap();
    await expect(input).toBeFocused();
    await input.fill("1450");
    await expect(height).toContainText("1450");
    await input.press("Escape");
    await expect(input).not.toBeVisible();
    await expect(height).toContainText("1200");
    await height.tap();
    await input.fill("80");
    await input.press("Enter");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(stage(page).getByRole("alert")).toContainText("Opening width and height");
    await input.fill("1260");
    await input.press("Enter");
    await expect(input).not.toBeVisible();
    await expect.poll(async () => page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}").workspace as Workspace | undefined;
      return state?.projects[0]?.items[0]?.height;
    }, workspaceKey)).toBe(1260);
    await page.reload();
    await expect(height).toContainText("1260");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
