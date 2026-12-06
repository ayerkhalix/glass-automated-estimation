import assert from "node:assert/strict";
import test from "node:test";
import { defaultCutting } from "../src/domain/catalog";
import { designTemplates, instantiateTemplate, templateProblem } from "../src/domain/design-templates";
import { estimate, generatePlan, quoteTotals } from "../src/domain/engine";
import { layout } from "../src/domain/geometry";
import { createDemo } from "../src/domain/seed";
import { createTutorialProjects } from "../src/domain/tutorial-references";

test("both recorded quotation totals reconcile without pricing reference-only geometry", () => {
  const [mobile, desktop] = createTutorialProjects();
  const first = quoteTotals(mobile, defaultCutting);
  assert.deepEqual(first.lines.map(({ total }) => total), [3_000_000, 1_500_000, 2_500_000]);
  assert.equal(first.total, 7_000_000);
  assert.equal(first.lines[2].item.quantity, 3);
  assert.equal(first.lines[2].unit, 833_333);
  const second = quoteTotals(desktop, defaultCutting);
  assert.equal(second.subtotal, 4_751_527);
  assert.equal(second.tax, 570_183);
  assert.equal(second.total, 5_321_710);
  assert.ok(first.problems.length > 0 && second.problems.length > 0);
  const plan = generatePlan(desktop, defaultCutting);
  assert.ok(plan.problems.some(({ tag }) => tag === "W-03"));
  assert.ok(plan.sheets.flatMap(({ placements }) => placements).every(({ tag }) => tag !== "W-03"));
});

test("tutorial fixtures preserve the stated outer dimensions and section-specific centerlines", () => {
  const [mobile, desktop] = createTutorialProjects();
  const [entrance, cashier, side] = mobile.items;
  assert.equal(layout(entrance, mobile.materials).cells.length, 5);
  assert.deepEqual(layout(entrance, mobile.materials).dividers.map(({ position }) => position), [1800, 400, 900, 400]);
  assert.deepEqual(layout(cashier, mobile.materials).dividers.map(({ position }) => position), [900]);
  assert.deepEqual(layout(side, mobile.materials).dividers.map(({ position }) => position), [1000]);
  const older = layout(desktop.items[2], desktop.materials);
  assert.deepEqual(older.dividers.map(({ position }) => position), [647, 1227]);
  assert.equal(older.dividers[1].width, 647);
  assert.deepEqual(older.problems, []);
});

test("catalog templates with stock produce BOMs and pending templates remain geometry only", () => {
  const project = createDemo().projects[0];
  for (const template of designTemplates) {
    const item = instantiateTemplate(template, project);
    const own = { ...project, items: [item] };
    const result = estimate(own);
    if (template.pending) {
      assert.equal(result.lines.length, 0, template.id);
      assert.equal(result.problems[0].message, template.pending, template.id);
    } else {
      assert.equal(templateProblem(template, project, false), undefined, template.id);
      assert.ok(result.lines.length, template.id);
      assert.deepEqual(result.problems, [], template.id);
    }
  }
});

test("rectangular applied French grids count bars without introducing extra glass cuts", () => {
  const project = createDemo().projects[0];
  const item = project.items[0];
  assert.ok(item.scene.kind === "cell");
  const changed = { ...item, scene: { ...item.scene, frenchGrid: { columns: 4, rows: 2 } } };
  const lines = estimate({ ...project, items: [changed] }).lines;
  assert.equal(lines.find(({ id }) => id.endsWith(".deco-vertical"))?.quantity, 6);
  assert.equal(lines.find(({ id }) => id.endsWith(".deco-horizontal"))?.quantity, 2);
  assert.equal(lines.filter(({ category }) => category === "Glass").reduce((sum, line) => sum + line.quantity, 0), 2);
});
