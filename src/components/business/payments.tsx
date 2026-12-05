"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert, Plus, RotateCcw } from "lucide-react";
import { id, money, today, type Payment } from "../../domain/model";
import { parsePesos, paymentBalance } from "../../domain/transactions";
import { EmptyState, PrintButton, ViewHeading, briefDate, type BusinessProps } from "./common";

const methods = ["Bank transfer", "Cash", "GCash", "Check", "Other"];
const defaultEntry = () => ({ date: today(), amount: "", method: methods[0], reference: "", notes: "" });

function validCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function PaymentsView({ project, settings, customer, onUpdate, onNotify, readOnly }: BusinessProps) {
  const [editing, setEditing] = useState(false);
  const [entry, setEntry] = useState(defaultEntry);
  const [error, setError] = useState("");
  const [confirmedExcess, setConfirmedExcess] = useState(false);
  const [voidId, setVoidId] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const balance = paymentBalance(project);
  const activeRevision = balance.quote;
  const isAccepted = !!activeRevision && project.acceptedQuoteId === activeRevision.id;
  const amount = parsePesos(entry.amount);
  const createsExcess = amount !== null && amount > 0 && amount > balance.outstanding;
  const voidEntry = project.payments.find((payment) => payment.id === voidId);
  const format = (cents: number) => money(cents, settings.currency);

  function addPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRevision || readOnly) return;
    if (!validCalendarDate(entry.date)) { setError("Enter a valid payment date."); return; }
    if (amount === null || amount <= 0) { setError("Enter a positive amount with up to two decimal places."); return; }
    if (createsExcess && !confirmedExcess) { setError("Confirm the overpayment before recording it."); return; }
    const payment: Payment = {
      id: id(), quoteId: activeRevision.id, date: entry.date, amount, method: entry.method,
      reference: entry.reference.trim(), notes: entry.notes.trim(),
    };
    onUpdate((current) => ({ ...current, payments: [...current.payments, payment] }));
    setEntry(defaultEntry());
    setConfirmedExcess(false);
    setEditing(false);
    setError("");
    onNotify(`Payment of ${format(amount)} recorded.`);
  }

  function voidPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = voidReason.trim();
    if (!reason) { setVoidError("Enter the reason for this correction."); return; }
    if (!voidEntry || voidEntry.voided || readOnly) return;
    const voided = today();
    onUpdate((current) => ({
      ...current, payments: current.payments.map((item) => item.id === voidId ? { ...item, voided, voidReason: reason } : item),
    }));
    setVoidId("");
    setVoidReason("");
    setVoidError("");
    onNotify("Payment voided. The ledger retains the original entry.");
  }

  return <section className="biz-view">
    <div className="biz-no-print">
      <ViewHeading title="Payments" caption={activeRevision ? `Balance against ${isAccepted ? "accepted" : "latest issued"} revision ${activeRevision.revision}.` : "Issue a quotation to start recording project payments."}>
        <PrintButton label="Print payment statement" disabled={!activeRevision && !project.payments.length} />
        <button type="button" className="btn btn-primary" disabled={!activeRevision || readOnly} aria-expanded={editing} onClick={() => {
          setEditing((show) => !show); setError(""); setConfirmedExcess(false);
        }}><Plus size={16} /> Record payment</button>
      </ViewHeading>
      {editing && !readOnly && <form className="biz-panel biz-editor" onSubmit={addPayment}>
        <header><div><h3>New payment</h3><p className="muted">{activeRevision ? `${activeRevision.number} · Revision ${activeRevision.revision}` : ""}</p></div></header>
        <div className="form-grid biz-form-grid">
          <label className="biz-field"><span>Payment date</span><input type="date" className="field" required value={entry.date}
            onChange={(event) => setEntry((value) => ({ ...value, date: event.target.value }))} /></label>
          <label className="biz-field"><span>Amount</span><input className="field" inputMode="decimal" placeholder="0.00" required maxLength={14} value={entry.amount}
            onChange={(event) => {
              setEntry((value) => ({ ...value, amount: event.target.value })); setConfirmedExcess(false); setError("");
            }} /></label>
          <label className="biz-field"><span>Method</span><select className="field" aria-label="Method" value={entry.method}
            onChange={(event) => setEntry((value) => ({ ...value, method: event.target.value }))}>{methods.map((method) => <option key={method}>{method}</option>)}</select></label>
          <label className="biz-field"><span>Reference</span><input className="field" placeholder="Optional" maxLength={100} value={entry.reference}
            onChange={(event) => setEntry((value) => ({ ...value, reference: event.target.value }))} /></label>
          <label className="biz-field biz-form-wide"><span>Notes</span><textarea className="field" rows={2} placeholder="Optional" maxLength={800} value={entry.notes}
            onChange={(event) => setEntry((value) => ({ ...value, notes: event.target.value }))} /></label>
        </div>
        {createsExcess && <label className="biz-check biz-excess"><input type="checkbox" checked={confirmedExcess} onChange={(event) => setConfirmedExcess(event.currentTarget.checked)} />
          Record this payment with a resulting overpayment of {format(balance.overpayment + amount - balance.outstanding)}.
        </label>}
        {error && <p role="alert" className="biz-field-error">{error}</p>}
        <div className="biz-actions">
          <button className="btn" type="button" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
          <button className="btn btn-primary" type="submit">Save payment</button>
        </div>
      </form>}
    </div>

    <div className="biz-print">
      <header className="biz-print-only biz-report-heading">
        <h1>Payment statement</h1><p>{settings.company} · {project.code} · {project.name}</p>
        <p>{[customer?.name, activeRevision && `${activeRevision.number} · Revision ${activeRevision.revision}`, project.demo && "Sample project"].filter(Boolean).join(" · ")}</p>
      </header>
      <dl className="biz-summary biz-payment-summary">
        <div><dt>Quoted amount</dt><dd>{activeRevision ? format(activeRevision.totals.total) : "—"}</dd></div>
        <div><dt>Payments received</dt><dd>{format(balance.paid)}</dd></div>
        <div className="biz-summary-total"><dt>Outstanding balance</dt><dd>{activeRevision ? format(balance.outstanding) : "—"}</dd></div>
        {balance.overpayment > 0 && <div><dt>Overpayment</dt><dd>{format(balance.overpayment)}</dd></div>}
      </dl>
      <section className="biz-panel">
        <div className="biz-panel-bar"><strong>Payment ledger</strong><span className="muted">{project.payments.length} {project.payments.length === 1 ? "entry" : "entries"}</span></div>
        {project.payments.length ? <div className="table-scroll biz-table-scroll" role="region" aria-label="Payment ledger" tabIndex={0}>
          <table className="data-table biz-table biz-payment-table">
            <thead><tr><th>Date</th><th>Method / reference</th><th>Revision</th><th>Notes</th><th className="biz-num">Amount</th><th>Status</th>{!readOnly && <th className="biz-no-print"><span className="biz-sr-only">Correction</span></th>}</tr></thead>
            <tbody>{[...project.payments].reverse().map((payment) => {
              const quote = project.quotes.find((candidate) => candidate.id === payment.quoteId);
              return <tr key={payment.id}>
                <td className="biz-no-wrap">{briefDate(payment.date)}</td><td><strong>{payment.method}</strong>{payment.reference && <small>{payment.reference}</small>}</td>
                <td>{quote ? `Rev. ${quote.revision}` : "—"}</td><td>{payment.notes || "—"}{payment.voidReason && <small>Correction: {payment.voidReason}</small>}</td>
                <td className="biz-num"><strong>{format(payment.amount)}</strong></td>
                <td>{payment.voided ? <><span className="biz-plan-state is-stale">Voided</span><small>{briefDate(payment.voided)}</small></> : <span className="biz-plan-state is-current">Recorded</span>}</td>
                {!readOnly && <td className="biz-no-print">{!payment.voided && <button type="button" className="btn btn-ghost" onClick={() => {
                  setVoidId(payment.id); setVoidReason(""); setVoidError("");
                }}><RotateCcw size={14} /> Void</button>}</td>}
              </tr>;
            })}</tbody>
          </table>
        </div> : <EmptyState title="No payments recorded"><p>The ledger will show deposits and later payments for this project.</p></EmptyState>}
      </section>
    </div>
    {voidEntry && !readOnly && <form className="biz-confirm biz-no-print" onSubmit={voidPayment}>
      <div><strong>Void {format(voidEntry.amount)} payment?</strong><p><CircleAlert size={14} /> The balance will update and the original entry stays in the ledger.</p>
        <label className="biz-field"><span>Correction reason</span><input className="field" required maxLength={240} value={voidReason}
          onChange={(event) => { setVoidReason(event.target.value); setVoidError(""); }} /></label>
        {voidError && <p role="alert" className="biz-field-error">{voidError}</p>}
      </div>
      <div className="biz-actions"><button type="button" className="btn" onClick={() => setVoidId("")}>Cancel</button>
        <button type="submit" className="btn biz-destructive">Void payment</button></div>
    </form>}
  </section>;
}
