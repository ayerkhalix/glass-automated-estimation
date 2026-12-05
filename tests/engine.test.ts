import assert from "node:assert/strict";
import test from "node:test";
import { defaultCutting, defaultPricing, demoMaterials } from "../src/domain/catalog";
import { pack } from "../src/domain/cutting";
import { estimate, fingerprint, generatePlan, priceBreakdown, quoteTotals } from "../src/domain/engine";
import { frameProfiles, hardwareOptions, meshOptions, miterAngleLabel, resolveSlidingArrangement, trackOptions } from "../src/domain/fabrication-options";
import { formatLength, layout, parseLength, roundMm } from "../src/domain/geometry";
import { makeCell, makeItem, type Material, type MaterialLine, type Sheet } from "../src/domain/model";
import { createDemo } from "../src/domain/seed";

test("millimeters, decimal inches and fractional inches use precise canonical dimensions", () => {
  assert.equal(parseLength("2,700", "mm"), 2700);
  assert.equal(parseLength("0.5", "in"), 12.7);
  assert.equal(parseLength("36 1/2", "fraction"), 927.1);
  assert.equal(parseLength("36-1/2", "fraction"), 927.1);
  assert.equal(parseLength("9/16", "fraction"), 14.288);
  assert.equal(formatLength(927.1, "fraction"), "36 1/2");
  assert.equal(parseLength(formatLength(1267.303, "in"), "in"), 1267.303);
  assert.equal(parseLength("1/0", "fraction"), null);
  assert.equal(parseLength("=1+2", "mm"), null);
});

test("nested opening geometry uses divider centerlines and validates actual clearance", () => {
  const item = makeItem("GA-1");
  item.scene = {
    id: "v", kind: "split", axis: "vertical", ratio: 0.5,
    first: makeCell(),
    second: { id: "h", kind: "split", axis: "horizontal", ratio: 0.5, first: makeCell(), second: makeCell() },
  };
  const result = layout(item);
  assert.deepEqual(result.problems, []);
  assert.equal(result.dividers[0].position, 600);
  assert.equal(result.dividers[1].position, 450);
  assert.equal(result.dividers[0].cutLength, 860);
  assert.equal(result.dividers[1].cutLength, 562);
  assert.equal(result.cells[0].clearWidth, 562);
  assert.equal(result.cells[2].clearX, 618);
  assert.match(layout({ ...item, width: 300 }).problems[0].message, /clear width/);
});

test("declared percentage charges reproduce the supplied monetary fixture", () => {
  assert.deepEqual(priceBreakdown(1444329, defaultPricing), {
    base: 1444329, contingency: 216649, fabrication: 433299, markup: 722165, subtotal: 2816442,
  });
  assert.equal(priceBreakdown(10000, { ...defaultPricing, contingency: 1.005 }).contingency, 101);
});

test("rule fixtures keep physical widths separate from billable whole feet", () => {
  const [project] = createDemo().projects;
  const frame = { ...makeItem("TEST-T"), width: 2700, height: 900 };
  const pane = { ...makeItem("TEST-G"), width: 630, height: 906 };
  const sliding = { ...makeItem("TEST-9"), series: "900" as const, width: 1800, height: 1200, scene: makeCell("Sliding") };
  const result = estimate(project, [frame, pane, sliding]);
  assert.deepEqual(result.problems, []);
  assert.equal(result.lines.find(line => line.itemId === frame.id && line.id.endsWith("horizontal"))?.length, 2610);
  assert.equal(result.lines.find(line => line.itemId === sliding.id && line.id.endsWith("head"))?.length, 1762);
  const glass = result.lines.find(line => line.itemId === pane.id && line.category === "Glass");
  assert.ok(glass);
  assert.equal(glass.width, 570);
  assert.equal(glass.length, 846);
  assert.equal(glass.billed, 6);
  assert.equal(glass.cost, 27600);
});

