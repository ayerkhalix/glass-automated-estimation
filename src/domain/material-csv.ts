import { id, type Material } from "./model";
import { materialSchema } from "./schema";
import { parsePesos } from "./transactions";

export const columns = ["code", "name", "category", "supplier", "series", "profile", "finish", "thickness", "unit", "price", "stockPrice", "stockLength", "stockWidth", "form", "rotation", "active", "roles", "face"] as const;
type Column = typeof columns[number];
export type Mapping = Partial<Record<Column, string>>;
type ImportRow = { row: number; code: string; name: string; error: string; material?: never }
  | { row: number; code: string; name: string; material: Material; error?: never };
export type TabularMaterials = { headers: string[]; rows: string[][] };

export function encodeMaterials(materials: Material[]) {
  const quote = (value: unknown) => {
    const content = String(value ?? "");
    const safe = /^\s*[=+@-]/.test(content) ? `'${content}` : content;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return "\ufeff" + [
    columns.join(","),
    ...materials.map((material) => columns.map((column) => {
      const value = material[column];
      return quote((column === "price" || column === "stockPrice") && typeof value === "number" ? (value / 100).toFixed(2) : Array.isArray(value) ? value.join("|") : value);
    }).join(",")),
  ].join("\r\n");
}

export function readCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  const data = text.replace(/^\ufeff/, "");
  const finishField = () => { row.push(field); field = ""; closed = false; };
  const finishRow = () => { finishField(); if (row.some((part) => part.trim())) rows.push(row); row = []; };
  for (let index = 0; index < data.length; index += 1) {
    const char = data[index];
    if (quoted) {
      if (char === '"' && data[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
    } else if (char === ",") finishField();
    else if (char === "\r" || char === "\n") {
      finishRow();
      if (char === "\r" && data[index + 1] === "\n") index += 1;
    } else if (char === '"' && field === "" && !closed) quoted = true;
    else if (char === '"' || closed) throw new Error("Unexpected text after a quoted CSV field.");
    else field += char;
  }
  if (quoted) throw new Error("A quoted CSV field is incomplete.");
  finishRow();
  return validateMaterialTable(rows);
}

export function validateMaterialTable([head, ...rows]: string[][]): TabularMaterials {
  const headers = head?.map((column) => column.trim()) ?? [];
  if (!headers.length || !rows.length) throw new Error("The CSV needs a header and at least one material row.");
  if (headers.some((header) => !header) || new Set(headers).size !== headers.length) throw new Error("CSV column headings must be unique and nonempty.");
  if (rows.length > 3000) throw new Error("Import a CSV with 3,000 materials or fewer.");
  const wrong = rows.findIndex((values) => values.length !== headers.length);
  if (wrong >= 0) throw new Error(`Data row ${wrong + 1} has ${rows[wrong].length} fields. Expected ${headers.length}.`);
  return { headers, rows };
}

export function defaultMapping(headers: string[]): Mapping {
  const normalize = (value: string) => value.toLowerCase().replaceAll(/[^a-z]/g, "");
  return Object.fromEntries(columns.map((column) => [column, headers.find((header) => normalize(column) === normalize(header))]).filter(([, header]) => header));
}

export function previewMaterialImport(csv: TabularMaterials, mapping: Mapping, catalog: Material[], mode: "create" | "update"): ImportRow[] {
  const codes = new Set<string>();
  return csv.rows.map((row, index) => {
    const values = Object.fromEntries(columns.map((column) => [column, row[csv.headers.indexOf(mapping[column] ?? "")]?.trim() ?? ""]));
    const code = values.code.toUpperCase();
    const known = catalog.find((material) => material.code.toUpperCase() === code);
    const error = (message: string) => ({ row: index + 1, code, name: values.name || known?.name || "", error: message } as const);
    if (!code) return error("Map a material code and fill it in.");
    if (codes.has(code)) return error("Repeated code in this CSV.");
    codes.add(code);
    if (mode === "create" && known) return error("This code already exists. Use Update mode.");
    if (mode === "update" && !known) return error("This code was not found in the catalog.");
    const candidate: Record<string, unknown> = { id: known?.id ?? id(), active: true, supplier: "", ...known };
    for (const key of columns) {
      const value = values[key];
      if (!value) continue;
      if (key === "price" || key === "stockPrice") {
        const amount = parsePesos(value);
        if (amount === null) return error(`Enter a nonnegative peso amount for ${key} with at most two decimal places.`);
        candidate[key] = amount;
      } else if (key === "stockLength" || key === "stockWidth" || key === "thickness" || key === "face") {
        if (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) <= 0) return error(`Enter a positive number for ${key}.`);
        candidate[key] = Number(value);
      } else if (key === "roles") {
        candidate[key] = value.split("|").map((role) => role.trim());
      } else if (key === "active" || key === "rotation") {
        if (!["true", "false", "1", "0"].includes(value.toLowerCase())) return error(`Use true or false for ${key}.`);
        candidate[key] = ["true", "1"].includes(value.toLowerCase());
      } else candidate[key] = key === "code" && known ? known.code : value;
    }
    const material = materialSchema.safeParse(candidate);
    if (!material.success) {
      const issue = material.error.issues[0];
      return error(`${issue.path.join(".") || "Material"}: ${issue.message}`);
    }
    return { row: index + 1, code: material.data.code, name: material.data.name, material: material.data } as const;
  });
}
