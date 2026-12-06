import { z } from "zod";
import { categories, cornerConnections, fabricationRoles, finishes, glassOptions, panelTypes, seriesOptions, statuses, type Scene } from "./model";

const text = z.string().max(8000);
const uid = z.string().min(1).max(160);
const iso = z.string().min(10).max(35);
const nonnegative = z.number().min(0).max(1e12);
const length = z.number().positive().max(100000);
const cents = nonnegative.int();
const optionalLength = length.optional();
const profile = z.enum(seriesOptions);
const glass = z.enum(glassOptions);
const finish = z.enum(finishes);
const price = z.object({
  contingency: nonnegative.max(10000), fabrication: nonnegative.max(10000), markup: nonnegative.max(10000),
  discountMode: z.enum(["fixed", "percent"]), discount: nonnegative, chargeLabel: text, charge: cents,
  tax: nonnegative.max(100), validity: z.number().int().min(1).max(366), terms: text, showLayouts: z.boolean().optional(),
  policies: z.record(z.enum(categories), z.enum(["actual", "rounded", "stock"])),
}).refine((value) => value.discountMode === "percent" ? value.discount <= 100 : Number.isInteger(value.discount), "Invalid discount amount");

const cutting = z.object({
  kerf: nonnegative.max(1000), startTrim: nonnegative.max(10000), endTrim: nonnegative.max(10000), reusable: nonnegative.max(100000),
  glassTrim: nonnegative.max(10000), glassAllowance: nonnegative.max(1000), meshTrim: nonnegative.max(10000),
  meshAllowance: nonnegative.max(1000), kerfMode: z.enum(["between", "separate"]),
});

const settings = z.object({
  company: text, address: text, email: text, phone: text,
  logo: z.string().max(420000).regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/).optional(),
  currency: z.enum(["symbol", "code"]), unit: z.enum(["mm", "in", "fraction"]), fraction: z.union([z.literal(8), z.literal(16), z.literal(32), z.literal(64)]),
  theme: z.enum(["light", "dark"]), pricing: price, cutting,
});

const frame = z.object({ profile: uid.optional(), corner: z.enum(cornerConnections).optional() });
const panelOptions = z.object({
  tracks: z.union([z.literal(2), z.literal(3)]).optional(),
  arrangement: uid.optional(), lock: uid.optional(), roller: uid.optional(), hinge: uid.optional(),
  bracket: uid.optional(), screen: uid.optional(),
});

const cell = z.object({
  id: uid, kind: z.literal("cell"), type: z.enum(panelTypes), opening: z.enum(["Left", "Right", "Both", "Top"]),
  series: profile.optional(), finish: finish.optional(), glass: glass.optional(),
  decorative: z.number().int().min(0).max(20).optional(), panels: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(), mesh: uid.optional(),
  frenchGrid: z.object({ columns: z.number().int().min(1).max(9), rows: z.number().int().min(1).max(9) }).optional(),
  referenceGrid: z.object({ columns: z.number().int().min(1).max(5), rows: z.number().int().min(1).max(5) }).optional(),
  frame: frame.optional(), options: panelOptions.optional(), fabricationHold: text.optional(),
});

function sceneAtDepth(depth: number): z.ZodType<Scene> {
  if (depth === 0) return cell;
  return z.union([cell, z.object({
    id: uid, kind: z.literal("split"), axis: z.enum(["vertical", "horizontal"]), ratio: z.number().gt(0).lt(1),
    first: z.lazy(() => sceneAtDepth(depth - 1)), second: z.lazy(() => sceneAtDepth(depth - 1)),
  })]);
}

const item = z.object({
  id: uid, tag: text, location: text, description: text, series: profile, finish, glass,
  width: length, height: length, quantity: z.number().int().min(1).max(500),
  scene: sceneAtDepth(10), offered: cents.optional(), offeredTotal: cents.optional(), ruleVersion: uid.optional(), frame: frame.optional(), fabricationHold: text.optional(),
  referenceGlass: z.literal("Reflective Clear 6 mm").optional(),
});

export const materialSchema = z.object({
  id: uid, code: uid, name: uid, category: z.enum(categories), supplier: text, series: profile.optional(),
  profile: text.optional(), finish: z.union([finish, glass]).optional(), thickness: optionalLength,
  unit: z.enum(["ft", "sq ft", "pcs", "tube"]), price: cents, stockPrice: cents.optional(),
  stockLength: optionalLength, stockWidth: optionalLength, active: z.boolean(),
  form: z.enum(["bar", "sheet", "roll"]).optional(), rotation: z.boolean().optional(),
  roles: z.array(z.enum(fabricationRoles)).max(fabricationRoles.length).optional(), face: z.number().min(1).max(200).optional(),
}).superRefine((value, ctx) => {
  if (value.form && !value.stockLength) ctx.addIssue({ code: "custom", path: ["stockLength"], message: "Enter a positive stock length." });
  if ((value.form === "sheet" || value.form === "roll") && !value.stockWidth) {
    ctx.addIssue({ code: "custom", path: ["stockWidth"], message: "Enter a positive stock width." });
  }
});