test("quantity propagates through BOM and quotation by a single multiplication", () => {
  const [project] = createDemo().projects;
  const single = { ...project, items: [project.items[0]] };
  const triple = { ...single, items: [{ ...single.items[0], quantity: 3 }] };
  const before = estimate(single);
  const after = estimate(triple);
  assert.equal(after.base, before.base * 3);
  assert.deepEqual(after.lines.map(line => line.quantity), before.lines.map(line => line.quantity * 3));
  const quote = quoteTotals(triple, defaultCutting);
  assert.equal(quote.lines[0].unit * 3, quote.lines[0].total);
  assert.equal(quote.total, quote.lines[0].total);
  triple.items[0].offered = 123400;
  assert.equal(quoteTotals(triple, defaultCutting).total, 370200);
});

test("unsupported configurations and missing compatible materials block project pricing", () => {
  const [project] = createDemo().projects;
  const unsupported = { ...makeItem("TEST"), scene: makeCell("Awning") };
  const mismatch = estimate({ ...project, items: [unsupported] });
  assert.equal(mismatch.lines.length, 0);
  assert.ok(mismatch.problems.some(problem => problem.message.includes("no fabrication rule")));
  const missingGlass = { ...project, materials: project.materials.filter(material => material.category !== "Glass") };
  assert.ok(quoteTotals(missingGlass, defaultCutting).problems.some(problem => problem.message.includes("compatible material")));
});

test("French grids count horizontal and vertical bars once for each glazed pane", () => {
  const [project] = createDemo().projects;
  const item = {
    ...makeItem("GRID"),
    width: 1800, height: 1200, quantity: 2, series: "798" as const,
    scene: { ...makeCell("Sliding"), panels: 3 as const, decorative: 2 },
  };
  const bill = estimate({ ...project, items: [item] });
  const glass = bill.lines.find(line => line.category === "Glass")!;
  const vertical = bill.lines.find(line => line.id.endsWith(".deco-vertical"));
  const horizontal = bill.lines.find(line => line.id.endsWith(".deco-horizontal"));
  assert.deepEqual(bill.problems, []);
  assert.deepEqual([vertical?.quantity, vertical?.length], [12, glass.length]);
  assert.deepEqual([horizontal?.quantity, horizontal?.length], [12, glass.width]);
});

test("a chosen tubular face changes clear geometry and the corner changes cuts and mitre stock", () => {
  const [project] = createDemo().projects;
  const item = makeItem("PROFILE");
  const profiles = frameProfiles(project.materials, "Tubular", item.finish);
  const wide = profiles.find(row => row.face === 45)!;
  const narrow = profiles.find(row => row.face === 25)!;
  item.frame = { profile: wide.id, corner: "side-overlap" };
  const draft = { ...project, items: [item] };
  const takeoff = () => estimate(draft);
  assert.equal(layout(item, project.materials).cells[0].clearWidth, 1110);
  assert.equal(layout({ ...item, frame: { profile: narrow.id } }, project.materials).cells[0].clearWidth, 1150);
  assert.deepEqual(takeoff().problems, []);
  assert.deepEqual(takeoff().lines.filter(line => line.materialId === wide.id).map(line => line.length), [1110, 900]);
  const previous = fingerprint(draft, defaultCutting);
  item.frame = { profile: wide.id, corner: "head-sill-overlap" };
  assert.deepEqual(takeoff().lines.filter(line => line.materialId === wide.id).map(line => line.length), [1200, 810]);
  assert.notEqual(fingerprint(draft, defaultCutting), previous);
  item.frame.corner = "miter";
  const planned = generatePlan(draft, defaultCutting);
  assert.deepEqual(planned.problems, []);
  assert.deepEqual(takeoff().lines.filter(line => line.materialId === wide.id).map(line => [line.length, line.angle]), [[1200, miterAngleLabel], [900, miterAngleLabel]]);
  const miter = planned.bars.find(bar => bar.materialId === wide.id)!;
  assert.equal(miter.pieces.length, 4);
  assert.ok(miter.pieces.every(piece => piece.angle === miterAngleLabel));
  assert.equal(miter.loss, 16.972);
  assert.equal(miter.stock, roundMm(miter.finished + miter.loss + miter.trims + miter.remainder));
  item.frame.profile = "not-in-snapshot";
  assert.match(takeoff().problems[0].message, /selected frame profile is unavailable/);
  assert.equal(takeoff().lines.length, 0);
});

