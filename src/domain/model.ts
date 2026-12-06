export const companyName = "Manalo Glass and Aluminum Trading";

export const finishes = ["White", "Black", "Gray", "Silver", "Analok", "Wood"] as const;
export type Finish = typeof finishes[number];
export const glassOptions = ["Clear 6 mm", "Tinted 6 mm", "Frosted 6 mm"] as const;
export type Glass = typeof glassOptions[number];
export const seriesOptions = ["Tubular", "798", "900", "YC 38", "YC 50", "Screen"] as const;
export type Series = typeof seriesOptions[number];
export const panelTypes = ["Fixed", "Sliding", "Awning", "Casement", "Door", "Screen"] as const;
export type PanelType = typeof panelTypes[number];
export type Opening = "Left" | "Right" | "Both" | "Top";
export type Unit = "mm" | "in" | "fraction";
export const categories = ["Aluminum", "Glass", "Hardware", "Consumables", "Mesh"] as const;
export type Category = typeof categories[number];
export type Policy = "actual" | "rounded" | "stock";
export const statuses = ["Draft", "Quoted", "Approved", "In fabrication", "Completed"] as const;
export type Status = typeof statuses[number];

export const cornerConnections = ["side-overlap", "head-sill-overlap", "miter"] as const;
export type FrameOptions = { profile?: string; corner?: typeof cornerConnections[number] };
export type PanelOptions = {
  tracks?: 2 | 3;
  arrangement?: string;
  lock?: string;
  roller?: string;
  hinge?: string;
  bracket?: string;
  screen?: string;
};
export type Cell = { id: string; kind: "cell"; type: PanelType; opening: Opening; series?: Series; finish?: Finish; glass?: Glass; decorative?: number; frenchGrid?: { columns: number; rows: number }; referenceGrid?: { columns: number; rows: number }; panels?: 2 | 3 | 4; mesh?: string; frame?: FrameOptions; options?: PanelOptions; fabricationHold?: string };
export type Split = { id: string; kind: "split"; axis: "vertical" | "horizontal"; ratio: number; first: Scene; second: Scene };
export type Scene = Cell | Split;
export type Item = {
  id: string; tag: string; location: string; description: string; series: Series; finish: Finish; glass: Glass;
  width: number; height: number; quantity: number; scene: Scene; offered?: number; offeredTotal?: number; ruleVersion?: string; frame?: FrameOptions; fabricationHold?: string; referenceGlass?: "Reflective Clear 6 mm";
};
export type Material = {
  id: string; code: string; name: string; category: Category; supplier: string; series?: Series;
  profile?: string; finish?: Finish | Glass; thickness?: number; unit: "ft" | "sq ft" | "pcs" | "tube";
  price: number; stockPrice?: number; stockLength?: number; stockWidth?: number; active: boolean;
  form?: "bar" | "sheet" | "roll"; rotation?: boolean;
  roles?: FabricationRole[];
  face?: number;
};
export const fabricationRoles = ["frame", "lock", "roller", "awning-hinge", "casement-hinge", "door-hinge", "bracket"] as const;
export type FabricationRole = typeof fabricationRoles[number];
export type RuleParameters = { frameDeduction: number; panelDeduction: number; glassDeduction: number; hardware: number };
export type Rule = {
  id: string; version: string; series: Series; types: PanelType[]; parameters: RuleParameters;
  source: string; status: "Demo" | "Inferred" | "Approved"; example: string;
};
export type Customer = { id: string; name: string; email: string; phone: string; address: string; notes: string };
export type Pricing = {
  contingency: number; fabrication: number; markup: number; discountMode: "fixed" | "percent";
  discount: number; chargeLabel: string; charge: number; tax: number; validity: number; terms: string;
  showLayouts?: boolean;
  policies: Record<Category, Policy>;
};
export type CuttingSettings = { kerf: number; startTrim: number; endTrim: number; reusable: number; glassTrim: number; glassAllowance: number; meshTrim: number; meshAllowance: number; kerfMode: "between" | "separate" };
export type Settings = {
  company: string; address: string; email: string; phone: string; logo?: string; currency: "symbol" | "code";
  unit: Unit; fraction: number; theme: "light" | "dark"; pricing: Pricing; cutting: CuttingSettings;
};
export type MaterialLine = {
  id: string; itemId: string; tag: string; materialId: string; category: Category; label: string; quantity: number;
  length?: number; width?: number; angle?: string; rule: string; explanation: string; cost: number; measured: number; billed: number;
};
export type Problem = { itemId?: string; tag?: string; category?: Category; code?: "pending-cutting-plan"; message: string };
export type Estimate = { lines: MaterialLine[]; problems: Problem[]; base: number; byItem: Record<string, number>; byCategory: Record<Category, number> };
export type CutPiece = { id: string; lineId: string; itemId: string; tag: string; length: number; angle?: string };
export type Bar = { id: string; materialId: string; material: string; stock: number; pieces: CutPiece[]; finished: number; loss: number; trims: number; remainder: number; reusable: boolean; cost: number };
export type Rectangle = CutPiece & { width: number; x: number; y: number; rotated: boolean };
export type CutStep = { axis: "x" | "y"; at: number; from: number; to: number };
export type Sheet = { id: string; materialId: string; material: string; category: "Glass" | "Mesh"; form: "sheet" | "roll"; length: number; width: number; placements: Rectangle[]; cuts: CutStep[]; used: number; purchased: number; cost: number; leftovers: { x: number; y: number; length: number; width: number }[] };
export type CuttingPlan = { fingerprint: string; scope: string[]; created: string; bars: Bar[]; sheets: Sheet[]; problems: Problem[] };
export type QuoteLine = { item: Item; base: number; suggested: number; unit: number; total: number };
export type QuoteTotals = { base: number; contingency: number; fabrication: number; markup: number; subtotal: number; discount: number; charge: number; taxable: number; tax: number; total: number; lines: QuoteLine[]; problems: Problem[] };
export type Quote = {
  id: string; number: string; revision: number; date: string; totals: QuoteTotals; customer: Customer | null;
  projectName: string; projectSite?: string; settings: Settings; pricing: Pricing; materials: Material[]; rules: Rule[];
};
export type Payment = { id: string; quoteId?: string; amount: number; date: string; method: string; reference: string; notes: string; voided?: string; voidReason?: string };
export type Project = {
  id: string; code: string; name: string; site?: string; customerId: string; status: Status; notes: string; created: string;
  updated: string; demo: boolean; archived?: boolean; items: Item[]; pricing: Pricing; materials: Material[];
  rules: Rule[]; plan?: CuttingPlan; quotes: Quote[]; acceptedQuoteId?: string; payments: Payment[];
};
export type Workspace = { version: 1; projects: Project[]; customers: Customer[]; materials: Material[]; rules: Rule[]; settings: Settings; activeProject: string };
export type WorkspacePatch = (current: Workspace) => Workspace;
export type ProjectPatch = (current: Project) => Project;
export const id = () => globalThis.crypto.randomUUID();
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format();
export const money = (cents: number, currency: Settings["currency"] = "symbol") =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", currencyDisplay: currency, minimumFractionDigits: 2 }).format(cents / 100);
export const number = (value: number, digits = 1) =>
  new Intl.NumberFormat("en-PH", { maximumFractionDigits: digits }).format(value);
export const makeCell = (type: PanelType = "Fixed", opening: Opening = "Both"): Cell => ({ id: id(), kind: "cell", type, opening });
export const makeItem = (tag: string): Item => ({
  id: id(), tag, location: "", description: "Fixed window", series: "Tubular", finish: "White",
  glass: "Clear 6 mm", width: 1200, height: 900, quantity: 1, scene: makeCell(),
});
