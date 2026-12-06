import { defaultPricing, demoMaterials, demoRules } from "./catalog";
import type { Cell, Item, Project, Scene, Split } from "./model";

const date = "2026-12-06T00:00:00.000Z";
const pendingDoor = "Reference geometry only. The 900 sliding-door threshold, stiles, hardware and cut deductions need supplier specifications.";
const pendingGrid = "Reference geometry only. YC 38 shared-frame awning rails and deductions require validation.";
const fixed = (id: string): Cell => ({ id, kind: "cell", type: "Fixed", opening: "Both" });
const awning = (id: string, stack = false, screen = false): Cell => ({
  id, kind: "cell", type: "Awning", opening: "Top", series: "YC 38", frame: {},
  ...(stack ? { referenceGrid: { columns: 1, rows: 2 }, fabricationHold: screen ? `${pendingGrid} Security Interlocker screen specifications are also missing.` : pendingGrid } : {}),
});
const slider = (id: string, series: "798" | "900", tracks: 2 | 3, door = false): Cell => ({
  id, kind: "cell", type: "Sliding", opening: "Both", panels: 2, series, options: { tracks },
  ...(door ? { frame: {}, fabricationHold: pendingDoor } : {}),
});
const split = (id: string, axis: Split["axis"], ratio: number, first: Scene, second: Scene): Split => ({ id, kind: "split", axis, ratio, first, second });

function fixture(id: string, tag: string, description: string, width: number, height: number, scene: Scene, settings: Partial<Item> = {}): Item {
  return { id, tag, description, location: "", width, height, series: "Tubular", finish: "Wood", glass: "Clear 6 mm", quantity: 1,
    frame: { profile: "fab-t45-wood", corner: "side-overlap" }, scene, ...settings };
}

function project(id: string, code: string, name: string, items: Item[], tax = 0): Project {
  return { id, code, name, items, customerId: "", status: "Draft", notes: "Video reference. Geometry and offered prices are for comparison. Review fabrication holds before quoting or cutting.",
    created: date, updated: date, demo: true, pricing: { ...structuredClone(defaultPricing), tax }, materials: structuredClone(demoMaterials), rules: structuredClone(demoRules), quotes: [], payments: [] };
}

export function createTutorialProjects(): Project[] {
  const entrance = fixture("video-entrance", "SD-01", "Storefront entrance · tutorial geometry", 2700, 2500,
    split("entrance-main", "vertical", 1800 / 2700,
      split("entrance-left-transom", "horizontal", 400 / 2500,
        split("entrance-upper-left", "vertical", .5, awning("entrance-left-awning"), awning("entrance-middle-awning")), slider("entrance-door", "900", 2, true)),
      split("entrance-right-transom", "horizontal", 400 / 2500, awning("entrance-right-awning"), fixed("entrance-fixed"))), { offeredTotal: 3_000_000 });
  const cashier = fixture("video-cashier", "CW-01", "Cashier window · reflective clear reference", 2000, 1350,
    split("cashier-transom", "horizontal", 900 / 1350, fixed("cashier-upper"), {
      ...slider("cashier-lower", "798", 2), panels: 4, options: { tracks: 2, arrangement: "ends-fixed", lock: "latch", roller: "roller" },
    }), { offeredTotal: 1_500_000, referenceGlass: "Reflective Clear 6 mm" });
  const side = fixture("video-side", "W-01", "Side window · YC 38 awning 1 × 2 reference", 600, 1800,
    split("side-transom", "horizontal", 1000 / 1800, awning("side-awning", true), fixed("side-fixed")),
    { frame: { profile: "fab-t25-wood", corner: "side-overlap" }, quantity: 3, offeredTotal: 2_500_000 });
  const older = fixture("video-older-custom", "W-03", "Tubular frame · awning and 900 sliding door reference", 2320, 2150,
    split("older-main", "vertical", 647 / 2320,
      split("older-transom", "horizontal", 1227 / 2150, awning("older-awning", true, true), fixed("older-fixed")), slider("older-door", "900", 3, true)),
    { finish: "Black", frame: { profile: "fab-t45-black", corner: "side-overlap" }, offeredTotal: 2_816_441 });
  const regular = (index: number, width: number, offeredTotal: number) => fixture(`video-older-${index}`, `W-0${index}`, "798 two-track sliding window", width, 1200,
    { ...slider(`older-window-${index}`, "798", 2), series: undefined }, { series: "798", finish: "Black", frame: undefined, offeredTotal });
  return [project("demo-tutorial-mobile", "REF-01", "Tutorial reference · storefront", [entrance, cashier, side]),
    project("demo-tutorial-desktop", "REF-02", "Tutorial reference · mixed frame", [regular(1, 1200, 948_074), regular(2, 1300, 987_012), older], 12)];
}
