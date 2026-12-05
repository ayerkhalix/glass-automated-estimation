import { toMicrometers } from "./bom";
import { miterAngleLabel } from "./fabrication-options";
import { roundMm } from "./geometry";
import type { Bar, CuttingPlan, CuttingSettings, CutPiece, CutStep, Material, MaterialLine, Problem, Rectangle, Sheet } from "./model";
import { halfUp, validCents } from "./pricing";

type LengthPiece = CutPiece & { exact: number };
type AreaPiece = LengthPiece & { across: number };
type Region = { x: number; y: number; length: number; width: number };
type Bin = { regions: Region[]; cuts: CutStep[]; placements: Rectangle[] };
const fromMicrometers = (value: number) => roundMm(value / 1000);
const scale = (value: number) => Math.round(value * 1000);
const reasonableLength = (value: number | undefined): value is number => Number.isFinite(value) && value! > 0 && value! <= 500000;
const reasonableAllowance = (value: number) => Number.isFinite(value) && value >= 0 && value <= 500000;
const maxPiecesPerGroup = 3000;
const maxPiecesPerPlan = 12000;

function pieceProblems(problems: Problem[], lines: MaterialLine[], message: string) {
  lines.forEach(line => problems.push({
    itemId: line.itemId, tag: line.tag, category: line.category, message: `${line.label} · ${message}`,
  }));
}

function expand(lines: MaterialLine[]): AreaPiece[] {
  return lines.flatMap(line =>
    Array.from({ length: line.quantity }, (_, index) => ({
      id: `${line.id}#${index + 1}`, lineId: line.id, itemId: line.itemId, tag: line.tag,
      length: line.length!, angle: line.angle, exact: scale(line.length!), across: scale(line.width ?? 0),
    })));
}

function packBars(lines: MaterialLine[], material: Material, settings: CuttingSettings, problems: Problem[], miter = false): Bar[] {
  const stockLength = material.stockLength;
  const { kerf, startTrim, endTrim, reusable, kerfMode } = settings;
  if (material.form !== "bar" || !reasonableLength(stockLength) || ![kerf, startTrim, endTrim, reusable].every(reasonableAllowance)) {
    pieceProblems(problems, lines, "Set a valid aluminum stock length, kerf, trim and offcut threshold.");
    return [];
  }
  const stock = scale(stockLength);
  const trims = scale(startTrim) + scale(endTrim);
  const blade = scale(miter ? kerf * Math.SQRT2 : kerf);
  const usable = stock - trims;
  const stockPrice = material.stockPrice;
  if (!validCents(stockPrice)) pieceProblems(problems, lines, `Enter a stock price for ${material.code}.`);
  const pieces = expand(lines).sort((a, b) => b.exact - a.exact || a.id.localeCompare(b.id));
  const bars: { pieces: LengthPiece[]; finished: number }[] = [];
  const remainder = (length: number, count: number) => {
    const between = usable - length - blade * Math.max(count - 1, 0);
    return kerfMode === "separate" && between > 0 ? between - blade : between;
  };
  const unplaced = new Map<string, number>();
  for (const piece of pieces) {
    if (remainder(piece.exact, 1) < 0) {
      unplaced.set(piece.lineId, (unplaced.get(piece.lineId) ?? 0) + 1);
      continue;
    }
    let chosen: (typeof bars)[number] | undefined;
    let best = Number.POSITIVE_INFINITY;
    for (const bar of bars) {
      const remains = remainder(bar.finished + piece.exact, bar.pieces.length + 1);
      if (remains >= 0 && remains < best) {
        best = remains;
        chosen = bar;
      }
    }
    if (chosen) {
      chosen.pieces.push(piece);
      chosen.finished += piece.exact;
    } else {
      bars.push({ pieces: [piece], finished: piece.exact });
    }
  }
  for (const line of lines) {
    const count = unplaced.get(line.id);
    if (count) pieceProblems(problems, [line], `${count} cut(s) at ${line.length} mm do not fit ${stockLength} mm stock with the current kerf and trims.`);
  }
  return bars.map((bar, index) => {
    const rest = remainder(bar.finished, bar.pieces.length);
    return {
      id: `BAR-${material.code}${miter ? "-MITER" : ""}-${index + 1}`, materialId: material.id, material: `${material.code} · ${material.name}${miter ? " · miter" : ""}`,
      stock: stockLength, pieces: bar.pieces.map(({ id, lineId, itemId, tag, length, angle }) => ({ id, lineId, itemId, tag, length, angle })),
      finished: fromMicrometers(bar.finished), loss: fromMicrometers(usable - bar.finished - rest), trims: fromMicrometers(trims),
      remainder: fromMicrometers(rest), reusable: rest > 0 && rest >= scale(reusable), cost: validCents(stockPrice) ? stockPrice : 0,
    };
  });
}

