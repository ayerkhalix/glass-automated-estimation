import { defaultCutting, defaultPricing, demoMaterials, demoRules } from "./catalog";
import { companyName, type Cell, type Customer, type Item, type Project, type Scene, type Settings, type Workspace } from "./model";

const stamp = "2026-12-05T06:22:00.000Z";
const cell = (id: string, type: Cell["type"], details: Partial<Cell> = {}): Cell =>
  ({ id, kind: "cell", type, opening: "Both", ...details });

function item(id: string, tag: string, location: string, description: string, width: number, height: number, scene: Scene, details: Partial<Item> = {}): Item {
  return { id, tag, location, description, width, height, scene, series: "Tubular", finish: "Black", glass: "Clear 6 mm", quantity: 1, ...details };
}

const customers: Customer[] = [
  { id: "sample-residential", name: "Sample Residential Client", email: "", phone: "", address: "", notes: "Fictional customer for demonstration." },
  { id: "sample-retail", name: "Sample Retail Client", email: "", phone: "", address: "", notes: "Fictional customer for demonstration." },
];

export function createSettings(): Settings {
  return {
    company: companyName, address: "", email: "", phone: "", currency: "symbol",
    unit: "mm", fraction: 16, theme: "light", pricing: structuredClone(defaultPricing), cutting: structuredClone(defaultCutting),
  };
}

export function createDemo(): Workspace {
  const main: Item[] = [
    item("demo-w01", "W-01", "Living room", "Two-panel sliding window", 1800, 1200, cell("w01-a", "Sliding", { panels: 2 }), { series: "798" }),
    item("demo-w02", "W-02", "Primary bedroom", "Two-panel sliding window", 1450, 1150, cell("w02-a", "Sliding", { panels: 2 }), { series: "900", quantity: 2 }),
    item("demo-w03", "W-03", "Kitchen", "Fixed window", 1050, 650, cell("w03-a", "Fixed"), { finish: "White" }),
    item("demo-d01", "D-01", "Patio", "Single glazed door", 890, 2050, cell("d01-a", "Door", { opening: "Right" }), { series: "900" }),
    item("demo-w04", "W-04", "Stair landing", "Fixed window with transom", 760, 1450, {
      id: "w04-transom", kind: "split", axis: "horizontal", ratio: 0.28, first: cell("w04-a", "Fixed"), second: cell("w04-b", "Fixed"),
    }, { finish: "White", glass: "Frosted 6 mm" }),
  ];
  const retail = [
    item("retail-w01", "W-01", "Shopfront", "Fixed display window", 2080, 1740, {
      id: "retail-divider", kind: "split", axis: "vertical", ratio: 0.5, first: cell("retail-a", "Fixed"), second: cell("retail-b", "Fixed"),
    }, { finish: "Silver" }),
    item("retail-d01", "D-01", "Entry", "Single glazed door", 930, 2070, cell("retail-d", "Door", { opening: "Left" }), { series: "900", finish: "Silver" }),
    item("retail-sc01", "SC-01", "Stockroom", "Fixed mesh screen", 690, 1050, cell("retail-sc", "Screen"), { series: "Screen", finish: "Silver", quantity: 2 }),
  ];
  const lab = [
    item("lab-w01", "W-01", "Stock fit check", "Oversize fixed pane", 3400, 2900, cell("lab-a", "Fixed")),
    item("lab-w02", "W-02", "Coverage check", "Unsupported tubular awning", 1200, 950, cell("lab-b", "Awning", { opening: "Top" })),
  ];
  const base = { demo: true, status: "Draft", created: stamp, updated: stamp, quotes: [], payments: [], pricing: defaultPricing, materials: demoMaterials, rules: demoRules } as const;
  const projects: Project[] = [
    { ...structuredClone(base), quotes: [], payments: [], id: "demo-residence", code: "MG-2601", name: "Puerto Princesa Residence", site: "Puerto Princesa, Palawan", customerId: customers[0].id, notes: "Fictional residential schedule for the Manalo Glass demonstration.", items: main },
    { ...structuredClone(base), quotes: [], payments: [], id: "demo-storefront", code: "MG-2602", name: "Rizal Avenue Storefront", site: "Puerto Princesa, Palawan", customerId: customers[1].id, notes: "Fictional storefront with a two-bay display and glazed entry.", items: retail },
    { ...structuredClone(base), quotes: [], payments: [], id: "demo-validation", code: "MG-2603", name: "Fabrication Validation", customerId: "", notes: "Intentional examples of an oversized glass piece and an unsupported configuration.", items: lab },
  ];
  return { version: 1, projects, customers: structuredClone(customers), materials: structuredClone(demoMaterials), rules: structuredClone(demoRules), settings: createSettings(), activeProject: projects[0].id };
}

export function createBlankWorkspace(): Workspace {
  return { version: 1, projects: [], customers: [], materials: [], rules: [], settings: createSettings(), activeProject: "" };
}
