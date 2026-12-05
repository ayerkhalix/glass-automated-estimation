import { layout, roundMm, type DividerPlacement } from "../../domain/geometry";
import { id, type Cell, type Item, type Material, type Scene, type Split } from "../../domain/model";

export function findNode(scene: Scene, nodeId: string): Scene | undefined {
  if (scene.id === nodeId) return scene;
  if (scene.kind === "split") return findNode(scene.first, nodeId) ?? findNode(scene.second, nodeId);
}

export function firstCell(scene: Scene): Cell {
  return scene.kind === "cell" ? scene : firstCell(scene.first);
}

export function updateNode(scene: Scene, nodeId: string, update: (node: Scene) => Scene): Scene {
  if (scene.id === nodeId) return update(scene);
  if (scene.kind === "cell") return scene;
  const first = updateNode(scene.first, nodeId, update);
  const second = updateNode(scene.second, nodeId, update);
  return first === scene.first && second === scene.second ? scene : { ...scene, first, second };
}

export function splitPanel(item: Item, cellId: string, axis: Split["axis"]): Item {
  const cell = findNode(item.scene, cellId);
  if (cell?.kind !== "cell") return item;
  const first = { ...cell, finish: cell.finish ?? item.finish, glass: cell.glass ?? item.glass };
  const divider: Split = { kind: "split", id: id(), axis, ratio: 0.5, first, second: { ...structuredClone(first), id: id() } };
  return { ...item, scene: updateNode(item.scene, cellId, () => divider) };
}

function spans(scene: Scene, axis: Split["axis"]): number {
  return scene.kind === "split" && scene.axis === axis ? spans(scene.first, axis) + spans(scene.second, axis) : 1;
}

export function equalize(scene: Scene): Scene {
  if (scene.kind === "cell") return scene;
  const first = equalize(scene.first);
  const second = equalize(scene.second);
  return { ...scene, first, second, ratio: spans(first, scene.axis) / (spans(first, scene.axis) + spans(second, scene.axis)) };
}

export function oppositeDividerDistance(item: Item, divider: DividerPlacement, position = divider.position): number {
  return roundMm((divider.split.axis === "vertical" ? item.width : item.height) - position);
}

export function positionDivider(item: Item, dividerId: string, position: number, clamp: boolean, materials?: Material[]): Item | null {
  const divider = layout(item, materials).dividers.find(({ id }) => id === dividerId);
  if (!divider || !Number.isFinite(position)) return null;
  const widthAxis = divider.split.axis === "vertical";
  const origin = widthAxis ? divider.x : divider.y;
  const span = widthAxis ? divider.width : divider.height;
  const target = (roundMm(position) - origin) / span;
  const build = (ratio: number): Item => ({
    ...item,
    scene: updateNode(item.scene, dividerId, (node) => node.kind === "split" ? { ...node, ratio } : node),
  });
  const valid = (ratio: number) => ratio > 0 && ratio < 1 && !layout(build(ratio), materials).problems.length;
  if (roundMm(position) === divider.position) return item;
  if (valid(target)) return build(target);
  if (!clamp || !valid(divider.split.ratio)) return null;
  let inside = divider.split.ratio;
  let outside = Math.max(0, Math.min(1, target));
  for (let i = 0; i < 18; i += 1) {
    const next = (inside + outside) / 2;
    if (valid(next)) inside = next;
    else outside = next;
  }
  return inside === divider.split.ratio ? item : build(inside);
}

export function designName(scene: Scene): string {
  if (scene.kind === "split") {
    if (scene.axis === "horizontal") return "Transom layout";
    return "Divided opening";
  }
  if (scene.type === "Sliding") return `${scene.panels ?? 2}-panel sliding`;
  return { Fixed: "Fixed window", Awning: "Awning window", Casement: "Casement window", Door: "Glazed door", Screen: "Screen panel" }[scene.type];
}
