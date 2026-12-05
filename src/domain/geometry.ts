import { frameProfiles, frameSpec, hasInsertFrame, legacyFrameFace, tripleTrackFace } from "./fabrication-options";
import type { Cell, Item, Material, Problem, Scene, Split, Unit } from "./model";

export const millimetersPerFoot = 304.8;
export const millimetersPerInch = 25.4;
export const minimumClearance = 160;
export const minimumOpening = 200;
export const maximumOpening = 30000;
export const outerInset = legacyFrameFace;
export const dividerThickness = 36;

export type Box = { x: number; y: number; width: number; height: number };
export type CellPlacement = Box & { id: string; cell: Cell; clearX: number; clearY: number; clearWidth: number; clearHeight: number; frameInset: number };
export type DividerPlacement = Box & { id: string; split: Split; position: number; thickness: number; cutLength: number };
export type Layout = { cells: CellPlacement[]; dividers: DividerPlacement[]; problems: Problem[] };
type Insets = { left: number; right: number; top: number; bottom: number };

export function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function parseLength(input: string, unit: Unit): number | null {
  const value = input.trim();
  if (!value || value.length > 40) return null;
  const decimal = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$|^\.\d+$/;
  const inches = unit !== "mm";
  let amount: number;
  if (decimal.test(value)) {
    amount = Number(value.replaceAll(",", ""));
  } else if (inches) {
    const match = /^(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\s*\/\s*(\d+)$/.exec(value);
    if (!match) return null;
    const whole = Number(match[1] || 0);
    const numerator = Number(match[2]);
    const denominator = Number(match[3]);
    if (!denominator || denominator > 1024 || (match[1] && numerator >= denominator)) return null;
    amount = whole + numerator / denominator;
  } else {
    return null;
  }
  const mm = roundMm(amount * (inches ? millimetersPerInch : 1));
  return Number.isFinite(mm) && mm > 0 ? mm : null;
}

function divisor(first: number, second: number): number {
  while (second) [first, second] = [second, first % second];
  return first;
}

export function formatLength(mm: number, unit: Unit, precision = 16): string {
  if (!Number.isFinite(mm)) return "";
  if (unit === "mm") return String(roundMm(mm));
  if (unit === "in") return String(Number((mm / millimetersPerInch).toFixed(5)));
  const denominator = [2, 4, 8, 16, 32, 64].includes(precision) ? precision : 16;
  const divisions = Math.round(mm / millimetersPerInch * denominator);
  const whole = Math.floor(divisions / denominator);
  const remainder = divisions % denominator;
  if (!remainder) return String(whole);
  const reduction = divisor(remainder, denominator);
  return (whole ? `${whole} ` : "") + `${remainder / reduction}/${denominator / reduction}`;
}

export function layout(item: Item, materials: Material[] = []): Layout {
  const result: Layout = { cells: [], dividers: [], problems: [] };
  const report = (message: string) => result.problems.push({ itemId: item.id, tag: item.tag, message });
  const { width, height } = item;
  if (![width, height].every(dimension => Number.isFinite(dimension) && dimension >= minimumOpening && dimension <= maximumOpening)) {
    report(`Opening width and height must each be ${minimumOpening}–${maximumOpening} mm.`);
    return result;
  }
  const visited = new Set<string>();
  function visit(node: Scene, box: Box, inset: Insets, depth: number) {
    if (depth > 12 || visited.size >= 127) {
      report("This item exceeds the subdivision limit.");
      return;
    }
    if (visited.has(node.id)) {
      report("Opening parts must have unique identifiers.");
      return;
    }
    visited.add(node.id);
    const clearX = roundMm(box.x + inset.left);
    const clearY = roundMm(box.y + inset.top);
    const clearWidth = roundMm(box.width - inset.left - inset.right);
    const clearHeight = roundMm(box.height - inset.top - inset.bottom);
    if (clearWidth < minimumClearance || clearHeight < minimumClearance) {
      report(`Each opening requires ${minimumClearance} mm of clear width and height.`);
    }
    if (node.kind === "cell") {
      const series = node.series ?? item.series;
      const profile = node.frame?.profile ? frameProfiles(materials, series, node.finish ?? item.finish).find(candidate => candidate.id === node.frame?.profile) : undefined;
      const tripleTrack = series === "900" && node.type === "Sliding" && node.options?.tracks === 3;
      const frameInset = hasInsertFrame(item, node) ? profile?.face ?? (tripleTrack ? tripleTrackFace : outerInset) : 0;
      if (frameInset && (profile || tripleTrack)
        && (roundMm(clearWidth - frameInset * 2) < minimumClearance || roundMm(clearHeight - frameInset * 2) < minimumClearance)) {
        report(`The inserted frame needs ${minimumClearance} mm of clear width and height inside its perimeter.`);
      }
      result.cells.push({ id: node.id, cell: node, ...box, clearX, clearY, clearWidth, clearHeight, frameInset });
      return;
    }
    if (!Number.isFinite(node.ratio) || node.ratio <= 0 || node.ratio >= 1) {
      report("Move the divider inside its opening.");
      return;
    }
    const vertical = node.axis === "vertical";
    const halfDivider = dividerThickness / 2;
    const firstExtent = roundMm((vertical ? box.width : box.height) * node.ratio);
    const position = roundMm((vertical ? box.x : box.y) + firstExtent);
    result.dividers.push({
      id: node.id, split: node, ...box, position, thickness: dividerThickness,
      cutLength: vertical ? clearHeight : clearWidth,
    });
    if (vertical) {
      visit(node.first, { ...box, width: firstExtent }, { ...inset, right: halfDivider }, depth + 1);
      visit(node.second, { ...box, x: position, width: roundMm(box.width - firstExtent) }, { ...inset, left: halfDivider }, depth + 1);
    } else {
      visit(node.first, { ...box, height: firstExtent }, { ...inset, bottom: halfDivider }, depth + 1);
      visit(node.second, { ...box, y: position, height: roundMm(box.height - firstExtent) }, { ...inset, top: halfDivider }, depth + 1);
    }
  }
  const face = frameSpec(item, materials).face;
  visit(item.scene, { x: 0, y: 0, width, height }, { left: face, right: face, top: face, bottom: face }, 0);
  return result;
}
