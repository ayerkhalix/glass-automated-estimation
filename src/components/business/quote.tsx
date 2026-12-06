"use client";

import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import { Check, FileCheck2, Scissors, SlidersHorizontal } from "lucide-react";
import { generatePlan, quoteTotals, usesStock } from "../../domain/engine";
import { usesExtendedFabrication } from "../../domain/fabrication-options";
import { companyName, id, money, today, type Pricing, type Quote } from "../../domain/model";
import { validCents } from "../../domain/pricing";
import { configuration, makeQuote, parsePesos } from "../../domain/transactions";
import { Elevation } from "../designer";
import { Mark } from "../ui";
import { CommitField, CuttingShortcut, DemoNotice, PrintButton, ProblemNotice, Size, ViewHeading, briefDate, type BusinessProps } from "./common";

function percentage(value: string, max = 100) {
  const parsed = parsePesos(value);
  if (parsed === null || parsed > max * 100) return null;
  return parsed / 100;
}

const pendingPrice = "Pending cutting plan";

function QuoteDocument({ quote, sample, draft, pendingPlan }: { quote: Quote; sample: boolean; draft: boolean; pendingPlan: boolean }) {
  const { totals, pricing, customer, settings } = quote;
  const format = (cents: number) => money(cents, settings.currency);
  const planAmount = (cents: number) => pendingPlan ? pendingPrice : format(cents);
  const details = [settings.address, settings.email, settings.phone].filter(Boolean);

  return <article className="biz-quote-paper" aria-label="Customer quotation">
    <header className="biz-letterhead">
      <div className="biz-letter-company">
        {settings.logo ? <Image src={settings.logo} alt="" className="biz-quote-logo" width={58} height={58} unoptimized /> : <Mark className="biz-quote-brand-logo"/>}
        <div><strong>{settings.company.trim() || companyName}</strong><span>Fabrication Studio</span>
          {details.map((detail, index) => <small key={index}>{detail}</small>)}</div>
      </div>
      <div className="biz-letter-id">
        <h2>Quotation</h2>
        <p>{quote.number}<br />Revision {quote.revision}</p>
        {(sample || draft) && <span>{sample ? "Sample quotation" : "Draft quotation"}{sample && draft ? " · Draft" : ""}</span>}
      </div>
    </header>
    <div className="biz-letter-meta">
      <div><span>Prepared for</span><strong>{customer?.name || "Customer to be assigned"}</strong>
        {customer?.address && <small>{customer.address}</small>}
        {customer?.email && <small>{customer.email}</small>}
        {customer?.phone && <small>{customer.phone}</small>}
      </div>
      <div><span>Project</span><strong>{quote.projectName}</strong>{quote.projectSite && <small>{quote.projectSite}</small>}</div>
      <div><span>Quotation date</span><strong>{briefDate(quote.date)}</strong><small>Valid for {pricing.validity} days</small></div>
    </div>
    <table className="biz-quote-table">
      <thead><tr><th colSpan={pricing.showLayouts === false ? 1 : 2}>Opening</th><th className="biz-num">Qty</th><th className="biz-num">Unit price</th><th className="biz-num">Amount</th></tr></thead>
      <tbody>{totals.lines.map((line) => {
        const pendingLine = pendingPlan && !validCents(line.item.offered) && !validCents(line.item.offeredTotal);
        return <tr key={line.item.id}>
          {pricing.showLayouts !== false && <td className="biz-quote-elevation"><Elevation item={line.item} materials={quote.materials} compact /></td>}
          <td><strong>{line.item.tag} · {line.item.description || configuration(line.item.scene)}</strong>
            <small>{[configuration(line.item.scene), line.item.series, line.item.finish, line.item.referenceGlass ?? line.item.glass].join(" · ")}</small>
            <small><Size width={line.item.width} height={line.item.height} settings={settings} />{line.item.location ? ` · ${line.item.location}` : ""}</small>
          </td>
          <td className="biz-num">{line.item.quantity}</td>
          <td className="biz-num" data-pending={pendingLine || undefined}>
            {pendingLine ? pendingPrice : line.item.offeredTotal === undefined ? format(line.unit) : "Line offer"}
          </td>
          <td className="biz-num" data-pending={pendingLine || undefined}><strong>{pendingLine ? pendingPrice : format(line.total)}</strong></td>
        </tr>;
      })}</tbody>
    </table>
    {totals.lines.length === 0 && <p className="biz-letter-empty">Add an opening to build the quotation.</p>}
    <div className="biz-letter-footer">
      <div className="biz-letter-terms"><strong>Payment terms</strong><p>{pricing.terms.trim() || "To be agreed."}</p></div>
      <dl className="biz-letter-totals">
        <div><dt>Subtotal</dt><dd>{planAmount(totals.subtotal)}</dd></div>
        {(pendingPlan ? pricing.discount > 0 : totals.discount > 0) &&
          <div><dt>Discount{pricing.discountMode === "percent" && ` (${pricing.discount}%)`}</dt><dd>{pendingPlan ? pendingPrice : `−${format(totals.discount)}`}</dd></div>}
        {totals.charge > 0 && <div><dt>{pricing.chargeLabel.trim() || "Additional charge"}</dt><dd>{format(totals.charge)}</dd></div>}
        {pricing.tax > 0 && <div><dt>Tax ({pricing.tax}%)</dt><dd>{planAmount(totals.tax)}</dd></div>}
        <div className="biz-letter-grand"><dt>Grand total</dt><dd aria-live="polite">{planAmount(totals.total)}</dd></div>
      </dl>
    </div>
    <div className="biz-letter-signatures"><p>Prepared by</p><p>Accepted by / date</p></div>
    {(quote.rules.some((rule) => rule.status !== "Approved") || totals.lines.some(({ item }) => usesExtendedFabrication(item))) && <DemoNotice />}
  </article>;
}

