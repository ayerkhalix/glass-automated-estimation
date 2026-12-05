import {
  id, today,
  type Customer, type Item, type Project, type Quote, type QuoteTotals, type Scene, type Settings,
} from "./model";

export function nextItemTag(items: Item[], preferred = "W-01"): string {
  const existing = new Set(items.map((item) => item.tag.trim().toUpperCase()));
  const match = /^(.+?)(\d+)$/.exec(preferred.trim());
  const prefix = match?.[1] ?? `${preferred.trim() || "W"}-`;
  const width = match?.[2].length ?? 2;
  const start = match ? Number(match[2]) : 1;

  for (let offset = 0; offset <= items.length; offset += 1) {
    const tag = `${prefix}${String(start + offset).padStart(width, "0")}`;
    if (!existing.has(tag.toUpperCase())) return tag;
  }

  return `ITEM-${id().slice(0, 8).toUpperCase()}`;
}

function duplicateScene(scene: Scene): Scene {
  if (scene.kind === "cell") return { ...scene, id: id() };
  return { ...scene, id: id(), first: duplicateScene(scene.first), second: duplicateScene(scene.second) };
}

export function duplicateItem(item: Item, items: Item[]): Item {
  return { ...item, id: id(), tag: nextItemTag(items, item.tag), scene: duplicateScene(item.scene) };
}

export function configuration(scene: Scene): string {
  if (scene.kind === "cell") return scene.type === "Sliding" ? `${scene.panels ?? 2}-panel sliding` : scene.type;
  const cells = [configuration(scene.first), configuration(scene.second)];
  if (cells[0] === "Fixed" && cells[1] === "Fixed") return "2 fixed panels";
  return cells[0] === cells[1] ? `2 matching sections · ${cells[0]}` : cells.join(" + ");
}

export function currentQuote(project: Project): Quote | undefined {
  return project.quotes.find((quote) => quote.id === project.acceptedQuoteId) ?? project.quotes.at(-1);
}

export function paymentBalance(project: Project) {
  const quote = currentQuote(project);
  const paid = project.payments.reduce((sum, entry) => entry.voided ? sum : sum + entry.amount, 0);
  const difference = (quote?.totals.total ?? 0) - paid;
  return { quote, paid, outstanding: Math.max(0, difference), overpayment: Math.max(0, -difference) };
}

export function quoteNumber(project: Project): string {
  const suffix = project.id.replace(/[^a-z0-9]/gi, "").slice(-5).toUpperCase();
  const code = project.code.replace(/^MG[- ]*/i, "");
  return project.quotes[0]?.number ?? `Q-${code}-${suffix}`;
}

export function makeQuote(
  project: Project, settings: Settings, customer: Customer | null, totals: QuoteTotals,
  quoteId = id(), date = today(),
): Quote {
  return structuredClone({
    id: quoteId,
    number: quoteNumber(project),
    revision: Math.max(0, ...project.quotes.map((quote) => quote.revision)) + 1,
    date, totals, customer, projectName: project.name, projectSite: project.site, settings, pricing: project.pricing,
    materials: project.materials, rules: project.rules,
  });
}

export function parsePesos(input: string): number | null {
  const value = input.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount <= 99_999_999_999 ? amount : null;
}
