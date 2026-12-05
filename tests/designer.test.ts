import assert from "node:assert/strict";
import { test } from "node:test";
import { layout, minimumClearance } from "../src/domain/geometry";
import { makeItem } from "../src/domain/model";
import { equalize, firstCell, oppositeDividerDistance, positionDivider, splitPanel } from "../src/components/designer/scene-edit";

test("nested splits keep the original panel and calculate positions from the outer opening edge", () => {
  const base = { ...makeItem("W-02"), width: 1500, height: 1200 };
  const original = { ...firstCell(base.scene), finish: "Black" as const, glass: "Frosted 6 mm" as const };
  const divided = splitPanel({ ...base, scene: original }, original.id, "vertical");
  assert.equal(divided.scene.kind, "split");
  const inside = firstCell(divided.scene.second);
  const nested = splitPanel(divided, inside.id, "vertical");
  const geometry = layout(nested);
  assert.deepEqual(geometry.problems, []);
  assert.equal(geometry.cells[0].cell.id, original.id);
  assert.equal(geometry.cells[2].cell.finish, "Black");
  assert.equal(geometry.cells[2].cell.glass, "Frosted 6 mm");
  assert.equal(new Set(geometry.cells.map(({ id }) => id)).size, 3);
  const rightDivider = geometry.dividers[1];
  assert.equal(rightDivider.position, 1125);
  const moved = positionDivider(nested, rightDivider.id, 1000, false);
  assert.ok(moved);
  assert.equal(layout(moved).dividers[1].position, 1000);
});

test("either outside edge positions a nested divider at the same physical centerline", () => {
  const item = { ...makeItem("W-05"), width: 1800, height: 1575 };
  const horizontal = splitPanel(item, item.scene.id, "horizontal");
  assert.equal(horizontal.scene.kind, "split");
  const nested = splitPanel(horizontal, horizontal.scene.second.id, "horizontal");
  const divider = layout(nested).dividers[1];
  assert.equal(oppositeDividerDistance(nested, divider), 393.75);
  const start = positionDivider(nested, divider.id, 1100.25, false);
  const end = positionDivider(nested, divider.id, oppositeDividerDistance(nested, divider, 474.75), false);
  assert.ok(start && end);
  assert.deepEqual(start.scene, end.scene);
  assert.equal(layout(end).dividers[1].position, 1100.25);
});

test("an impossible numeric position is rejected and pointer movement clamps to valid clearance", () => {
  const base = { ...makeItem("W-03"), width: 1200 };
  const divided = splitPanel(base, base.scene.id, "vertical");
  const dividerId = divided.scene.id;
  assert.equal(positionDivider(divided, dividerId, 2, false), null);
  const clamped = positionDivider(divided, dividerId, 2, true);
  assert.ok(clamped);
  const geometry = layout(clamped);
  assert.deepEqual(geometry.problems, []);
  assert.ok(geometry.cells[0].clearWidth >= minimumClearance);
  assert.ok(geometry.cells[0].clearWidth - minimumClearance < 0.01);
});

test("equal spacing respects contiguous split branches sharing the same axis", () => {
  const base = { ...makeItem("W-04"), width: 1500 };
  const divided = splitPanel(base, base.scene.id, "vertical");
  assert.equal(divided.scene.kind, "split");
  const nested = splitPanel(divided, divided.scene.first.id, "vertical");
  const spaced = { ...nested, scene: equalize(nested.scene) };
  const geometry = layout(spaced);
  assert.deepEqual(geometry.problems, []);
  assert.deepEqual(geometry.cells.map(({ width }) => width), [500, 500, 500]);
});