function appendCut(cuts: CutStep[], axis: CutStep["axis"], at: number, from: number, to: number) {
  if (to > from) cuts.push({ axis, at, from, to });
}

function trimStock(length: number, width: number, trim: number): Bin {
  const cuts: CutStep[] = [];
  if (trim) {
    appendCut(cuts, "x", trim, 0, width);
    appendCut(cuts, "x", length - trim, 0, width);
    appendCut(cuts, "y", trim, trim, length - trim);
    appendCut(cuts, "y", width - trim, trim, length - trim);
  }
  return { regions: [{ x: trim, y: trim, length: length - trim * 2, width: width - trim * 2 }], placements: [], cuts };
}

type Candidate = { bin: Bin; region: Region; index: number; length: number; width: number; rotated: boolean; thin: number; waste: number };

function chooseRegion(bins: Bin[], piece: AreaPiece, allowance: number, rotation: boolean): Candidate | undefined {
  const orientations = [{ length: piece.exact, width: piece.across, rotated: false }];
  if (rotation && piece.exact !== piece.across) orientations.push({ length: piece.across, width: piece.exact, rotated: true });
  let best: Candidate | undefined;
  for (const bin of bins) {
    for (const [index, region] of bin.regions.entries()) {
      for (const orientation of orientations) {
        const x = region.length - orientation.length;
        const y = region.width - orientation.width;
        if (x < 0 || y < 0 || (x > 0 && x < allowance) || (y > 0 && y < allowance)) continue;
        const thin = Math.min(x, y);
        const waste = region.width * region.length - piece.across * piece.exact;
        if (!best || thin < best.thin || (thin === best.thin && waste < best.waste)) {
          best = { bin, region, index, ...orientation, thin, waste };
        }
      }
    }
  }
  return best;
}

function placeRectangle(candidate: Candidate, piece: AreaPiece, allowance: number) {
  const { bin, index, region, length, width, rotated } = candidate;
  const { x, y } = region;
  const extraX = region.length - length;
  const extraY = region.width - width;
  const gapX = extraX ? allowance : 0;
  const gapY = extraY ? allowance : 0;
  const right = extraX - gapX;
  const below = extraY - gapY;
  const remnants: Region[] = [];
  const cutX = (breadth: number) => {
    if (extraX) appendCut(bin.cuts, "x", x + length, y, y + breadth);
    if (gapX && right) appendCut(bin.cuts, "x", x + length + gapX, y, y + breadth);
    if (right) remnants.push({ x: x + length + gapX, y, length: right, width: breadth });
  };
  const cutY = (extent: number) => {
    if (extraY) appendCut(bin.cuts, "y", y + width, x, x + extent);
    if (gapY && below) appendCut(bin.cuts, "y", y + width + gapY, x, x + extent);
    if (below) remnants.push({ x, y: y + width + gapY, length: extent, width: below });
  };
  if (right >= below) {
    cutX(region.width);
    cutY(length);
  } else {
    cutY(region.length);
    cutX(width);
  }
  bin.regions.splice(index, 1, ...remnants);
  bin.placements.push({
    id: piece.id, lineId: piece.lineId, itemId: piece.itemId, tag: piece.tag,
    x, y, length, width, rotated,
  });
}

