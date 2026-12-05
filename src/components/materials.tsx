"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Copy, Download, Package, Pencil, Plus, Search, Upload } from "lucide-react";
import { columns, defaultMapping, encodeMaterials, previewMaterialImport, readCsv, type Mapping } from "@/domain/material-csv";
import { categories, fabricationRoles, finishes, glassOptions, id, money, number, seriesOptions, type Category, type FabricationRole, type Material } from "@/domain/model";
import { downloadFile } from "@/domain/repository";
import { materialSchema } from "@/domain/schema";
import { parsePesos } from "@/domain/transactions";
import { Dialog, Field, PageHeading } from "./ui";

const units = ["ft", "sq ft", "pcs", "tube"];
const labels: Record<typeof columns[number], string> = {
  code: "Code", name: "Name", category: "Category", supplier: "Supplier", series: "Series", profile: "Profile",
  finish: "Finish / glass", thickness: "Thickness (mm)", unit: "Selling unit", price: "Unit price (PHP)",
  stockPrice: "Stock price (PHP)", stockLength: "Stock length (mm)", stockWidth: "Stock width (mm)", form: "Purchase form",
  rotation: "May rotate", active: "Active", roles: "Fabrication roles", face: "Visible frame face (mm)",
};
const roleLabels: Record<FabricationRole, string> = {
  frame: "Perimeter frame", lock: "Lock or handle", roller: "Sliding roller", "awning-hinge": "Awning hinge or stay",
  "casement-hinge": "Casement hinge", "door-hinge": "Door hinge", bracket: "Sash bracket",
};

function EditMaterial({ material, catalog, onClose, onSave }: { material: Material | Partial<Material>; catalog: Material[]; onClose: () => void; onSave: (material: Material) => void }) {
  const [error, setError] = useState("");
  const [category, setCategory] = useState(material.category ?? "Aluminum");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (key: string) => String(values.get(key) ?? "").trim();
    const optional = (key: string) => field(key) || undefined;
    const numeric = (key: string) => field(key) ? Number(field(key)) : undefined;
    if (catalog.some((entry) => entry.code.toUpperCase() === field("code").toUpperCase() && entry.id !== material.id)) {
      setError("That code belongs to another material."); return;
    }
    const roles = values.getAll("roles");
    const result = materialSchema.safeParse({
      id: material.id ?? id(), code: field("code"), name: field("name"), supplier: field("supplier"), category: field("category"), profile: optional("profile"),
      series: optional("series"), finish: optional("finish"), thickness: numeric("thickness"), unit: field("unit"),
      price: parsePesos(field("price")), stockPrice: field("stockPrice") ? parsePesos(field("stockPrice")) : undefined,
      stockLength: numeric("stockLength"), stockWidth: numeric("stockWidth"), form: optional("form"),
      rotation: values.has("rotation"), active: values.has("active"),
      roles: roles.length ? roles : undefined, face: category === "Aluminum" ? numeric("face") : undefined,
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      setError(`${labels[issue.path[0] as keyof typeof labels] ?? "Material"} · ${issue.message}`);
      return;
    }
    onSave(result.data);
  }
  const input = (key: keyof Material) => <input name={key} defaultValue={String(material[key] ?? "")} required={key === "code" || key === "name"} maxLength={150}/>;
  const dim = (key: "stockLength" | "stockWidth" | "thickness") => <input name={key} type="number" min="0.001" step="0.001" defaultValue={material[key]}/>;
  const price = (key: "price" | "stockPrice") => <input required={key === "price"} name={key} type="number" min="0" step="0.01" defaultValue={material[key] === undefined ? "" : (material[key] / 100).toFixed(2)}/>;
  return <Dialog title={material.id ? "Edit material" : "Add material"} onClose={onClose}><form className="dialog-form" onSubmit={submit}>
    <div className="form-grid"><Field label={labels.code}>{input("code")}</Field><Field label={labels.name}>{input("name")}</Field></div>
    <div className="form-grid"><Field label={labels.category}><select name="category" value={category} onChange={(event) => setCategory(event.currentTarget.value as Category)}>{categories.map((value) => <option key={value}>{value}</option>)}</select></Field><Field label={labels.supplier}>{input("supplier")}</Field></div>
    <div className="form-grid cols-three"><Field label={labels.series}><select name="series" defaultValue={material.series ?? ""}><option value="">General</option>{seriesOptions.map((value) => <option key={value}>{value}</option>)}</select></Field>
      <Field label={labels.profile}>{input("profile")}</Field><Field label={labels.finish}><select name="finish" defaultValue={material.finish ?? ""}><option value="">Any</option>{[...finishes, ...glassOptions].map((value) => <option key={value}>{value}</option>)}</select></Field>
    </div>
    <div className="form-grid cols-three"><Field label={labels.unit}><select name="unit" defaultValue={material.unit ?? "ft"}>{units.map((value) => <option key={value}>{value}</option>)}</select></Field><Field label={labels.price}>{price("price")}</Field><Field label={labels.thickness}>{dim("thickness")}</Field></div>
    <div className="form-grid"><Field label={labels.form}><select name="form" defaultValue={material.form ?? ""}><option value="">Per selling unit</option><option value="bar">Bar</option><option value="sheet">Sheet</option><option value="roll">Roll</option></select></Field><Field label={labels.stockPrice}>{price("stockPrice")}</Field></div>
    <div className="form-grid"><Field label={labels.stockLength}>{dim("stockLength")}</Field><Field label={labels.stockWidth}>{dim("stockWidth")}</Field></div>
    <div className="action-row"><label className="check"><input type="checkbox" name="active" defaultChecked={material.active ?? true}/>Active material</label><label className="check"><input type="checkbox" name="rotation" defaultChecked={material.rotation ?? false}/>May rotate in cutting plan</label></div>
    {(category === "Aluminum" || category === "Hardware") && <details>
      <summary>Fabrication compatibility</summary>
      <div className="form-grid csv-mapping">
        {fabricationRoles.filter((role) => category === "Aluminum" ? role === "frame" : role !== "frame").map((role) =>
          <label key={role} className="check"><input type="checkbox" name="roles" value={role} defaultChecked={material.roles?.includes(role)}/>{roleLabels[role]}</label>)}
        {category === "Aluminum" && <Field label={labels.face}><input type="number" name="face" min="5" max="150" step=".001" defaultValue={material.face}/></Field>}
      </div>
    </details>}
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">Save material</button></div>
  </form></Dialog>;
}