test("a mixed 900 slider prices the three-track stock, supported fittings and screen", () => {
  const [project] = createDemo().projects;
  const item = { ...project.items[1], scene: makeCell("Sliding") };
  const mesh = meshOptions(project.materials).find(material => material.form === "sheet")!;
  const lock = hardwareOptions(project.materials, "lock", "900", "Sliding").find(material => material.id === "fab-lock-sliding")!;
  const roller = hardwareOptions(project.materials, "roller", "900", "Sliding").find(material => material.id === "fab-roller-900")!;
  item.scene.options = { tracks: 3, arrangement: "left-fixed", lock: lock.id, roller: roller.id, screen: mesh.id };
  const draft = { ...project, items: [item] };
  const priced = estimate(draft);
  const materialLines = priced.lines.filter(line => [lock.id, roller.id, mesh.id].includes(line.materialId));
  assert.deepEqual(priced.problems, []);
  assert.deepEqual(materialLines.map(line => [line.materialId, line.quantity]), [[roller.id, 4], [lock.id, 2], [mesh.id, 2]]);
  assert.ok(priced.lines.some(line => line.materialId.includes("900-h3") && line.length === 1394));
  assert.ok(priced.lines.some(line => line.id.endsWith(".fixed-pane") && line.quantity === 2));
  assert.ok(priced.lines.some(line => line.materialId.includes("900-fx") && line.quantity === 4));
  const plan = generatePlan(draft, defaultCutting);
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.sheets.flatMap(sheet => sheet.category === "Mesh" ? sheet.placements : []).length, 2);

  const legacyCatalog = { ...draft, materials: project.materials.filter(row => !row.id.startsWith("fab-")) };
  assert.deepEqual(trackOptions("900", legacyCatalog.materials, item.finish), [2]);
  assert.ok(estimate(legacyCatalog).problems.some(problem => problem.message.includes("3-track head, sill and jamb")));
  assert.deepEqual(estimate(legacyCatalog).lines, []);
  item.scene.panels = 3;
  item.scene.options.arrangement = "three-stack";
  assert.equal(resolveSlidingArrangement(item.series, 3, item.scene.options)?.screen, false);
  assert.ok(estimate(draft).problems.some(problem => problem.message.includes("no spare track")));
  item.scene.options.screen = undefined;
  assert.deepEqual(estimate(draft).problems, []);
});

test("hinges and brackets follow the configured sash type and item quantity", () => {
  const [project] = createDemo().projects;
  const item = { ...makeItem("HINGE"), series: "YC 38" as const, quantity: 3, scene: makeCell("Awning") };
  item.scene.options = { hinge: "fab-stay-adjust", bracket: "fab-bracket-steel" };
  const draft = { ...project, items: [item] };
  const priced = estimate(draft);
  assert.deepEqual(priced.problems, []);
  assert.equal(priced.lines.find(line => line.materialId === "fab-stay-adjust")?.quantity, 6);
  assert.equal(priced.lines.find(line => line.materialId === "fab-bracket-steel")?.quantity, 6);
  item.scene.options.hinge = "fab-door-hinge";
  assert.ok(estimate(draft).problems.some(problem => problem.message.includes("hinge is unavailable")));
  assert.deepEqual(estimate(draft).lines, []);
});

