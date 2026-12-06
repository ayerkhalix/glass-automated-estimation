import { cornerConnections, panelTypes, type Cell, type FabricationRole, type Finish, type FrameOptions, type Item, type Material, type PanelOptions, type PanelType, type Rule, type Series } from "./model";
import { validCents } from "./pricing";

type Corner = NonNullable<FrameOptions["corner"]>;
type Tracks = 2 | 3;
type Motion = "Fixed" | "Left" | "Right";
export type SlidingArrangement = { id: string; label: string; motions: Motion[]; screen: boolean };
export type HardwareField = "lock" | "roller" | "hinge" | "bracket";
export const legacyFrameFace = 20;
export const tripleTrackFace = 28;
export const tripleTrackProfiles = ["3-track head", "3-track sill", "3-track jamb"] as const;
export const miterAngleLabel = "45° × 2 (long points)";
export const demoAssemblyAllowances = {
  fixedPaneFitReduction: 20, minimumConfiguredPane: 80, bracketsPerSash: 2, slidingScreenBayClearance: 18,
} as const;
export const frameCornerLabels: Record<Corner, string> = {
  "side-overlap": "Sides overlap",
  "head-sill-overlap": "Head and sill overlap",
  miter: "45° miter",
};

export function frenchGridDimensions(cell: Cell) {
  const legacy = (cell.decorative ?? 0) + 1;
  return cell.frenchGrid ?? { columns: legacy, rows: legacy };
}

export function supportedPanelTypes(series: Series, rules: Rule[], version?: string): PanelType[] {
  return panelTypes.filter(type => rules.some(rule => rule.series === series && rule.types.includes(type) && (!version || rule.version === version)));
}

function aluminumStock(material: Material) {
  return material.active && material.category === "Aluminum" && material.unit === "ft" && material.form === "bar"
    && Number.isFinite(material.stockLength) && material.stockLength! > 0 && validCents(material.price);
}

export function frameProfiles(materials: Material[], series: Series, finish: Finish): Material[] {
  if (series === "798" || series === "900") return [];
  return materials.filter(material => aluminumStock(material) && material.roles?.includes("frame") && material.series === series
    && material.finish === finish && Number.isFinite(material.face) && material.face! >= 5 && material.face! <= 150);
}

export function availableCorners(series: Series, selectedProfile?: string): Corner[] {
  if (series !== "798" && series !== "900") return [...cornerConnections];
  return selectedProfile ? [] : ["side-overlap", "head-sill-overlap"];
}

export function hasInsertFrame(item: Item, cell: Cell): boolean {
  return Boolean(cell.series && cell.series !== item.series) || (item.scene.kind === "split" && cell.frame !== undefined);
}

export function frameSpec(item: Item, materials: Material[]) {
  const cell = item.scene.kind === "cell" && !hasInsertFrame(item, item.scene) ? item.scene : undefined;
  const options = item.frame ?? cell?.frame;
  const finish = cell?.finish ?? item.finish;
  const profile = options?.profile ? frameProfiles(materials, item.series, finish).find(material => material.id === options.profile) : undefined;
  const face = profile?.face ?? (item.series === "900" && cell?.type === "Sliding" && cell.options?.tracks === 3 ? tripleTrackFace : legacyFrameFace);
  return { face, corner: options?.corner ?? "side-overlap", options, profile } as const;
}

export function hardwareRole(type: PanelType, field: HardwareField): FabricationRole | undefined {
  if (field === "lock") return type === "Sliding" || type === "Door" || type === "Awning" || type === "Casement" ? "lock" : undefined;
  if (field === "roller") return type === "Sliding" ? "roller" : undefined;
  if (field === "bracket") return type === "Awning" || type === "Casement" || type === "Door" ? "bracket" : undefined;
  switch (type) {
    case "Awning": return "awning-hinge";
    case "Casement": return "casement-hinge";
    case "Door": return "door-hinge";
    default: return undefined;
  }
}

const defaultHardwareRoles: Record<string, FabricationRole[]> = {
  latch: ["lock"], roller: ["roller"], stay: ["awning-hinge"], hinge: ["casement-hinge", "door-hinge"], handle: ["lock"],
};