function ImportMaterials({ materials, onClose, onSave }: { materials: Material[]; onClose: () => void; onSave: (materials: Material[]) => void }) {
  const [source, setSource] = useState<ReturnType<typeof readCsv>>();
  const [mapping, setMapping] = useState<Mapping>({});
  const [mode, setMode] = useState<"create" | "update">("create");
  const [error, setError] = useState("");
  const preview = useMemo(() => source ? previewMaterialImport(source, mapping, materials, mode) : [], [source, mapping, materials, mode]);
  const invalid = preview.filter((row) => row.error).length;
  return <Dialog title="Import materials" onClose={onClose}><div className="dialog-form">
    <Field label="CSV or XLSX file"><input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        if (file.size > 2000000) throw new Error("Use a CSV or XLSX file smaller than 2 MB.");
        const data = file.name.toLowerCase().endsWith(".xlsx")
          ? (await import("@/domain/material-xlsx")).readMaterialsWorkbook(await file.arrayBuffer())
          : readCsv(await file.text());
        setSource(data); setMapping(defaultMapping(data.headers)); setError("");
      } catch (cause) { setSource(undefined); setError(cause instanceof Error ? cause.message : "The file could not be opened."); }
    }}/></Field>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {source && <>
      <Field label="Import behavior"><select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="create">Create new materials</option><option value="update">Update existing materials by code</option></select></Field>
      <details open={!mapping.code}><summary>Map file columns</summary><div className="form-grid csv-mapping">{columns.map((column) => <Field key={column} label={labels[column]}>
        <select value={mapping[column] ?? ""} onChange={(event) => setMapping({ ...mapping, [column]: event.target.value })}><option value="">Skip column</option>{source.headers.map((header) => <option key={header}>{header}</option>)}</select></Field>)}</div></details>
      <p className="muted">{preview.length} rows · {invalid} with errors. File prices use pesos.</p>
      <div className="table-scroll import-preview"><table className="data-table"><thead><tr><th>Row</th><th>Code</th><th>Name</th><th>Result</th></tr></thead>
        <tbody>{preview.map((row) => <tr key={row.row}><td>{row.row}</td><td>{row.code || "—"}</td><td>{row.name || "—"}</td><td>{row.error ?? (mode === "create" ? "Create" : "Update")}</td></tr>)}</tbody></table></div>
    </>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn btn-primary" disabled={invalid > 0 || !preview.length} onClick={() => {
      const changes = preview.flatMap((row) => row.material ? [row.material] : []);
      const ids = new Set(changes.map((material) => material.id));
      onSave([...materials.filter((material) => !ids.has(material.id)), ...changes]);
    }}>Import {preview.length || ""} {preview.length === 1 ? "material" : "materials"}</button></div>
  </div></Dialog>;
}