test("same-series and cross-series inserts have independent perimeters inside one shared opening", () => {
  const [project] = createDemo().projects;
  const first = { ...makeCell(), frame: {} };
  const second = { ...makeCell("Casement"), series: "YC 38" as const, frame: { profile: "fab-y3832-white", corner: "miter" as const } };
  const item = {
    ...makeItem("INSERT"), width: 1800, height: 1100,
    scene: { id: "meeting", kind: "split" as const, axis: "vertical" as const, ratio: 0.5, first, second },
  };
  const geometry = layout(item, project.materials);
  const priced = estimate({ ...project, items: [item] });
  assert.deepEqual(priced.problems, []);
  assert.deepEqual(geometry.cells.map(cell => [cell.clearWidth, cell.frameInset]), [[862, 20], [862, 32]]);
  assert.equal(priced.lines.filter(line => line.id.endsWith(":meeting")).length, 1);
  assert.equal(priced.lines.find(line => line.id.endsWith(`${first.id}.insert.horizontal`))?.length, 772);
  assert.equal(priced.lines.find(line => line.id.endsWith(`${second.id}.insert.horizontal`))?.length, 862);
  assert.equal(priced.lines.find(line => line.id.endsWith(`${second.id}.insert.horizontal`))?.angle, miterAngleLabel);
});

test("aluminum reconciles the supplied between-piece kerf example", () => {
  const material = demoMaterials.find(row => row.category === "Aluminum")!;
  const lines = [makeLine(material, "LONG", 1155, 4), makeLine(material, "SHORT", 535, 6)];
  const result = pack(lines, [material], { ...defaultCutting, kerfMode: "between" });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.bars.map(({ finished, loss, remainder }) => [finished, loss, remainder]), [
    [6225, 18, 157],
    [1605, 6, 4789],
  ]);
  const separated = pack([makeLine(material, "ONE", 6300, 1)], [material], {
    ...defaultCutting, kerfMode: "separate", startTrim: 20, endTrim: 10,
  });
  assert.equal(separated.bars[0].loss, 3);
  assert.equal(separated.bars[0].remainder, 67);
  assert.ok(separated.bars.every(bar => bar.stock === bar.finished + bar.loss + bar.trims + bar.remainder));
  const exact = pack([makeLine(material, "MATCH", 6400, 1)], [material], defaultCutting);
  assert.equal(exact.bars[0].loss, 0);
});

function makeLine(material: Material, key: string, length: number, quantity: number, width?: number): MaterialLine {
  return {
    id: key, itemId: key, tag: key, materialId: material.id, category: material.category, quantity,
    length, width, label: material.name, rule: "test-fixture", cost: 0, measured: 0, billed: 0, explanation: "Fixture",
  };
}

function assertExecutability(sheet: Sheet) {
  const regions = [{ x: 0, y: 0, length: sheet.length, width: sheet.width }];
  for (const { axis, at, from, to } of sheet.cuts) {
    if (sheet.form === "roll" && axis === "x" && at === sheet.length && from === 0 && to === sheet.width) continue;
    const index = regions.findIndex(region => axis === "x"
      ? at > region.x && at < roundMm(region.x + region.length) && from === region.y && to === roundMm(region.y + region.width)
      : at > region.y && at < roundMm(region.y + region.width) && from === region.x && to === roundMm(region.x + region.length));
    assert.notEqual(index, -1, `Cut ${axis} at ${at} from ${from} to ${to} must cross a single current stock region`);
    const region = regions[index];
    if (axis === "x") {
      const left = roundMm(at - region.x);
      regions.splice(index, 1, { ...region, length: left }, { ...region, x: at, length: roundMm(region.length - left) });
    } else {
      const above = roundMm(at - region.y);
      regions.splice(index, 1, { ...region, width: above }, { ...region, y: at, width: roundMm(region.width - above) });
    }
  }
  for (const placement of sheet.placements) {
    assert.ok(regions.some(region =>
      region.x === placement.x && region.y === placement.y && region.length === placement.length && region.width === placement.width));
  }
}