const lockTypes: Record<string, PanelType[]> = {
  latch: ["Sliding"], handle: ["Door", "Awning", "Casement"], "fab-lock-sliding": ["Sliding"], "fab-lock-900": ["Door"],
};

export function hardwareOptions(materials: Material[], role: FabricationRole, series: Series, type?: PanelType): Material[] {
  return materials.filter(material => material.active && material.category === "Hardware" && material.unit === "pcs" && validCents(material.price)
    && (!material.series || material.series === series) && (material.roles ?? defaultHardwareRoles[material.id])?.includes(role)
    && (!type || role !== "lock" || !lockTypes[material.id] || lockTypes[material.id].includes(type)));
}

export function meshOptions(materials: Material[]): Material[] {
  return materials.filter(material => material.active && material.category === "Mesh" && material.unit === "sq ft" && validCents(material.price)
    && (material.form === "roll" || material.form === "sheet") && Number.isFinite(material.stockLength) && material.stockLength! > 0
    && Number.isFinite(material.stockWidth) && material.stockWidth! > 0);
}

export function trackOptions(series: Series, materials?: Material[], finish?: Finish): Tracks[] {
  if (series !== "798" && series !== "900") return [];
  const triple = series === "900" && (!materials || tripleTrackProfiles.every(profile => materials.some(material =>
    aluminumStock(material) && material.series === series && material.profile === profile && (!finish || material.finish === finish))));
  return triple ? [2, 3] : [2];
}

export function hasFixedStops(materials: Material[], series: Series, finish: Finish): boolean {
  return materials.some(material => aluminumStock(material) && material.series === series && material.finish === finish && material.profile === "Fixed stop");
}

export function slidingArrangements(series: Series, panels: 2 | 3 | 4 = 2, tracks: Tracks = 2): SlidingArrangement[] {
  if (!trackOptions(series).includes(tracks) || ![2, 3, 4].includes(panels)) return [];
  const screen = tracks === 3;
  if (panels === 2) return [
    { id: "all-sliding", label: "Both panels slide", motions: ["Right", "Left"], screen },
    { id: "left-fixed", label: "Left fixed, right slides", motions: ["Fixed", "Left"], screen },
    { id: "right-fixed", label: "Left slides, right fixed", motions: ["Right", "Fixed"], screen },
  ];
  if (panels === 3) return [
    { id: "all-sliding", label: "Three sliding panels", motions: ["Right", "Left", "Left"], screen },
    { id: "center-fixed", label: "Fixed center, sliding ends", motions: ["Right", "Fixed", "Left"], screen },
    { id: "ends-fixed", label: "Fixed ends, sliding center", motions: ["Fixed", "Left", "Fixed"], screen },
    ...(tracks === 3 ? [{ id: "three-stack", label: "Three panels stack to right", motions: ["Right", "Right", "Right"], screen: false } satisfies SlidingArrangement] : []),
  ];
  return [
    { id: "all-sliding", label: "Four sliding panels", motions: ["Right", "Left", "Right", "Left"], screen },
    { id: "ends-fixed", label: "Fixed ends, sliding center pair", motions: ["Fixed", "Left", "Right", "Fixed"], screen },
    { id: "center-fixed", label: "Fixed center pair, sliding ends", motions: ["Right", "Fixed", "Fixed", "Left"], screen },
  ];
}

export function resolveSlidingArrangement(series: Series, panels: 2 | 3 | 4 = 2, options?: PanelOptions): SlidingArrangement | undefined {
  return slidingArrangements(series, panels, options?.tracks ?? 2).find(arrangement => arrangement.id === (options?.arrangement ?? "all-sliding"));
}

export function usesExtendedFabrication(item: Item): boolean {
  function configured(scene: Item["scene"]): boolean {
    return scene.kind === "split" ? configured(scene.first) || configured(scene.second)
      : scene.frame !== undefined || Object.values(scene.options ?? {}).some(Boolean);
  }
  return Object.values(item.frame ?? {}).some(Boolean) || configured(item.scene);
}