const rule = z.object({
  id: uid, version: uid, series: profile, types: z.array(z.enum(panelTypes)).min(1),
  parameters: z.object({ frameDeduction: nonnegative, panelDeduction: nonnegative, glassDeduction: nonnegative, hardware: nonnegative.int() }),
  source: text, status: z.enum(["Demo", "Inferred", "Approved"]), example: text,
});
const customer = z.object({ id: uid, name: uid, email: text, phone: text, address: text, notes: text });
const problem = z.object({ itemId: uid.optional(), tag: text.optional(), category: z.enum(categories).optional(), code: z.literal("pending-cutting-plan").optional(), message: text });
const cutPiece = z.object({ id: uid, lineId: uid, itemId: uid, tag: text, length, angle: text.optional() });
const bar = z.object({
  id: uid, materialId: uid, material: text, stock: length, pieces: z.array(cutPiece), finished: nonnegative,
  loss: nonnegative, trims: nonnegative, remainder: nonnegative, reusable: z.boolean(), cost: cents,
});
const leftover = z.object({ x: nonnegative, y: nonnegative, length: nonnegative, width: nonnegative });
const sheet = z.object({
  id: uid, materialId: uid, material: text, category: z.enum(["Glass", "Mesh"]), form: z.enum(["sheet", "roll"]), length, width: length,
  placements: z.array(cutPiece.extend({ width: length, x: nonnegative, y: nonnegative, rotated: z.boolean() })),
  cuts: z.array(z.object({ axis: z.enum(["x", "y"]), at: nonnegative, from: nonnegative, to: nonnegative })),
  used: nonnegative, purchased: nonnegative, cost: cents, leftovers: z.array(leftover),
});
const plan = z.object({
  fingerprint: z.string().min(1).max(2000000), scope: z.array(uid), created: iso, bars: z.array(bar), sheets: z.array(sheet), problems: z.array(problem),
});
const totals = z.object({
  base: cents, contingency: cents, fabrication: cents, markup: cents, subtotal: cents, discount: cents, charge: cents, taxable: cents, tax: cents, total: cents,
  lines: z.array(z.object({ item, base: cents, suggested: cents, unit: cents, total: cents })), problems: z.array(problem),
});
const quote = z.object({
  id: uid, number: uid, revision: z.number().int().positive(), date: iso, totals, customer: customer.nullable(),
  projectName: text, projectSite: text.optional(), settings, pricing: price, materials: z.array(materialSchema), rules: z.array(rule),
});
const payment = z.object({
  id: uid, quoteId: uid.optional(), amount: cents.positive(), date: iso, method: text,
  reference: text, notes: text, voided: iso.optional(), voidReason: text.optional(),
});
const project = z.object({
  id: uid, code: uid, name: uid, site: text.optional(), customerId: text, status: z.enum(statuses), notes: text, created: iso, updated: iso, demo: z.boolean(),
  archived: z.boolean().optional(), items: z.array(item).max(500), pricing: price, materials: z.array(materialSchema), rules: z.array(rule),
  plan: plan.optional(), quotes: z.array(quote), acceptedQuoteId: uid.optional(), payments: z.array(payment),
});

const unique = (values: { id: string }[]) => new Set(values.map((value) => value.id)).size === values.length;
export const workspaceSchema = z.object({
  version: z.literal(1), projects: z.array(project).max(1000), customers: z.array(customer).max(5000),
  materials: z.array(materialSchema).max(10000), rules: z.array(rule), settings, activeProject: text,
}).superRefine((workspace, ctx) => {
  if (![workspace.projects, workspace.customers, workspace.materials, workspace.rules].every(unique)) {
    ctx.addIssue({ code: "custom", message: "The workspace has duplicate record IDs." });
  }
  for (const project of workspace.projects) {
    if (![project.items, project.quotes, project.payments, project.materials, project.rules].every(unique)) {
      ctx.addIssue({ code: "custom", message: `Project ${project.code} has duplicate record IDs.` });
    }
    if (project.customerId && !workspace.customers.some((customer) => customer.id === project.customerId)) {
      ctx.addIssue({ code: "custom", message: `Project ${project.code} references a missing customer.` });
    }
    if (project.acceptedQuoteId && !project.quotes.some((quote) => quote.id === project.acceptedQuoteId)) {
      ctx.addIssue({ code: "custom", message: `Project ${project.code} references a missing accepted quotation.` });
    }
    if (project.payments.some((entry) => entry.quoteId && !project.quotes.some((quote) => quote.id === entry.quoteId))) {
      ctx.addIssue({ code: "custom", message: `Project ${project.code} has a payment linked to a missing quotation.` });
    }
  }
});

export function decodeWorkspace(raw: unknown) {
  const result = workspaceSchema.safeParse(raw);
  if (!result.success) throw new Error(result.error.issues[0]?.message || "This workspace file could not be read.");
  return result.data;
}
