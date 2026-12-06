"use client";

import { ChevronDown, ListChecks, TriangleAlert } from "lucide-react";
import { useState, type Ref } from "react";
import { usesExtendedFabrication } from "../../domain/fabrication-options";
import { money, number, type Category, type Estimate, type Item, type Material, type MaterialLine, type Policy, type Project, type Settings } from "../../domain/model";
import { halfUp, priceBreakdown, validCents } from "../../domain/pricing";
import styles from "./takeoff.module.css";

type TakeoffProps = {
  project: Project;
  item: Item;
  settings: Settings;
  estimate: Estimate;
  selectedCellId?: string;
  detailsRef?: Ref<HTMLDetailsElement>;
  selling?: number;
  calculatedSet?: number;
};
type View = "cuts" | "prices";

const basis: Record<Policy, string> = {
  actual: "Measured usage",
  rounded: "Rounded cut billing",
  stock: "Whole-stock allocation",
};
const categoryOrder: Category[] = ["Aluminum", "Glass", "Mesh", "Hardware", "Consumables"];

function dimension(line: MaterialLine) {
  if (line.length === undefined) return "—";
  if (line.width !== undefined) return `${number(line.width, 3)} × ${number(line.length, 3)}`;
  return number(line.length, 3);
}

function MaterialPart({ line, material }: { line: MaterialLine; material?: Material }) {
  return <div className={styles.part}>
    <strong>{line.label}</strong>
    <span title={line.materialId}>{material?.code ?? line.materialId}</span>
  </div>;
}

function takeoffIssues(estimate: Estimate, item: Item, lines: MaterialLine[]) {
  const relevantCategories = new Set(lines.map((line) => line.category));
  return estimate.problems.filter((problem) => problem.itemId === item.id
    || (!problem.itemId && (!problem.category || relevantCategories.has(problem.category))));
}

