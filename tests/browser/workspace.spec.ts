import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { readMaterialsWorkbook } from "../../src/domain/material-xlsx";
import type { Workspace } from "../../src/domain/model";

test("New Project supports an existing customer or an estimate that gets a customer later", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const start = page.getByRole("button", { name: "New Project", exact: true });
  const dialog = page.getByRole("dialog", { name: "New project", exact: true });
  const chooser = page.getByRole("combobox", { name: "Customer (optional)", exact: true });
  await start.click();
  await expect(dialog).toBeVisible();
  await expect(chooser).toHaveValue("");
  await dialog.getByRole("textbox", { name: "Project name", exact: true }).fill("Window replacement");
  await chooser.selectOption({ label: "Sample Retail Client" });
  await dialog.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Window replacement", exact: true })).toBeVisible();
  await expect(page.locator(".project-heading").getByText("Sample Retail Client", { exact: true })).toBeVisible();

  await start.click();
  await dialog.getByRole("textbox", { name: "Project name", exact: true }).fill("Porch openings");
  await dialog.getByRole("button", { name: "Add new customer", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Customer name", exact: true }).fill("Discarded customer");
  await dialog.getByRole("button", { name: "Back to customer selection", exact: true }).click();
  await expect(chooser).toHaveValue("");
  await dialog.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Porch openings", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: "Tubular Frames", exact: true }).click();
  await page.getByRole("button", { name: "Tubular fixed frame, 1 fixed pane", exact: true }).click();
  await page.getByRole("button", { name: "Save item", exact: true }).click();
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.getByRole("region", { name: "Bill of materials" })).toBeVisible();
  await page.getByRole("button", { name: "Add customer", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit project details" });
  await edit.getByRole("button", { name: "Add new customer", exact: true }).click();
  await edit.getByRole("textbox", { name: "Customer name", exact: true }).fill("Porch Client");
  await edit.getByRole("button", { name: "Save project details", exact: true }).click();
  await expect(page.locator(".project-heading").getByText("Porch Client", { exact: true })).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("manalo-glass.workspace.v1") ?? "{}").workspace as Workspace | undefined;
    return {
      customers: saved?.customers.length,
      existing: saved?.projects.find((project) => project.name === "Window replacement")?.customerId,
      porchCustomer: saved?.customers.find((customer) => customer.id === saved.projects.find((project) => project.name === "Porch openings")?.customerId)?.name,
    };
  })).toEqual({ customers: 3, existing: "sample-retail", porchCustomer: "Porch Client" });
  await page.reload();
  await expect(page.locator(".project-heading").getByText("Porch Client", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("project can be renamed, duplicated, archived, and restored from a JSON backup", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Workspace", exact: true });
  await nav.getByRole("button", { name: "Projects", exact: true }).click();
  const project = "Puerto Princesa Residence";
  await page.getByRole("button", { name: `Edit ${project}`, exact: true }).click();
  await page.getByLabel("Project name", { exact: true }).fill("Residence demonstration");
  await page.getByRole("button", { name: "Save project details", exact: true }).click();
  await page.getByRole("button", { name: "Duplicate Residence demonstration", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Residence demonstration (copy)", exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "Archive Residence demonstration (copy)", exact: true }).click();
  await page.getByRole("combobox", { name: "Filter projects", exact: true }).selectOption("Archived");
  const archived = page.getByRole("row").filter({ hasText: "Residence demonstration (copy)" });
  await expect(archived).toBeVisible();
  await page.getByRole("button", { name: "Restore Residence demonstration (copy)", exact: true }).click();
  await expect(archived).not.toBeVisible();
  await page.getByRole("combobox", { name: "Filter projects", exact: true }).selectOption("Active");
  await page.getByRole("textbox", { name: "Search projects", exact: true }).fill("(copy)");
  await expect(page.getByRole("row").filter({ hasText: "Residence demonstration (copy)" })).toHaveCount(1);
  await page.getByRole("row").filter({ hasText: "Residence demonstration (copy)" }).getByRole("button", { name: "Open", exact: true }).click();

  await nav.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Use dark theme", exact: true }).click();
  await expect(page.locator(".app-shell")).toHaveAttribute("data-theme", "dark");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export workspace JSON", exact: true }).click();
  const backup = await download;
  const backupPath = await backup.path();
  expect(backupPath).toBeTruthy();
  const payload = JSON.parse(await readFile(backupPath, "utf8"));
  expect(payload.projects.some((entry: { name: string; items: unknown[] }) => entry.name === "Residence demonstration (copy)" && entry.items.length === 5)).toBe(true);
  await page.getByRole("button", { name: "Use light theme", exact: true }).click();
  await page.getByLabel("Import workspace JSON", { exact: true }).setInputFiles({ name: "workspace.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)) });
  await page.getByRole("button", { name: "Restore workspace", exact: true }).click();
  await expect(page.locator(".app-shell")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Residence demonstration (copy)", exact: true })).toBeVisible();
  await expect(page.locator(".app-shell")).toHaveAttribute("data-theme", "dark");
});

test("materials CSV import maps columns and XLSX downloads from the real catalog", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Workspace", exact: true }).getByRole("button", { name: "Materials", exact: true }).click();
  await page.getByRole("button", { name: "Import materials", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Import materials" });
  const upload = dialog.getByLabel("CSV or XLSX file", { exact: true });
  await upload.setInputFiles({
    name: "catalog.csv", mimeType: "text/csv",
    buffer: Buffer.from("SKU,name,category,unit,price\nHW-DEMO-CLIP,Sample retaining clip,Hardware,pcs,24.75"),
  });
  await dialog.getByRole("combobox", { name: "Code", exact: true }).selectOption("SKU");
  await dialog.getByRole("button", { name: "Import 1 material", exact: true }).click();
  await page.getByRole("textbox", { name: "Search materials" }).fill("HW-DEMO-CLIP");
  await expect(page.getByRole("cell", { name: "₱24.75 / pcs", exact: true })).toBeVisible();

  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export XLSX", exact: true }).click();
  const workbook = await wait;
  expect(workbook.suggestedFilename()).toBe("manalo-glass-materials.xlsx");
  const bytes = await readFile(await workbook.path());
  const xlsx = readMaterialsWorkbook(new Uint8Array(bytes).buffer);
  expect(xlsx.rows).toHaveLength(1);
  expect(xlsx.rows[0][0]).toBe("HW-DEMO-CLIP");
  expect(xlsx.rows[0][9]).toBe("24.75");
  await page.getByRole("button", { name: "Import materials", exact: true }).click();
  await upload.setInputFiles({ name: "roundtrip.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: bytes });
  await expect(dialog.getByText("This code already exists. Use Update mode.")).toBeVisible();
  await dialog.getByRole("combobox", { name: "Import behavior", exact: true }).selectOption("update");
  await dialog.getByRole("button", { name: "Import 1 material", exact: true }).click();
  await expect(page.getByRole("cell", { name: "₱24.75 / pcs", exact: true })).toBeVisible();
});