function PricingDetails({ quote, disabled, pendingPlan, onPricing }: { quote: Quote; disabled: boolean; pendingPlan: boolean; onPricing: (value: Partial<Pricing>) => void }) {
  const { pricing, totals } = quote;
  const format = (cents: number) => money(cents, quote.settings.currency);
  const planAmount = (cents: number) => pendingPlan ? pendingPrice : format(cents);
  const amounts = [["Material base", totals.base], ["Contingency", totals.contingency], ["Fabrication", totals.fabrication], ["Markup", totals.markup]] as const;
  const overrides = totals.lines.filter((line) => line.item.offered !== undefined || line.item.offeredTotal !== undefined);

  function commitPercent(key: "contingency" | "fabrication" | "markup" | "tax", max: number) {
    return (value: string) => {
      const parsed = percentage(value, max);
      if (parsed === null) return `Enter a percentage from 0 to ${max}.`;
      onPricing({ [key]: parsed });
    };
  }

  return <aside className="biz-quote-sidebar biz-no-print" aria-label="Quotation pricing and terms">
    <section className="biz-panel biz-side-panel">
      <header><h3>{disabled ? "Pricing snapshot" : "Pricing and terms"}</h3><p className="muted">Internal cost breakdown</p></header>
      <dl className="biz-side-breakdown">
        {amounts.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{planAmount(amount)}</dd></div>)}
        <div><dt>Schedule subtotal</dt><dd>{planAmount(totals.subtotal)}</dd></div>
      </dl>
      <p className="biz-form-help">Contingency, fabrication, and markup each use the material base. Offered prices override the calculated selling price.</p>
      {overrides.length > 0 && <details className="biz-line-detail"><summary>Offered prices</summary>
        {overrides.map((line) => <p key={line.item.id}>{line.item.tag} · {pendingPlan ? pendingPrice : `Calculated ${format(line.suggested)} per set`} · {line.item.offeredTotal === undefined ? `Offered ${format(line.unit)} × ${line.item.quantity}` : `Line offer ${format(line.total)}`}</p>)}
      </details>}
      <div className="biz-side-fields">
        <CommitField label="Contingency" value={pricing.contingency} suffix="%" disabled={disabled} onCommit={commitPercent("contingency", 1000)} />
        <CommitField label="Fabrication" value={pricing.fabrication} suffix="%" disabled={disabled} onCommit={commitPercent("fabrication", 1000)} />
        <CommitField label="Markup" value={pricing.markup} suffix="%" disabled={disabled} onCommit={commitPercent("markup", 1000)} />
      </div>
    </section>
    <section className="biz-panel biz-side-panel">
      <header><h3>Quote adjustments</h3><p className="muted">Discount, additional charge, then tax.</p></header>
      <div className="biz-side-fields">
        <label className="biz-field"><span>Discount type</span>
          <select className="field" aria-label="Discount type" value={pricing.discountMode} disabled={disabled} onChange={(event) => onPricing({ discountMode: event.target.value as Pricing["discountMode"], discount: 0 })}>
            <option value="fixed">Fixed amount</option><option value="percent">Percentage</option>
          </select>
        </label>
        <CommitField key={pricing.discountMode} label="Discount" value={pricing.discountMode === "fixed" ? (pricing.discount / 100).toFixed(2) : pricing.discount}
          suffix={pricing.discountMode === "fixed" ? "PHP" : "%"} disabled={disabled} onCommit={(value) => {
            const parsed = pricing.discountMode === "fixed" ? parsePesos(value) : percentage(value);
            if (parsed === null) return "Enter a valid discount.";
            if (!pendingPlan && pricing.discountMode === "fixed" && parsed > totals.subtotal) return "The discount exceeds the schedule subtotal.";
            onPricing({ discount: parsed });
          }} />
        <CommitField label="Additional charge label" value={pricing.chargeLabel} decimal={false} maxLength={50} disabled={disabled} onCommit={(value) => onPricing({ chargeLabel: value.trim() })} />
        <CommitField label="Additional charge" value={(pricing.charge / 100).toFixed(2)} suffix="PHP" disabled={disabled} onCommit={(value) => {
          const parsed = parsePesos(value);
          if (parsed === null) return "Enter a valid amount.";
          onPricing({ charge: parsed });
        }} />
        <CommitField label="Tax rate" value={pricing.tax} suffix="%" disabled={disabled} onCommit={commitPercent("tax", 100)} />
        <CommitField label="Validity" value={pricing.validity} suffix="days" disabled={disabled} onCommit={(value) => {
          const parsed = Number(value);
          if (!/^\d+$/.test(value.trim()) || parsed < 1 || parsed > 366) return "Enter a whole number from 1 to 366.";
          onPricing({ validity: parsed });
        }} />
      </div>
      <p className="biz-form-help">Taxable basis {planAmount(totals.taxable)} · Tax {planAmount(totals.tax)}</p>
      <label className="biz-check"><input type="checkbox" checked={pricing.showLayouts !== false} disabled={disabled} onChange={(event) => onPricing({ showLayouts: event.currentTarget.checked })} /> Show elevation drawings</label>
      <label className="biz-field"><span>Payment terms</span>
        <textarea className="field" rows={3} maxLength={500} value={pricing.terms} disabled={disabled} onChange={(event) => onPricing({ terms: event.target.value })} />
      </label>
    </section>
  </aside>;
}