function packArea(lines: MaterialLine[], material: Material, settings: CuttingSettings, problems: Problem[]): Sheet[] {
  const category = material.category as "Glass" | "Mesh";
  const form = material.form;
  const stockLength = material.stockLength;
  const stockWidth = material.stockWidth;
  const edgeTrim = category === "Glass" ? settings.glassTrim : settings.meshTrim;
  const allowanceSetting = category === "Glass" ? settings.glassAllowance : settings.meshAllowance;
  if ((form !== "sheet" && (form !== "roll" || category !== "Mesh")) || !reasonableLength(stockLength) || !reasonableLength(stockWidth)
    || !reasonableAllowance(edgeTrim) || !reasonableAllowance(allowanceSetting) || edgeTrim * 2 >= Math.min(stockLength, stockWidth)) {
    pieceProblems(problems, lines, "Set valid stock dimensions, edge trim and cutting allowance.");
    return [];
  }
  const length = scale(stockLength);
  const width = scale(stockWidth);
  const trim = scale(edgeTrim);
  const allowance = scale(allowanceSetting);
  const freshBin = () => trimStock(length, width, trim);
  const stockPrice = material.stockPrice;
  if (!validCents(stockPrice)) pieceProblems(problems, lines, `Enter a stock price for ${material.code}.`);
  const pieces = expand(lines).sort((a, b) =>
    b.exact * b.across - a.exact * a.across || Math.max(b.exact, b.across) - Math.max(a.exact, a.across) || a.id.localeCompare(b.id));
  const bins: Bin[] = [];
  const unplaced = new Map<string, number>();
  for (const piece of pieces) {
    let fit = chooseRegion(bins, piece, allowance, !!material.rotation);
    if (!fit) {
      const bin = freshBin();
      fit = chooseRegion([bin], piece, allowance, !!material.rotation);
      if (fit) bins.push(bin);
    }
    if (fit) {
      placeRectangle(fit, piece, allowance);
    } else {
      unplaced.set(piece.lineId, (unplaced.get(piece.lineId) ?? 0) + 1);
    }
  }
  for (const line of lines) {
    const count = unplaced.get(line.id);
    if (count) pieceProblems(problems, [line], `${count} piece(s) at ${line.width} × ${line.length} mm do not fit ${stockWidth} × ${stockLength} mm stock with these trim and rotation settings.`);
  }
  return bins.map((bin, index) => {
    const usedLength = Math.max(...bin.placements.map(placement => placement.x + placement.length));
    const consumed = form === "roll" ? usedLength + trim : length;
    const used = bin.placements.reduce((area, placement) => area + placement.length * placement.width, 0) / 1_000_000;
    const number = index + 1;
    const actualCuts: CutStep[] = [];
    const roll = form === "roll";
    if (roll && consumed < length) appendCut(actualCuts, "x", consumed, 0, width);
    if (roll) actualCuts.push(...trimStock(consumed, width, trim).cuts);
    for (const cut of bin.cuts.slice(roll && trim ? 4 : 0)) {
      if (form !== "roll") {
        actualCuts.push(cut);
      } else if (cut.axis === "x" && cut.at < consumed - trim) {
        actualCuts.push(cut);
      } else if (cut.axis === "y" && cut.from < consumed - trim) {
        actualCuts.push({ ...cut, to: Math.min(cut.to, consumed - trim) });
      }
    }
    const leftovers = bin.regions.flatMap(region => {
      const extent = Math.min(region.length, consumed - trim - region.x);
      return extent > 0 ? [{ x: fromMicrometers(region.x), y: fromMicrometers(region.y), length: fromMicrometers(extent), width: fromMicrometers(region.width) }] : [];
    });
    const unitCost = validCents(stockPrice) ? stockPrice : 0;
    return {
      id: `${form === "roll" ? "ROLL" : "SHEET"}-${material.code}-${number}`, materialId: material.id,
      material: `${material.code} · ${material.name}`, category, form, length: fromMicrometers(consumed), width: stockWidth,
      placements: bin.placements.map(placement => ({
        ...placement, x: fromMicrometers(placement.x), y: fromMicrometers(placement.y),
        length: fromMicrometers(placement.length), width: fromMicrometers(placement.width),
      })),
      cuts: actualCuts.filter(step => step.from < step.to).map(step => ({
        axis: step.axis, at: fromMicrometers(step.at), from: fromMicrometers(step.from), to: fromMicrometers(step.to),
      })),
      used, purchased: consumed * width / 1_000_000, leftovers,
      cost: form === "roll" ? halfUp(BigInt(unitCost) * toMicrometers(fromMicrometers(consumed)), toMicrometers(stockLength)) : unitCost,
    };
  });
}

export function pack(lines: MaterialLine[], materials: Material[], settings: CuttingSettings): Pick<CuttingPlan, "bars" | "sheets" | "problems"> {
  const bars: Bar[] = [];
  const sheets: Sheet[] = [];
  const problems: Problem[] = [];
  const byMaterial = new Map<string, MaterialLine[]>();
  lines.filter(line => line.category === "Aluminum" || line.category === "Glass" || line.category === "Mesh").forEach(line => {
    const group = byMaterial.get(line.materialId);
    if (group) group.push(line);
    else byMaterial.set(line.materialId, [line]);
  });
  let total = 0;
  for (const [materialId, group] of [...byMaterial].sort(([a], [b]) => a.localeCompare(b))) {
    const material = materials.find(entry => entry.id === materialId && entry.active);
    const count = group.reduce((sum, line) => sum + line.quantity, 0);
    if (!material) {
      pieceProblems(problems, group, "Stock specification is unavailable.");
    } else if (count > maxPiecesPerGroup || total + count > maxPiecesPerPlan) {
      pieceProblems(problems, group, "This scope exceeds the planner limit. Generate a plan for fewer items at a time.");
    } else if (material.category === "Aluminum") {
      const square = group.filter(line => line.angle !== miterAngleLabel);
      const miter = group.filter(line => line.angle === miterAngleLabel);
      if (square.length) bars.push(...packBars(square, material, settings, problems));
      if (miter.length) bars.push(...packBars(miter, material, settings, problems, true));
    } else {
      sheets.push(...packArea(group, material, settings, problems));
    }
    total += count;
  }
  return { bars, sheets, problems };
}