test("guillotine cuts replay from intact glass and mesh, including allowances", () => {
  const glass = demoMaterials.find(material => material.category === "Glass")!;
  const flexible = demoMaterials.find(material => material.form === "roll")!;
  const hard = demoMaterials.find(material => material.id === "mesh-hard")!;
  const lines = [
    makeLine(glass, "rot", 1100, 2, 1400),
    makeLine(glass, "sliver", 660.125, 3, 410),
    makeLine(flexible, "roll", 1025, 3, 535.125),
    makeLine(hard, "hard", 1050, 3, 535.125),
  ];
  const result = pack(lines, [glass, flexible, hard], {
    ...defaultCutting, glassAllowance: 4, glassTrim: 12, meshAllowance: 14, meshTrim: 7,
  });
  assert.deepEqual(result.problems, []);
  assert.equal(result.sheets.flatMap(sheet => sheet.placements).length, 11);
  assert.ok(result.sheets.flatMap(sheet => sheet.placements).filter(placement => placement.itemId === "rot").every(placement => placement.rotated));
  assert.ok(result.sheets.flatMap(sheet => sheet.placements).filter(placement => placement.itemId === "hard").every(placement => !placement.rotated));
  assert.ok(result.sheets.find(sheet => sheet.form === "roll")!.length < flexible.stockLength!);
  result.sheets.forEach(assertExecutability);
});

test("primary projects generate complete stock plans and actionable invalid examples", () => {
  const workspace = createDemo();
  for (const project of workspace.projects.filter(entry => entry.id !== "demo-validation")) {
    const estimateLines = estimate(project).lines;
    const plan = generatePlan(project, workspace.settings.cutting);
    assert.deepEqual(plan.problems, []);
    const expected = estimateLines.filter(line => ["Aluminum", "Glass", "Mesh"].includes(line.category))
      .flatMap(line => Array.from({ length: line.quantity }, (_, index) => `${line.id}#${index + 1}`)).sort();
    const actual = [...plan.bars.flatMap(bar => bar.pieces), ...plan.sheets.flatMap(sheet => sheet.placements)].map(piece => piece.id).sort();
    assert.deepEqual(actual, expected);
    plan.bars.forEach(bar => assert.equal(bar.stock, roundMm(bar.finished + bar.loss + bar.trims + bar.remainder)));
    plan.sheets.forEach(assertExecutability);
    assert.equal(quoteTotals(project, workspace.settings.cutting).problems.length, 0);
  }
  const invalid = generatePlan(workspace.projects.at(-1)!, workspace.settings.cutting);
  assert.ok(invalid.problems.some(problem => problem.message.includes("do not fit")));
  assert.ok(invalid.problems.some(problem => problem.message.includes("no fabrication rule")));
});

test("whole stock is allocated exactly once and quote finalization detects stale and scoped plans", () => {
  const [project] = createDemo().projects;
  project.pricing.policies.Aluminum = "stock";
  project.pricing.policies.Glass = "stock";
  project.plan = generatePlan(project, defaultCutting, project.items.slice(0, 1));
  assert.ok(quoteTotals(project, defaultCutting).problems.some(problem => problem.message.includes("current cutting plan")));
  project.plan = generatePlan(project, defaultCutting);
  const calculated = estimate(project);
  assert.deepEqual(calculated.problems, []);
  assert.equal(calculated.byCategory.Aluminum, project.plan.bars.reduce((sum, bar) => sum + bar.cost, 0));
  assert.equal(calculated.byCategory.Glass, project.plan.sheets.reduce((sum, sheet) => sum + sheet.cost, 0));
  assert.equal(estimate(project, [project.items[0]]).base, calculated.byItem[project.items[0].id]);
  assert.equal(fingerprint(project, defaultCutting, [...project.items].reverse()), project.plan.fingerprint);
  assert.ok(quoteTotals(project, { ...defaultCutting, kerf: 6 }).problems.length);
  project.items[0].height += 100;
  assert.ok(quoteTotals(project, defaultCutting).problems.length);
});
