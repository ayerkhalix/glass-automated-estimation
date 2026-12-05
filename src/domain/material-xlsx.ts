import { read, utils, write, type CellObject } from "xlsx";
import { columns, validateMaterialTable } from "./material-csv";
import type { Material } from "./model";

export function readMaterialsWorkbook(bytes: ArrayBuffer) {
  const workbook = read(bytes, { type: "array", cellFormula: true, sheetStubs: true, sheets: 0, sheetRows: 3002 });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("The first worksheet is empty.");
  const range = utils.decode_range(sheet["!ref"]);
  if (range.e.c > 80) throw new Error("Import a worksheet with 80 columns or fewer.");
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    const value = cell as CellObject;
    if (value.f || value.F || value.t === "e") throw new Error(`Replace the formula or error in cell ${address} with a fixed value.`);
  }
  const source = utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "", blankrows: false });
  return validateMaterialTable(source.map((row) => row.map((value) => String(value))));
}

export function writeMaterialsWorkbook(materials: Material[]): ArrayBuffer {
  const rows = [Array.from(columns), ...materials.map((material) => columns.map((column) => {
    const value = material[column];
    return (column === "price" || column === "stockPrice") && typeof value === "number" ? value / 100 : Array.isArray(value) ? value.join("|") : value ?? "";
  }))];
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, utils.aoa_to_sheet(rows), "Materials");
  return write(workbook, { bookType: "xlsx", type: "array", compression: true }) as ArrayBuffer;
}
