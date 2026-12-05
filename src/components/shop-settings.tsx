"use client";

import { useState, type FormEvent } from "react";
import { Database, Download, FolderOpen, Save, Upload } from "lucide-react";
import { categories, id, type CuttingSettings, type Pricing, type Rule, type Settings, type Workspace, type WorkspacePatch } from "@/domain/model";
import { demoMaterials, demoRules } from "@/domain/catalog";
import { downloadText } from "@/domain/repository";
import { decodeWorkspace } from "@/domain/schema";
import { Dialog, Field, PageHeading } from "./ui";

const cuttingFields: [keyof Omit<CuttingSettings, "kerfMode">, string, number][] = [
  ["kerf", "Aluminum blade kerf (mm)", 1000], ["startTrim", "Start trim (mm)", 10000], ["endTrim", "End trim (mm)", 10000],
  ["reusable", "Reusable offcut threshold (mm)", 100000], ["glassTrim", "Glass edge trim (mm)", 10000], ["glassAllowance", "Glass separation allowance (mm)", 1000],
  ["meshTrim", "Mesh edge trim (mm)", 10000], ["meshAllowance", "Mesh separation allowance (mm)", 1000],
];

function SettingsForm({ workspace, onUpdate, onNotify, readOnly }: {
  workspace: Workspace; onUpdate: (patch: WorkspacePatch) => void; onNotify: (message: string) => void; readOnly: boolean;
}) {
  const settings = workspace.settings;
  const [logo, setLogo] = useState(settings.logo);
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const policies = Object.fromEntries(categories.map((category) => [category, value(category)])) as Pricing["policies"];
    const next: Settings = {
      ...settings, company: value("company"), address: value("address"), email: value("email"), phone: value("phone"), logo,
      currency: value("currency") as Settings["currency"], unit: value("unit") as Settings["unit"], fraction: Number(value("fraction")),
      theme: value("theme") as Settings["theme"], pricing: {
        ...settings.pricing, contingency: Number(value("contingency")), fabrication: Number(value("fabrication")), markup: Number(value("markup")),
        validity: Number(value("validity")), terms: value("terms"), policies,
      }, cutting: {
        ...settings.cutting, ...Object.fromEntries(cuttingFields.map(([key]) => [key, Number(value(key))])),
        kerfMode: value("kerfMode") as CuttingSettings["kerfMode"],
      },
    };
    try { decodeWorkspace({ ...workspace, settings: next }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Check the settings."); return; }
    onUpdate((current) => ({ ...current, settings: next }));
    setError("");
    onNotify("Shop settings saved.");
  }
  return <form className="settings-stack" onSubmit={submit}>
    <fieldset disabled={readOnly} className="section-surface settings-section">
      <div className="section-heading"><div><h2>Quotation header</h2><p>Company details for newly issued documents.</p></div></div>
      <div className="form-grid"><Field label="Company name"><input name="company" required defaultValue={settings.company}/></Field><Field label="Address"><input name="address" defaultValue={settings.address}/></Field>
        <Field label="Email"><input name="email" type="email" defaultValue={settings.email}/></Field><Field label="Phone"><input name="phone" type="tel" defaultValue={settings.phone}/></Field>
        <Field label="Quotation logo (PNG, JPEG, or WebP)"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          if (file.size > 300000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setError("Choose a PNG, JPEG, or WebP image under 300 KB."); return; }
          const reader = new FileReader();
          reader.onload = () => { setLogo(String(reader.result)); setError(""); };
          reader.onerror = () => setError("The logo could not be read.");
          reader.readAsDataURL(file);
        }}/></Field>
        {logo && <div className="logo-current"><span>Logo selected</span><button className="btn" type="button" onClick={() => setLogo(undefined)}>Remove logo</button></div>}
      </div>
    </fieldset>
    <fieldset disabled={readOnly} className="section-surface settings-section">
      <div className="section-heading"><div><h2>Display and measurement</h2><p>Physical dimensions are saved in millimeters and converted for display.</p></div></div>
      <div className="form-grid cols-three">
        <Field label="Theme"><select name="theme" defaultValue={settings.theme}><option value="light">Light</option><option value="dark">Dark</option></select></Field>
        <Field label="Measurement unit"><select name="unit" defaultValue={settings.unit}><option value="mm">Millimeters</option><option value="in">Decimal inches</option><option value="fraction">Fractional inches</option></select></Field>
        <Field label="Fractional precision"><select name="fraction" defaultValue={settings.fraction}>{[8, 16, 32, 64].map((value) => <option key={value} value={value}>1/{value} inch</option>)}</select></Field>
        <Field label="Currency display"><select name="currency" defaultValue={settings.currency}><option value="symbol">₱</option><option value="code">PHP</option></select></Field>
      </div>
    </fieldset>
    <fieldset disabled={readOnly} className="section-surface settings-section">
      <div className="section-heading"><div><h2>Project pricing defaults</h2><p>New projects start with these settings. Existing projects keep their pricing selections.</p></div></div>
      <div className="form-grid cols-three">
        <Field label="Contingency (%)"><input type="number" name="contingency" min="0" max="10000" step=".01" defaultValue={settings.pricing.contingency} required/></Field>
        <Field label="Fabrication (%)"><input type="number" name="fabrication" min="0" max="10000" step=".01" defaultValue={settings.pricing.fabrication} required/></Field>
        <Field label="Markup (%)"><input type="number" name="markup" min="0" max="10000" step=".01" defaultValue={settings.pricing.markup} required/></Field>
        <Field label="Validity (days)"><input type="number" name="validity" min="1" max="366" defaultValue={settings.pricing.validity} required/></Field>
        <Field label="Payment terms"><textarea name="terms" rows={2} defaultValue={settings.pricing.terms}/></Field>
      </div>
      <div className="form-grid cols-three settings-subgrid">{categories.map((category) => <Field key={category} label={`${category} costing`}><select name={category} defaultValue={settings.pricing.policies[category]}>
        <option value="actual">Actual measured usage</option>
        {["Aluminum", "Glass", "Mesh"].includes(category) && <option value="rounded">Rounded cut billing</option>}
        {["Aluminum", "Glass", "Mesh"].includes(category) && <option value="stock">Whole stock procurement</option>}
      </select></Field>)}</div>
    </fieldset>
    <fieldset disabled={readOnly} className="section-surface settings-section">
      <div className="section-heading"><div><h2>Cutting allowances</h2><p>Stock lengths, widths, prices, and rotation are edited on individual materials.</p></div></div>
      <div className="form-grid cols-three">
        {cuttingFields.map(([key, label, max]) => <Field key={key} label={label}><input type="number" name={key} min="0" max={max} step=".001" defaultValue={settings.cutting[key]} required/></Field>)}
        <Field label="Aluminum kerf convention"><select name="kerfMode" defaultValue={settings.cutting.kerfMode}><option value="separate">Separate each piece from the tail</option><option value="between">Between finished pieces</option></select></Field>
      </div>
    </fieldset>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {!readOnly && <div className="action-row"><button type="submit" className="btn btn-primary"><Save size={16}/>Save settings</button></div>}
  </form>;
}

