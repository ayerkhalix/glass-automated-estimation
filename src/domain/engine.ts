import { buildBOM, toMicrometers } from "./bom";
import { defaultCutting } from "./catalog";
import { pack } from "./cutting";
import { categories, type Category, type CuttingPlan, type CuttingSettings, type Estimate, type Item, type MaterialLine, type Problem, type Project, type QuoteTotals } from "./model";
import { allocate, halfUp, percentOf, priceBreakdown, validCents } from "./pricing";

export { priceBreakdown } from "./pricing";

const stockCategories: Category[] = ["Aluminum", "Glass", "Mesh"];
const categoryTotals = (): Record<Category, number> => ({ Aluminum: 0, Glass: 0, Hardware: 0, Consumables: 0, Mesh: 0 });

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().filter(key => object[key] !== undefined).map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function fingerprint(project: Project, cuttingSettings: CuttingSettings, items: Item[] = project.items): string {
  const pieces = [...items].sort((a, b) => a.id.localeCompare(b.id)).map(item => ({
    id: item.id, tag: item.tag, series: item.series, finish: item.finish, glass: item.glass, width: item.width,
    height: item.height, quantity: item.quantity, scene: item.scene, ruleVersion: item.ruleVersion, frame: item.frame, fabricationHold: item.fabricationHold, referenceGlass: item.referenceGlass,
  }));
  const data = stableJson({ project: project.id, pieces, cuttingSettings, materials: project.materials, rules: project.rules });
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < data.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(data.charCodeAt(index))) * 0x100000001b3n);
  }
  return `plan-v1-${hash.toString(16).padStart(16, "0")}`;
}

export function usesStock(project: Project): boolean {
  return stockCategories.some(category => project.pricing.policies[category] === "stock");
}

export function generatePlan(project: Project, cuttingSettings: CuttingSettings, items: Item[] = project.items): CuttingPlan {
  const bom = buildBOM(project, items);
  const packed = pack(bom.lines, project.materials, cuttingSettings);
  return {
    fingerprint: fingerprint(project, cuttingSettings, items), scope: items.map(item => item.id).sort(),
    created: new Date().toISOString(), bars: packed.bars, sheets: packed.sheets,
    problems: [...bom.problems, ...packed.problems],
  };
}

function stockCosts(
  lines: MaterialLine[], plan: CuttingPlan | undefined, project: Project, problems: Problem[],
): Map<string, number> {
  const costs = new Map<string, number>();
  for (const category of stockCategories) {
    if (project.pricing.policies[category] !== "stock") continue;
    const relevant = lines.filter(line => line.category === category).sort((a, b) => a.id.localeCompare(b.id));
    if (!relevant.length) continue;
    if (!plan) {
      problems.push({ category, code: "pending-cutting-plan", message: `Generate a current cutting plan to calculate whole stock costs for ${category.toLowerCase()}.` });
      continue;
    }
    const problem = plan.problems.some(entry => entry.category === category || entry.category === undefined);
    const units = category === "Aluminum" ? plan.bars : plan.sheets.filter(sheet => sheet.category === category);
    const counts = new Map<string, number>();
    const purchased = new Map<string, number>();
    for (const unit of units) {
      for (const piece of "pieces" in unit ? unit.pieces : unit.placements) {
        counts.set(piece.lineId, (counts.get(piece.lineId) ?? 0) + 1);
      }
      purchased.set(unit.materialId, (purchased.get(unit.materialId) ?? 0) + unit.cost);
    }
    if (problem || relevant.some(line => counts.get(line.id) !== line.quantity || !purchased.has(line.materialId))) {
      problems.push({ category, code: "pending-cutting-plan", message: `Resolve the cutting plan issues for ${category.toLowerCase()} before using whole stock costs.` });
      continue;
    }
    const group = new Map<string, MaterialLine[]>();
    for (const line of relevant) {
      const groupLines = group.get(line.materialId);
      if (groupLines) groupLines.push(line);
      else group.set(line.materialId, [line]);
    }
    for (const [materialId, groupLines] of group) {
      const total = purchased.get(materialId)!;
      const weights = groupLines.map(line => toMicrometers(line.length ?? 1) * toMicrometers(line.width ?? 1) * BigInt(line.quantity));
      const allocation = allocate(total, weights);
      groupLines.forEach((line, index) => costs.set(line.id, allocation[index]));
    }
  }
  return costs;
}

