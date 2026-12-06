"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ListFilter, RefreshCw, SlidersHorizontal } from "lucide-react";
import { estimate as calculateEstimate, generatePlan, usesStock } from "../../domain/engine";
import { categories, money, number, type Category, type Estimate, type Policy, type Pricing, type Project } from "../../domain/model";
import { CuttingShortcut, DemoNotice, EmptyState, PrintButton, ProblemNotice, ReportElevations, ScopePicker, ViewHeading, briefDate, materialCutSize, selectedItems, type BusinessProps } from "./common";

const policyLabels: Record<Policy, string> = { actual: "Measured usage", rounded: "Rounded cut billing", stock: "Whole stock" };
const policyOptions: Record<Category, Policy[]> = {
  Aluminum: ["actual", "rounded", "stock"], Glass: ["actual", "rounded", "stock"], Hardware: ["actual"],
  Consumables: ["actual"], Mesh: ["actual", "rounded", "stock"],
};

function MaterialTotals({ result, pricing, currency, complete }: { result: Estimate; pricing: Pricing; currency: BusinessProps["settings"]["currency"]; complete: boolean }) {
  return <dl className="biz-summary biz-estimate-summary">
    {categories.map((category) => <div key={category}><dt>{category}</dt><dd>{money(result.byCategory[category] ?? 0, currency)}</dd>
      <small>{policyLabels[pricing.policies[category]]}</small></div>)}
    <div className="biz-summary-total"><dt>{complete ? "Material base" : "Calculated subtotal"}</dt><dd>{money(result.base, currency)}</dd>
      <small>{complete ? "Before selling adjustments" : "Review flagged inputs"}</small></div>
  </dl>;
}

