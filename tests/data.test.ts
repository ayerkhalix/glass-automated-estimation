import { strict as assert } from "node:assert";
import { test } from "node:test";
import { utils, write } from "xlsx";
import { defaultMapping, encodeMaterials, previewMaterialImport, readCsv } from "../src/domain/material-csv";
import { readMaterialsWorkbook, writeMaterialsWorkbook } from "../src/domain/material-xlsx";
import { generatePlan, quoteTotals } from "../src/domain/engine";
import { localRepository, saveLocal } from "../src/domain/repository";
import { decodeWorkspace } from "../src/domain/schema";
import { createDemo } from "../src/domain/seed";
import { makeQuote } from "../src/domain/transactions";

test("CSV mapping preserves prices in cents and rejects invalid values before create or update", () => {
  const data = readCsv('Item code,Description,Category,Selling unit,Retail\r\nHW-X,"Hinge, 4-inch",Hardware,pcs,125.50');
  const mapping = { code: "Item code", name: "Description", category: "Category", unit: "Selling unit", price: "Retail" } as const;
  const created = previewMaterialImport(data, mapping, [], "create")[0];
  assert.equal(created.material?.price, 12550);
  assert.equal(created.material?.name, "Hinge, 4-inch");
  assert.ok(created.material);
  const row = created.material;
  const existing = previewMaterialImport(data, mapping, [row], "create")[0];
  assert.match(existing.error ?? "", /already exists/);
  const update = readCsv("Code,Peso\nHW-X,143.99");
  const changed = previewMaterialImport(update, { code: "Code", price: "Peso" }, [row], "update")[0];
  assert.equal(changed.material?.id, row.id);
  assert.equal(changed.material?.price, 14399);
  const formula = readCsv("Code,Peso\nHW-X,=2+3");
  assert.match(previewMaterialImport(formula, { code: "Code", price: "Peso" }, [row], "update")[0].error ?? "", /nonnegative peso/);
  const roundtrip = readCsv(encodeMaterials([row]));
  assert.equal(previewMaterialImport(roundtrip, defaultMapping(roundtrip.headers), [], "create")[0].material?.price, row.price);
});

test("XLSX reads actual cell values, preserves stock specifications, and rejects cached formulas", () => {
  const catalog = createDemo().materials.slice(0, 3);
  const data = readMaterialsWorkbook(writeMaterialsWorkbook(catalog));
  const rows = previewMaterialImport(data, defaultMapping(data.headers), [], "create");
  assert.deepEqual(rows.map((row) => row.material?.stockLength), catalog.map((entry) => entry.stockLength));
  assert.deepEqual(rows.map((row) => row.material?.price), catalog.map((entry) => entry.price));

  const file = utils.book_new();
  const worksheet = utils.aoa_to_sheet([["Code", "Price"], ["HW-X", 2]]);
  worksheet.B2.f = "1+1";
  utils.book_append_sheet(file, worksheet);
  const bytes = write(file, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  assert.throws(() => readMaterialsWorkbook(bytes), /formula or error in cell B2/);
});

test("JSON round-trips a cut and issued quote, and local compare-and-save preserves the newer record", async () => {
  const work = createDemo();
  const project = work.projects[0];
  project.plan = generatePlan(project, work.settings.cutting);
  const totals = quoteTotals(project, work.settings.cutting);
  project.quotes = [makeQuote(project, work.settings, work.customers[0], totals)];
  assert.deepEqual(decodeWorkspace(JSON.parse(JSON.stringify(work))), JSON.parse(JSON.stringify(work)));
  const memory = new Map<string, string>();
  const storage: Storage = {
    get length() { return memory.size; },
    clear: () => memory.clear(),
    getItem: (key) => memory.get(key) ?? null,
    key: (index) => Array.from(memory.keys())[index] ?? null,
    removeItem: (key) => { memory.delete(key); },
    setItem: (key, value) => { memory.set(key, value); },
  };
  assert.deepEqual(await localRepository.load(storage), { workspace: null, revision: 0 });
  const first = saveLocal(work, 0, storage);
  const current = { ...work, activeProject: work.projects[1].id };
  const second = saveLocal(current, first, storage);
  assert.throws(() => saveLocal(work, first, storage), /newer workspace/i);
  assert.equal((await localRepository.load(storage)).workspace?.activeProject, current.activeProject);
  assert.equal((await localRepository.load(storage)).revision, second);
  const currentKey = "manalo-glass.workspace.v1";
  storage.setItem(currentKey, "{");
  await assert.rejects(() => localRepository.load(storage), /unreadable/i);
  assert.equal(localRepository.recover(storage).workspace?.activeProject, work.activeProject);
  assert.equal(storage.getItem(`${currentKey}.recovery`), "{");
});
