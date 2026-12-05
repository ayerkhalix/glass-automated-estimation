import { finishes, glassOptions, seriesOptions, type CuttingSettings, type FabricationRole, type Material, type Pricing, type Rule, type Series } from "./model";

export const defaultPricing: Pricing = {
  contingency: 15,
  fabrication: 30,
  markup: 50,
  discountMode: "fixed",
  discount: 0,
  chargeLabel: "Mobilization",
  charge: 0,
  tax: 0,
  validity: 30,
  terms: "50% deposit upon acceptance. Remaining balance due upon completion.",
  policies: { Aluminum: "rounded", Glass: "rounded", Hardware: "actual", Consumables: "actual", Mesh: "actual" },
};

export const defaultCutting: CuttingSettings = {
  kerf: 3, startTrim: 0, endTrim: 0, reusable: 400, glassTrim: 0, glassAllowance: 0,
  meshTrim: 0, meshAllowance: 0, kerfMode: "separate",
};

export const profilesBySeries: Record<Series, string[]> = {
  Tubular: ["Frame", "Mullion", "Decorative bar"],
  "798": ["Head track", "Sill track", "Jamb", "Sash stile", "Sash rail", "Interlock", "Mullion", "Decorative bar"],
  "900": ["Head track", "Sill track", "Jamb", "Sash stile", "Sash rail", "Interlock", "Mullion", "Decorative bar"],
  "YC 38": ["Frame", "Mullion", "Sash stile", "Sash rail", "Decorative bar"],
  "YC 50": ["Frame", "Mullion", "Sash stile", "Sash rail", "Decorative bar"],
  Screen: ["Frame", "Mullion"],
};

const finishPremium = { White: 0, Black: 450, Gray: 300, Silver: -150, Analok: 500, Wood: 1250 };
const profilePrice: Record<string, number> = {
  Frame: 7600, Mullion: 8400, "Decorative bar": 3300,
  "Head track": 10200, "Sill track": 10900, Jamb: 8300,
  "Sash stile": 7200, "Sash rail": 6800, Interlock: 8100,
};
const seriesPremium: Record<Series, number> = { Tubular: 0, "798": 500, "900": 1600, "YC 38": 300, "YC 50": 1100, Screen: -3300 };
const supplier = "Sample supplier";
const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");

const aluminumMaterials: Material[] = seriesOptions.flatMap(series =>
  profilesBySeries[series].flatMap(profile => finishes.map(finish => {
    const price = profilePrice[profile] + finishPremium[finish] + seriesPremium[series];
    const code = [series === "Tubular" ? "TUB" : series.replaceAll(" ", ""), profile.split(" ").map(word => word.slice(0, 2)).join(""), finish.slice(0, 2)].join("-").toUpperCase();
    return {
      id: `al-${slug(series)}-${slug(profile)}-${slug(finish)}`,
      code, name: `${series} ${profile.toLowerCase()}`, category: "Aluminum", supplier, series,
      profile, finish, unit: "ft", price, stockPrice: price * 21, stockLength: 6400, form: "bar", active: true,
    };
  })));

const glassMaterials: Material[] = glassOptions.map((finish, index) => {
  const price = [4600, 6400, 8100][index];
  return {
    id: `glass-${slug(finish)}`, code: `GL-06-${finish.slice(0, 2).toUpperCase()}`,
    name: finish, category: "Glass", supplier, finish, thickness: 6, unit: "sq ft",
    price, stockPrice: price * 28, stockLength: 2133, stockWidth: 1219, form: "sheet", rotation: true, active: true,
  };
});