export function QuoteView({ project, settings, customer, onUpdate, onNotify, readOnly, onCutting }: BusinessProps) {
  const [versionId, setVersionId] = useState("draft");
  const [date] = useState(today);
  const pricingPanel = useRef<HTMLDivElement>(null);
  const issued = project.quotes.find((quote) => quote.id === versionId);
  const draftTotals = useMemo(() => quoteTotals(project, settings.cutting), [project, settings.cutting]);
  const draft = useMemo(() => makeQuote(project, settings, customer, draftTotals, "draft", date), [project, settings, customer, draftTotals, date]);
  const quote = issued ?? draft;
  const pendingPlan = !issued && draftTotals.problems.some((problem) => problem.code === "pending-cutting-plan");
  const accepted = project.acceptedQuoteId === quote.id;
  const problems = [...draftTotals.problems];
  if (!customer) problems.push({ message: "Assign a customer in the project details." });
  const draftReady = !problems.length;
  const needsStock = usesStock(project);

  function issue() {
    if (issued || !draftReady || readOnly) return;
    const nextId = id();
    onUpdate((current) => {
      const totals = quoteTotals(current, settings.cutting);
      if (totals.problems.length || !current.items.length || !customer) return current;
      const next = makeQuote(current, settings, customer, totals, nextId, date);
      return { ...current, quotes: [...current.quotes, next], status: current.status === "Draft" ? "Quoted" : current.status };
    });
    setVersionId(nextId);
    onNotify(`Quotation revision ${draft.revision} issued.`);
  }

  function accept() {
    if (!issued || accepted || readOnly) return;
    onUpdate((current) => ({
      ...current, acceptedQuoteId: issued.id,
      status: current.status === "Draft" || current.status === "Quoted" ? "Approved" : current.status,
    }));
    onNotify(`Revision ${issued.revision} marked accepted.`);
  }

  function refreshStockPlan() {
    if (readOnly || !project.items.length) return;
    const plan = generatePlan(project, settings.cutting);
    onUpdate((current) => ({ ...current, plan }));
    onNotify(plan.problems.length ? "Review the cutting plan before issuing." : "Whole-project plan generated. Quote pricing is current.");
  }

  return <section className="biz-view">
    <div className="biz-no-print">
      <ViewHeading title="Quotation" caption="Preview prices, issue a revision, or reopen an existing quotation.">
        {!issued && !readOnly && <button type="button" className="btn" onClick={() => {
          pricingPanel.current?.scrollIntoView({ block: "start" });
          pricingPanel.current?.querySelector("input")?.focus({ preventScroll: true });
        }}><SlidersHorizontal size={16} /> Edit pricing</button>}
        <PrintButton disabled={!issued && !draftReady} />
        {issued ? <button type="button" className="btn btn-primary" onClick={accept} disabled={accepted || readOnly}><Check size={16} /> {accepted ? "Accepted revision" : "Accept revision"}</button> :
          <button type="button" className="btn btn-primary" onClick={issue} disabled={!draftReady || readOnly}><FileCheck2 size={16} /> {project.quotes.length ? "Issue revision" : "Issue quotation"}</button>}
      </ViewHeading>
      <div className="biz-toolbar">
        <label className="biz-scope"><span>Quotation version</span>
          <select className="field" aria-label="Quotation version" value={issued?.id ?? "draft"} onChange={(event) => setVersionId(event.target.value)}>
            <option value="draft">Live draft · Revision {draft.revision}</option>
            {[...project.quotes].reverse().map((entry) => <option key={entry.id} value={entry.id}>Revision {entry.revision} · {briefDate(entry.date)}{entry.id === project.acceptedQuoteId ? " · Accepted" : ""}</option>)}
          </select>
        </label>
        <span className={`biz-plan-state ${accepted ? "is-current" : ""}`}>{issued ? accepted ? "Accepted" : "Issued snapshot" : "Live draft"}</span>
      </div>
      {!issued && <ProblemNotice problems={problems} label="Quotation needs attention" />}
      {!issued && needsStock && draftTotals.problems.length > 0 && <div className="biz-inline-link">
        <span>Whole-stock pricing requires a valid cutting plan for every opening.</span>
        <div className="biz-actions"><CuttingShortcut onCutting={onCutting} />
          <button className="btn" type="button" onClick={refreshStockPlan} disabled={readOnly || !project.items.length}><Scissors size={15} /> Generate whole-project plan</button></div>
      </div>}
    </div>
    <div className="biz-quote-layout">
      <div className="biz-print biz-quote-preview" aria-label="Quotation preview">
        <QuoteDocument quote={quote} sample={project.demo} draft={!issued} pendingPlan={pendingPlan} />
      </div>
      <div className="biz-no-print" ref={pricingPanel}>
        <PricingDetails key={issued?.id ?? "draft"} quote={quote} disabled={Boolean(issued || readOnly)} pendingPlan={pendingPlan}
          onPricing={(values) => onUpdate((current) => ({ ...current, pricing: { ...current.pricing, ...values } }))} />
      </div>
    </div>
  </section>;
}