function EditRule({ rule, onClose, onSave }: { rule: Rule; onClose: () => void; onSave: (rule: Rule) => void }) {
  const parameters = Object.entries(rule.parameters) as [keyof Rule["parameters"], number][];
  const names = { frameDeduction: "Frame deduction (mm)", panelDeduction: "Panel deduction (mm)", glassDeduction: "Glass / mesh deduction (mm)", hardware: "Hardware count" };
  return <Dialog title={`New ${rule.series} rule version`} onClose={onClose}><form className="dialog-form" onSubmit={(event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const updated = Object.fromEntries(parameters.map(([key]) => [key, Number(values.get(key))])) as Rule["parameters"];
    onSave({ ...rule, version: `shop-${id().slice(0, 8)}`, status: "Demo", parameters: updated, source: String(values.get("source")).trim(), example: String(values.get("example")).trim() });
  }}>
    <div className="form-grid">{parameters.map(([key, value]) => <Field label={names[key]} key={key}><input name={key} type="number" min="0" max={key === "hardware" ? 500 : 10000} step={key === "hardware" ? "1" : ".001"} defaultValue={value} required/></Field>)}</div>
    <Field label="Source or validation notes"><textarea name="source" rows={3} defaultValue={rule.source} required/></Field>
    <Field label="Representative example"><textarea name="example" rows={2} defaultValue={rule.example} required/></Field>
    <p className="muted">This version starts as a demo rule. Existing project snapshots keep their prior version.</p>
    <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary">Save rule version</button></div>
  </form></Dialog>;
}