const supplies: Material[] = [
  { id: "roller", code: "HW-ROLLER", name: "Sliding roller", profile: "Sliding roller", category: "Hardware", supplier, unit: "pcs", price: 11500, active: true },
  { id: "latch", code: "HW-LATCH", name: "Sliding latch", profile: "Sliding latch", category: "Hardware", supplier, unit: "pcs", price: 26500, active: true },
  { id: "hinge", code: "HW-HINGE", name: "Hinge", profile: "Hinge", category: "Hardware", supplier, unit: "pcs", price: 9000, active: true },
  { id: "handle", code: "HW-HANDLE", name: "Handle set", profile: "Handle set", category: "Hardware", supplier, unit: "pcs", price: 42000, active: true },
  { id: "stay", code: "HW-STAY", name: "Friction stay", profile: "Friction stay", category: "Hardware", supplier, unit: "pcs", price: 17500, active: true },
  { id: "sealant", code: "CO-SEAL", name: "Neutral cure sealant", profile: "Neutral cure sealant", category: "Consumables", supplier, unit: "tube", price: 18500, active: true },
  { id: "spline", code: "CO-SPLINE", name: "Screen spline", profile: "Screen spline", category: "Consumables", supplier, unit: "ft", price: 450, active: true },
  { id: "mesh-roll", code: "ME-ROLL", name: "Fiberglass mesh roll", profile: "Flexible mesh", category: "Mesh", supplier, unit: "sq ft", price: 2000, stockPrice: 770000, stockLength: 30480, stockWidth: 1219, form: "roll", rotation: true, active: true },
  { id: "mesh-hard", code: "ME-HARD", name: "Hard mesh sheet", profile: "Hard mesh", category: "Mesh", supplier, unit: "sq ft", price: 4800, stockPrice: 156000, stockLength: 2438, stockWidth: 1219, form: "sheet", rotation: false, active: true },
];

const frameSections = [
  ["Tubular", "Tubular 25 mm", "T25", 25, 7900],
  ["Tubular", "Tubular 45 mm", "T45", 45, 10200],
  ["YC 38", "YC 38 perimeter 24 mm", "Y3824", 24, 8950],
  ["YC 38", "YC 38 perimeter 32 mm", "Y3832", 32, 11450],
  ["YC 50", "YC 50 perimeter 30 mm", "Y5030", 30, 10800],
  ["YC 50", "YC 50 perimeter 42 mm", "Y5042", 42, 13300],
  ["Screen", "Screen frame 20 mm", "S20", 20, 4900],
  ["Screen", "Screen frame 28 mm", "S28", 28, 5650],
] as const;

const accessorySections = [
  ["798", "Fixed stop", "798-FX", 8, 2800],
  ["900", "Fixed stop", "900-FX", 8, 3150],
  ["900", "3-track head", "900-H3", 28, 15200],
  ["900", "3-track sill", "900-S3", 28, 16400],
  ["900", "3-track jamb", "900-J3", 28, 11900],
] as const;

function extendedSections(
  sections: ReadonlyArray<readonly [Series, string, string, number, number]>, roles?: FabricationRole[],
): Material[] {
  return sections.flatMap(([series, profile, code, face, base]) =>
    finishes.map(finish => {
      const price = base + finishPremium[finish];
      return {
        id: `fab-${code.toLowerCase()}-${slug(finish)}`, code: `${code}-${finish.slice(0, 2).toUpperCase()}`, name: profile,
        category: "Aluminum", supplier, series, profile, finish, face, roles, unit: "ft", price, stockPrice: price * 21,
        stockLength: 6400, form: "bar", active: true,
      };
    }));
}