export function estimate(project: Project, items: Item[] = project.items, cuttingSettings: CuttingSettings = defaultCutting): Estimate {
  const selected = buildBOM(project, items);
  const problems = [...selected.problems];
  let lines = selected.lines;
  if (usesStock(project)) {
    const current = project.plan;
    const whole = !!current && current.fingerprint === fingerprint(project, cuttingSettings);
    const partial = !!current && !whole && current.fingerprint === fingerprint(project, cuttingSettings, items);
    const plan = whole || partial ? current : undefined;
    const source = whole && items !== project.items ? buildBOM(project, project.items).lines : lines;
    const costs = stockCosts(source, plan, project, problems);
    lines = lines.map(line => project.pricing.policies[line.category] === "stock" ? { ...line, cost: costs.get(line.id) ?? 0 } : line);
  }
  for (const category of categories) {
    if (project.pricing.policies[category] === "stock" && !stockCategories.includes(category)) {
      problems.push({ category, message: `Choose actual or rounded costing for ${category.toLowerCase()}.` });
    }
  }
  const byCategory = categoryTotals();
  const byItem: Record<string, number> = Object.fromEntries(items.map(item => [item.id, 0]));
  let base = 0;
  for (const line of lines) {
    byItem[line.itemId] += line.cost;
    byCategory[line.category] += line.cost;
    base += line.cost;
  }
  if (!Number.isSafeInteger(base) || base > Number.MAX_SAFE_INTEGER / 100) {
    problems.push({ message: "This estimate exceeds the supported price range. Split it into smaller projects or lower the input quantities." });
    return { lines, byItem: Object.fromEntries(items.map(item => [item.id, 0])), byCategory: categoryTotals(), base: 0, problems };
  }
  return { lines, byItem, byCategory, base, problems };
}

export function quoteTotals(project: Project, cuttingSettings: CuttingSettings, calculated = estimate(project, project.items, cuttingSettings)): QuoteTotals {
  const { pricing } = project;
  const problems = [...calculated.problems];
  const validPercent = (percent: number, max = 1000) => Number.isFinite(percent) && percent >= 0 && percent <= max;
  if (![pricing.contingency, pricing.fabrication, pricing.markup].every(value => validPercent(value))) {
    problems.push({ message: "Enter percentages between 0 and 1,000 for contingency, fabrication and markup." });
  }
  if (!validPercent(pricing.tax, 100)) problems.push({ message: "Enter a tax percentage from 0 to 100." });
  const fixed = pricing.discountMode === "fixed";
  if ((fixed && !validCents(pricing.discount)) || (!fixed && !validPercent(pricing.discount, 100))) {
    problems.push({ message: "Enter a valid quotation discount." });
  }
  if (!validCents(pricing.charge)) problems.push({ message: "Enter a valid additional charge." });
  if (!Number.isInteger(pricing.validity) || pricing.validity < 1 || pricing.validity > 3650) {
    problems.push({ message: "Set the validity to a whole number of days from 1 to 3,650." });
  }
  if (!project.items.length) problems.push({ message: "Add at least one item before finalizing the quotation." });

  const charges = priceBreakdown(calculated.base, pricing);
  const ordered = [...project.items].sort((a, b) => a.id.localeCompare(b.id));
  const shares = allocate(charges.subtotal - charges.base, ordered.map(item => BigInt(calculated.byItem[item.id] ?? 0)));
  const sharesByItem = new Map(ordered.map((item, index) => [item.id, shares[index]]));
  const lines = project.items.map(item => {
    const base = calculated.byItem[item.id] ?? 0;
    const quantity = Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100 ? item.quantity : 0;
    const suggested = quantity ? halfUp(BigInt(base + (sharesByItem.get(item.id) ?? 0)), BigInt(quantity)) : 0;
    if (item.offered !== undefined && !validCents(item.offered)) {
      problems.push({ itemId: item.id, tag: item.tag, message: "Enter a valid offered unit price or clear the override." });
    }
    if (item.offeredTotal !== undefined && !validCents(item.offeredTotal)) {
      problems.push({ itemId: item.id, tag: item.tag, message: "Enter a valid offered line total or clear the override." });
    }
    const lineOffer = quantity && validCents(item.offeredTotal) ? item.offeredTotal : undefined;
    const unit = lineOffer !== undefined ? halfUp(BigInt(lineOffer), BigInt(quantity)) : validCents(item.offered) ? item.offered : suggested;
    return { item, base, suggested, unit, total: lineOffer ?? quantity * unit };
  });
  let subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > Number.MAX_SAFE_INTEGER / 3) {
    problems.push({ message: "This quotation exceeds the supported price range." });
    subtotal = 0;
  }
  const requested = fixed ? (validCents(pricing.discount) ? pricing.discount : 0) : percentOf(subtotal, pricing.discount);
  const discount = Math.min(subtotal, requested);
  const charge = validCents(pricing.charge) ? pricing.charge : 0;
  const taxable = subtotal - discount + charge;
  const tax = validPercent(pricing.tax, 100) ? percentOf(taxable, pricing.tax) : 0;
  return { ...charges, subtotal, discount, charge, taxable, tax, total: taxable + tax, lines, problems };
}