export function EstimateView(props: BusinessProps) {
  const { project, settings, estimate, customer, onMaterials, onUpdate, onNotify, onCutting, readOnly, catalog } = props;
  const [scope, setScope] = useState<"project" | "selected">("project");
  const [category, setCategory] = useState<Category | "All">("All");
  const [showPolicies, setShowPolicies] = useState(false);
  const [showReprice, setShowReprice] = useState(false);
  const marked = selectedItems(props);
  const isSelected = scope === "selected" && marked.length > 0;
  const result = isSelected ? calculateEstimate(project, marked, settings.cutting) : estimate;
  const visibleLines = category === "All" ? result.lines : result.lines.filter((line) => line.category === category);
  const materialIndex = useMemo(() => new Map(project.materials.map((material) => [material.id, material])), [project.materials]);
  const materialsDiffer = catalog && JSON.stringify(catalog) !== JSON.stringify(project.materials);
  const formattedScope = isSelected ? marked.map((item) => item.tag).join(", ") : "Whole project";
  const comparison = useMemo(() => {
    if (!catalog || !showReprice) return null;
    const draft = { ...project, materials: catalog };
    function pricedSnapshot(source: Project) {
      const plan = usesStock(source) ? generatePlan(source, settings.cutting) : undefined;
      return calculateEstimate({ ...source, plan }, undefined, settings.cutting);
    }
    return { before: pricedSnapshot(project), after: pricedSnapshot(draft) };
  }, [catalog, project, settings.cutting, showReprice]);

  function reprice() {
    if (!catalog || !comparison || readOnly) return;
    onUpdate((current) => ({ ...current, materials: structuredClone(catalog) }));
    setShowReprice(false);
    onNotify("The draft now uses the current material catalog.");
  }

  return <section className="biz-view">
    <div className="biz-no-print">
      <ViewHeading title="Material estimate" caption="Physical cuts and billing quantities from the current opening schedule.">
        <button type="button" className="btn" onClick={() => setShowPolicies((shown) => !shown)} aria-expanded={showPolicies}><SlidersHorizontal size={16} /> Costing policies</button>
        <button type="button" className="btn" onClick={onMaterials}>Edit materials</button>
        <PrintButton label="Print material summary" disabled={!visibleLines.length || result.problems.length > 0} />
      </ViewHeading>
      {showPolicies && <section className="biz-panel biz-editor">
        <header><div><h3>Draft costing policies</h3><p className="muted">Choose how each category contributes to the material base.</p></div></header>
        <div className="form-grid biz-form-grid">
          {categories.map((key) => <label key={key} className="biz-field"><span>{key}</span>
            <select className="field" aria-label={key} disabled={readOnly} value={project.pricing.policies[key]} onChange={(event) => {
              const policy = event.target.value as Policy;
              onUpdate((current) => ({ ...current, pricing: { ...current.pricing, policies: { ...current.pricing.policies, [key]: policy } } }));
            }}>{policyOptions[key].map((policy) => <option key={policy} value={policy}>{policyLabels[policy]}</option>)}</select>
          </label>)}
        </div>
        {usesStock(project) && <div className="biz-inline-link"><span>Whole-stock costing uses a current cutting plan for this scope.</span><CuttingShortcut onCutting={onCutting} /></div>}
      </section>}
      {materialsDiffer && !readOnly && <section className="biz-panel biz-reprice">
        <div className="biz-panel-bar"><div><strong>Catalog prices changed</strong><p>The draft still uses its project price snapshot.</p></div>
          <button className="btn" type="button" aria-expanded={showReprice} onClick={() => setShowReprice((shown) => !shown)}><RefreshCw size={15} /> Reprice draft</button></div>
        {comparison && <div className="biz-reprice-review">
          <div className="biz-reprice-amounts"><span>Current material base <strong>{comparison.before.problems.length ? "Review inputs" : money(comparison.before.base, settings.currency)}</strong></span>
            <ArrowRight size={17} /><span>Current catalog <strong>{comparison.after.problems.length ? "Review inputs" : money(comparison.after.base, settings.currency)}</strong></span></div>
          <ProblemNotice problems={comparison.after.problems} label="The new price snapshot needs attention" />
          {usesStock(project) && <p className="muted">After applying the new snapshot, regenerate the stock plan before issuing a quote.</p>}
          <div className="biz-actions"><button className="btn" type="button" onClick={() => setShowReprice(false)}>Cancel</button>
            <button className="btn btn-primary" type="button" disabled={comparison.after.problems.length > 0} onClick={reprice}>Apply price snapshot</button></div>
        </div>}
      </section>}
      <div className="biz-toolbar">
        <ScopePicker value={isSelected ? "selected" : "project"} count={marked.length} onChange={setScope} />
        <label className="biz-scope"><ListFilter size={15} aria-hidden="true" /><span>Category</span>
          <select className="field" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
            <option value="All">All materials</option>{categories.map((key) => <option key={key}>{key}</option>)}
          </select>
        </label>
        <DemoNotice />
      </div>
    </div>
    <div className="biz-print">
      <header className="biz-print-only biz-report-heading">
        <h1>Internal material summary</h1>
        <p>{settings.company} · {project.code} · {project.name}</p>
        <p>{formattedScope} · {category === "All" ? "All materials" : category} · {briefDate(project.updated)}{customer ? ` · ${customer.name}` : ""}</p>
        {project.demo && <p>Sample project</p>}<DemoNotice />
      </header>
      <ProblemNotice problems={result.problems} />
      <ReportElevations items={isSelected ? marked : project.items} materials={project.materials} settings={settings} />
      <MaterialTotals result={result} pricing={project.pricing} currency={settings.currency} complete={!result.problems.length} />
      <div className="biz-panel">
        <div className="biz-panel-bar"><div><strong>Bill of materials</strong><small className="muted"> · {formattedScope}</small></div><span className="muted">{visibleLines.length} lines</span></div>
        {visibleLines.length ? <div className="table-scroll biz-table-scroll" role="region" aria-label="Bill of materials" tabIndex={0}>
          <table className="data-table biz-table">
            <thead><tr><th>Item</th><th>Material / part</th><th>Physical piece (mm)<br />Sheets W × H</th><th className="biz-num">Qty</th><th className="biz-num">Billed usage</th><th className="biz-num">Cost</th></tr></thead>
            <tbody>{visibleLines.map((line) => {
              const material = materialIndex.get(line.materialId);
              return <tr key={line.id}>
                <td><strong>{line.tag}</strong></td>
                <td><strong>{line.label}</strong><small>{material?.code ?? "Missing catalog entry"} · {line.category}</small>
                  <details className="biz-line-detail"><summary>Rule and basis</summary><p>{line.rule} · {line.explanation}</p><p>Measured usage {number(line.measured, 3)} {material?.unit}</p></details></td>
                <td className="biz-no-wrap">{materialCutSize(line)}{line.angle && <small>{line.angle}</small>}</td>
                <td className="biz-num">{number(line.quantity, 2)}</td>
                <td className="biz-num">
                  {project.pricing.policies[line.category] === "stock" ? "Stock allocation" : `${number(line.billed, 3)} ${material?.unit ?? ""}`}
                </td>
                <td className="biz-num">{money(line.cost, settings.currency)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <EmptyState title="No material lines in this scope"><p>Choose another category or check the item configuration.</p></EmptyState>}
      </div>
    </div>
  </section>;
}