const hardwareVariants: Material[] = [
  { id: "fab-lock-sliding", code: "HW-SL-KEY", name: "Keyed sliding lock", profile: "Keyed sliding lock", roles: ["lock"], category: "Hardware", supplier, unit: "pcs", price: 60500, active: true },
  { id: "fab-lock-900", code: "HW-900-ML", name: "Mortise lock set", profile: "Mortise lock set", series: "900", roles: ["lock"], category: "Hardware", supplier, unit: "pcs", price: 86500, active: true },
  { id: "fab-roller-sealed", code: "HW-RL-SEA", name: "Sealed roller", profile: "Sealed roller", roles: ["roller"], category: "Hardware", supplier, unit: "pcs", price: 17900, active: true },
  { id: "fab-roller-900", code: "HW-900-TD", name: "Tandem roller", profile: "Tandem roller", series: "900", roles: ["roller"], category: "Hardware", supplier, unit: "pcs", price: 24500, active: true },
  { id: "fab-stay-adjust", code: "HW-ST-ADJ", name: "Adjustable friction stay", profile: "Adjustable friction stay", roles: ["awning-hinge"], category: "Hardware", supplier, unit: "pcs", price: 22600, active: true },
  { id: "fab-casement-hinge", code: "HW-CS-SS", name: "Stainless casement hinge", profile: "Stainless casement hinge", roles: ["casement-hinge"], category: "Hardware", supplier, unit: "pcs", price: 14200, active: true },
  { id: "fab-door-hinge", code: "HW-DR-HD", name: "Heavy-duty door hinge", profile: "Heavy-duty door hinge", series: "900", roles: ["door-hinge"], category: "Hardware", supplier, unit: "pcs", price: 32500, active: true },
  { id: "fab-bracket-angle", code: "HW-BR-90", name: "Sash angle bracket", profile: "Sash angle bracket", roles: ["bracket"], category: "Hardware", supplier, unit: "pcs", price: 9500, active: true },
  { id: "fab-bracket-steel", code: "HW-BR-SS", name: "Stainless support bracket", profile: "Stainless support bracket", roles: ["bracket"], category: "Hardware", supplier, unit: "pcs", price: 18500, active: true },
];

export const demoFabricationMaterials = [
  ...extendedSections(frameSections, ["frame"]), ...extendedSections(accessorySections), ...hardwareVariants,
];
export const demoMaterials = [...aluminumMaterials, ...glassMaterials, ...supplies, ...demoFabricationMaterials];

export const demoRules: Rule[] = [
  {
    id: "tubular", series: "Tubular", version: "demo-1", types: ["Fixed"],
    parameters: { frameDeduction: 90, panelDeduction: 30, glassDeduction: 60, hardware: 0 },
    status: "Demo", source: "Brief fixture for illustrated side overlap horizontal members. Remaining parameters are sample assumptions.",
    example: "2,700 mm wide opening gives 2,610 mm horizontal frame members.",
  },
  {
    id: "798-sliding", series: "798", version: "demo-1", types: ["Sliding", "Fixed"],
    parameters: { frameDeduction: 32, panelDeduction: 64, glassDeduction: 90, hardware: 2 },
    status: "Demo", source: "Illustrative prototype parameters.",
    example: "1,800 mm wide opening gives 1,768 mm horizontal frame members.",
  },
  {
    id: "900-sliding", series: "900", version: "demo-1", types: ["Sliding", "Fixed", "Door"],
    parameters: { frameDeduction: 38, panelDeduction: 70, glassDeduction: 95, hardware: 2 },
    status: "Demo", source: "Brief reports the head and sill width deduction for selected sliding examples. Remaining parameters are sample assumptions.",
    example: "1,800 mm wide opening gives 1,762 mm head and sill members.",
  },
  {
    id: "yc38", series: "YC 38", version: "demo-1", types: ["Fixed", "Awning", "Casement"],
    parameters: { frameDeduction: 28, panelDeduction: 55, glassDeduction: 74, hardware: 2 },
    status: "Demo", source: "Illustrative prototype parameters.",
    example: "900 mm wide opening gives 872 mm horizontal frame members.",
  },
  {
    id: "yc50", series: "YC 50", version: "demo-1", types: ["Fixed", "Awning", "Casement"],
    parameters: { frameDeduction: 35, panelDeduction: 66, glassDeduction: 85, hardware: 2 },
    status: "Demo", source: "Illustrative prototype parameters.",
    example: "900 mm wide opening gives 865 mm horizontal frame members.",
  },
  {
    id: "screen", series: "Screen", version: "demo-1", types: ["Screen"],
    parameters: { frameDeduction: 18, panelDeduction: 12, glassDeduction: 5, hardware: 0 },
    status: "Demo", source: "Illustrative frame and flexible mesh fit parameters.",
    example: "900 × 1,200 mm screen opening gives an 895 × 1,195 mm mesh rectangle.",
  },
];