export function ShopSettings({ workspace, mode, readOnly, onUpdate, onSample, onNotify }: {
  workspace: Workspace; mode: "demo" | "shop"; readOnly: boolean; onUpdate: (patch: WorkspacePatch) => void; onSample: (reset: boolean) => void; onNotify: (message: string) => void;
}) {
  const [rule, setRule] = useState<Rule>();
  const [pending, setPending] = useState<Workspace>();
  const [showReset, setShowReset] = useState(false);
  const [error, setError] = useState("");
  return <section>
    <PageHeading title="Shop settings" description="Set the shop identity, measurement display, pricing defaults, and fabrication inputs."/>
    <SettingsForm key={JSON.stringify(workspace.settings)} workspace={workspace} onUpdate={onUpdate} onNotify={onNotify} readOnly={readOnly}/>
    <div className="section-surface detail-panel">
      <div className="section-heading"><div><h2>Fabrication rule sets</h2><p>Rule provenance, parameters, and validation for supported configurations.</p></div></div>
      {workspace.rules.length ? <div className="rules-list">{workspace.rules.map((entry) => <details key={entry.id}>
        <summary><strong>{entry.series}</strong><span>{entry.types.join(", ")}</span><span className="pill">{entry.status} · {entry.version}</span></summary>
        <div className="rule-details"><p>{entry.source}</p><p>{entry.example}</p><p className="muted">Frame {entry.parameters.frameDeduction} mm · Panel {entry.parameters.panelDeduction} mm · Glass {entry.parameters.glassDeduction} mm · Hardware {entry.parameters.hardware}</p>
          {!readOnly && <button type="button" className="btn" onClick={() => setRule(entry)}>Create rule version</button>}</div>
      </details>)}</div> : <div className="detail-panel-copy">
        <p className="muted">The starter library contains sample supplier prices and illustrative rules. Confirm rules before fabrication.</p>
        {!readOnly && <button className="btn" type="button" onClick={() => {
          onUpdate((current) => ({ ...current, rules: structuredClone(demoRules), materials: current.materials.length ? current.materials : structuredClone(demoMaterials) }));
          onNotify("Starter rules are available for new projects.");
        }}>Install starter rule library</button>}
      </div>}
    </div>
    <div className="section-surface detail-panel">
      <div className="section-heading"><div><h2>Workspace data</h2><p>{mode === "demo" ? "Export a backup, open the sample project, or restore a saved workspace." : "Export a copy of the current shop workspace."}</p></div></div>
      <div className="data-actions action-row">
        <button type="button" className="btn" onClick={() => downloadText("manalo-glass-workspace.json", JSON.stringify(workspace, null, 2), "application/json")}><Download size={16}/>Export workspace JSON</button>
        {mode === "demo" && <>
          <label className="btn upload-button"><Upload size={16}/>Import workspace JSON<input className="sr-only" type="file" accept=".json,application/json" aria-label="Import workspace JSON" onChange={async (event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            if (!file) return;
            try {
              if (file.size > 5000000) throw new Error("Use a JSON export under 5 MB.");
              setPending(decodeWorkspace(JSON.parse(await file.text()))); setError("");
            } catch (cause) { setError(cause instanceof Error ? cause.message : "The workspace file could not be read."); }
            input.value = "";
          }}/></label>
          <button type="button" className="btn" onClick={() => onSample(false)}><FolderOpen size={16}/>Load sample project</button>
          <button type="button" className="btn" onClick={() => setShowReset(true)}><Database size={16}/>Reset sample projects</button>
        </>}
      </div>
      {error && <div className="notice notice-error shell-notice" role="alert">{error}</div>}
    </div>
    {rule && <EditRule rule={rule} onClose={() => setRule(undefined)} onSave={(updated) => {
      onUpdate((current) => ({ ...current, rules: current.rules.map((entry) => entry.id === updated.id ? updated : entry) }));
      setRule(undefined); onNotify("New rule version saved for new projects.");
    }}/>}
    {pending && <Dialog title="Restore workspace backup" onClose={() => setPending(undefined)}><div className="dialog-form">
      <p>This backup contains {pending.projects.length} projects and {pending.customers.length} customers. Restoring replaces this browser’s workspace. Export a backup first if you need the current version.</p>
      <div className="dialog-actions"><button type="button" className="btn" onClick={() => setPending(undefined)}>Cancel</button><button type="button" className="btn btn-primary" onClick={() => { onUpdate(() => pending); setPending(undefined); onNotify("Workspace restored from JSON."); }}>Restore workspace</button></div>
    </div></Dialog>}
    {showReset && <Dialog title="Reset seeded sample projects?" onClose={() => setShowReset(false)}><div className="dialog-form">
      <p>The three original sample projects will be restored from the demo data. Changes and payments in those sample projects will be replaced.</p>
      <div className="dialog-actions"><button type="button" className="btn" onClick={() => setShowReset(false)}>Cancel</button><button type="button" className="btn btn-primary" onClick={() => { setShowReset(false); onSample(true); }}>Reset seeded samples</button></div>
    </div></Dialog>}
  </section>;
}