export function DesignerTakeoff({ project, item, settings, estimate, selectedCellId, detailsRef, selling, calculatedSet }: TakeoffProps) {
  const [view, setView] = useState<View>("cuts");
  const lines = estimate.lines.filter((line) => line.itemId === item.id);
  const materials = new Map(project.materials.map((material) => [material.id, material]));
  const problems = takeoffIssues(estimate, item, lines);
  const unpricedCategories = new Set(problems.filter((problem) => !problem.itemId).map((problem) => problem.category));
  const usedRules = new Set(lines.map((line) => line.rule));
  const demo = usesExtendedFabrication(item) || project.rules.some((rule) => usedRules.has(`${rule.id}@${rule.version}`) && rule.status !== "Approved");
  const total = estimate.byItem[item.id] ?? 0;
  const validTotal = lines.length > 0 && problems.length === 0;
  const partial = !validTotal && total > 0;
  const totalLabel = partial ? "Partial materials" : "Item materials";
  const formatMoney = (amount: number) => money(amount, settings.currency);
  const selectedPrefix = selectedCellId ? `${item.id}:${selectedCellId}.` : null;
  const selectedRows = Boolean(selectedPrefix && lines.some((line) => line.id.startsWith(selectedPrefix)));
  const projectPolicies = project.pricing.policies;
  const readyAverage = validTotal && item.quantity > 0;
  const rows = view === "cuts" ? 4 : 5;
  const label = view === "cuts" ? "Fabricator cut list" : "Materials and pricing";
  const charges = priceBreakdown(total, project.pricing);

  return <details className={styles.takeoff} ref={detailsRef}>
    <summary className={styles.summary} aria-label="Live takeoff">
      <ListChecks size={18} className={styles.summaryIcon} aria-hidden="true" />
      <span className={styles.summaryTitle}><strong>Live takeoff</strong><small>{item.tag} · Qty {item.quantity}</small></span>
      <span className={styles.summaryTotal}><small>{totalLabel}</small><strong>{validTotal || partial ? formatMoney(total) : "Unavailable"}</strong></span>
      <ChevronDown size={17} className={styles.chevron} aria-hidden="true" />
    </summary>
    <section className={styles.details} aria-label={`Live takeoff for ${item.tag}`}>
      <div className={styles.controls}>
        <div className={styles.switcher} role="group" aria-label="Takeoff view">
          <button type="button" aria-pressed={view === "cuts"} onClick={() => setView("cuts")}>Fabricator cut list</button>
          <button type="button" aria-pressed={view === "prices"} onClick={() => setView("prices")}>Materials and pricing</button>
        </div>
        <span className={styles.controlNote}>{view === "cuts" ? "Sheets shown W × H" : "Project material prices"}</span>
      </div>
      {problems.length > 0 && <div className={styles.warning} role="status">
        <TriangleAlert size={15} aria-hidden="true" />
        <div><strong>{lines.length ? "Takeoff incomplete" : "Takeoff unavailable"}</strong>
          <ul>{[...new Set(problems.map((problem) => problem.message))].map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      </div>}
      {lines.length ? <>
        {view === "prices" && validTotal && <div className={styles.markup}>
          <dl aria-label="Item pricing breakdown">
            <div><dt>Material base</dt><dd>{formatMoney(charges.base)}</dd></div>
            <div><dt>Contingency · {project.pricing.contingency}%</dt><dd>{formatMoney(charges.contingency)}</dd></div>
            <div><dt>Fabrication · {project.pricing.fabrication}%</dt><dd>{formatMoney(charges.fabrication)}</dd></div>
            <div><dt>Markup · {project.pricing.markup}%</dt><dd>{formatMoney(charges.markup)}</dd></div>
            {calculatedSet !== undefined && <div><dt>Calculated per set</dt><dd>{formatMoney(calculatedSet)}</dd></div>}
            {selling !== undefined && <div><dt>Estimated item total</dt><dd>{formatMoney(selling)}</dd></div>}
          </dl>
          <p>Charges use project rates. The item total uses {item.offeredTotal !== undefined ? "the offered line total" : item.offered !== undefined ? "the offered unit price" : "the quotation’s unit rounding"}.</p>
        </div>}
        <div className={styles.tableScroll} role="region" aria-label={`${label} rows`} tabIndex={0}>
          <table className={`${styles.table} ${view === "prices" ? styles.priceTable : ""}`} aria-label={label}>
            <thead><tr>{view === "cuts" ? <>
              <th scope="col">Part / SKU</th><th className={styles.numeric} scope="col">Cut size (mm)</th>
              <th className={styles.numeric} scope="col">Angle</th><th className={styles.numeric} scope="col">Total qty</th>
            </> : <>
              <th scope="col">Part / SKU</th><th className={styles.numeric} scope="col">Billed / piece</th>
              <th className={styles.numeric} scope="col">Total qty</th><th className={styles.numeric} scope="col">Unit rate</th>
              <th className={styles.numeric} scope="col">Line cost</th>
            </>}</tr></thead>
            {categoryOrder.map((category) => {
              const categoryLines = lines.filter((line) => line.category === category);
              if (!categoryLines.length) return null;
              const policy = projectPolicies[category];
              return <tbody key={category}>
                <tr className={styles.category}><th scope="rowgroup" colSpan={rows}>
                  <span>{category}</span>{view === "prices" && <small>{basis[policy]}</small>}
                </th></tr>
                {categoryLines.map((line) => {
                  const material = materials.get(line.materialId);
                  const isSelected = selectedPrefix ? line.id.startsWith(selectedPrefix) : false;
                  const linePriceKnown = !unpricedCategories.has(undefined) && !unpricedCategories.has(category)
                    && validCents(policy === "stock" ? material?.stockPrice : material?.price);
                  return <tr key={line.id} data-panel-part={isSelected || undefined}>
                    <th scope="row"><MaterialPart line={line} material={material} /></th>
                    {view === "cuts" ? <>
                      <td className={styles.numeric}>{dimension(line)}</td><td className={styles.numeric}>{line.angle ?? "—"}</td>
                      <td className={styles.numeric}>{number(line.quantity, 3)}</td>
                    </> : <>
                      <td className={styles.numeric}>{policy === "stock" ? "Stock share" : `${number(line.billed, 3)} ${material?.unit ?? ""}`}</td>
                      <td className={styles.numeric}>{number(line.quantity, 3)}</td>
                      <td className={styles.numeric}>{policy !== "stock" && validCents(material?.price) ? `${formatMoney(material.price)} / ${material.unit}` : "—"}</td>
                      <td className={styles.numeric}>{linePriceKnown ? formatMoney(line.cost) : "Pending"}</td>
                    </>}
                  </tr>;
                })}
              </tbody>;
            })}
          </table>
        </div>
        <footer className={styles.footer}>
          <span>Quantities for {item.quantity} {item.quantity === 1 ? "opening" : "openings"} · {item.tag}</span>
          {selectedRows && <span className={styles.selectionNote}><i aria-hidden="true" /> Selected panel parts</span>}
          {demo && <span>Demo rules. Confirm before fabrication.</span>}
          {view === "prices" && readyAverage && <span className={styles.average}>Avg. per opening <strong>{formatMoney(halfUp(BigInt(total), BigInt(item.quantity)))}</strong></span>}
        </footer>
      </> : <p className={styles.empty}>No material lines for this item.</p>}
    </section>
  </details>;
}