export function Materials({ materials, currency, onChange, onReturn, onNotify, readOnly }: {
  materials: Material[]; currency: "symbol" | "code"; onChange: (materials: Material[]) => void; onReturn?: () => void; onNotify: (message: string) => void; readOnly: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");
  const [series, setSeries] = useState("");
  const [editing, setEditing] = useState<Partial<Material>>();
  const [importing, setImporting] = useState(false);
  const rows = materials.filter((material) => (category === "All" || material.category === category) &&
    (!series || material.series === series) &&
    [material.code, material.name, material.finish, material.supplier, material.profile].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase())));
  function save(material: Material) {
    onChange(materials.some((entry) => entry.id === material.id) ? materials.map((entry) => entry.id === material.id ? material : entry) : [...materials, material]);
    setEditing(undefined);
    onNotify("Catalog saved. Reprice a draft to apply the new price.");
  }
  return <section>
    {onReturn && <button type="button" className="text-button return-link" onClick={onReturn}><ArrowLeft size={15}/>Back to project estimate</button>}
    <PageHeading title="Materials" description="Profiles, glass, hardware, consumables, and mesh. Project drafts use a saved price snapshot.">
      <button type="button" className="btn" onClick={() => downloadFile("manalo-glass-materials.csv", encodeMaterials(rows), "text/csv;charset=utf-8")}><Download size={16}/>Export CSV</button>
      <button type="button" className="btn" onClick={async () => {
        try {
          const { writeMaterialsWorkbook } = await import("@/domain/material-xlsx");
          downloadFile("manalo-glass-materials.xlsx", writeMaterialsWorkbook(rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        } catch { onNotify("The workbook could not be exported."); }
      }}><Download size={16}/>Export XLSX</button>
      {!readOnly && <><button type="button" className="btn" onClick={() => setImporting(true)}><Upload size={16}/>Import materials</button><button type="button" className="btn btn-primary" onClick={() => setEditing({})}><Plus size={16}/>Add material</button></>}
    </PageHeading>
    <div className="section-surface">
      <div className="list-toolbar">
        <label className="search"><Search size={16}/><input aria-label="Search materials" placeholder="Search name, code, or finish" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
        <select aria-label="Filter material category" value={category} onChange={(event) => setCategory(event.target.value as typeof category)}><option value="All">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filter material series" value={series} onChange={(event) => setSeries(event.target.value)}><option value="">All series</option>{seriesOptions.map((value) => <option key={value}>{value}</option>)}</select>
        <span className="muted result-count">{rows.length} {rows.length === 1 ? "material" : "materials"}</span>
      </div>
      {rows.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Material</th><th>Category</th><th>Finish</th><th>Stock size</th><th>Unit price</th><th>Stock price</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map((entry) => <tr key={entry.id}><td><strong>{entry.name}</strong><small>{entry.code}{entry.supplier && ` · ${entry.supplier}`}{!entry.active && " · Inactive"}</small></td>
          <td>{entry.category}</td><td>{entry.finish ?? "—"}</td><td>{entry.stockLength ? `${number(entry.stockLength)}${entry.stockWidth ? ` × ${number(entry.stockWidth)}` : ""} mm` : "—"}</td>
          <td>{money(entry.price, currency)} <span className="muted">/ {entry.unit}</span></td><td>{entry.stockPrice === undefined ? "—" : money(entry.stockPrice, currency)}</td>
          <td><div className="table-actions">{!readOnly && <><button type="button" aria-label={`Edit ${entry.code}`} className="btn btn-ghost icon-btn" onClick={() => setEditing(entry)}><Pencil size={16}/></button>
            <button type="button" aria-label={`Duplicate ${entry.code}`} className="btn btn-ghost icon-btn" onClick={() => setEditing({ ...entry, id: undefined, code: `${entry.code}-COPY` })}><Copy size={16}/></button></>}</div></td></tr>)}</tbody></table></div>
        : <div className="empty-state"><Package size={28}/><h2>No matching materials</h2><p>Adjust the search or add a material to your catalog.</p></div>}
    </div>
    {editing && <EditMaterial material={editing} catalog={materials} onClose={() => setEditing(undefined)} onSave={save}/>}
    {importing && <ImportMaterials materials={materials} onClose={() => setImporting(false)} onSave={(updated) => { onChange(updated); setImporting(false); onNotify("Materials imported."); }}/>}
  </section>;
}
