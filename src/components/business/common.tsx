"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, ArrowUpRight, CircleAlert, Printer } from "lucide-react";
import { number, type Customer, type Estimate, type Item, type Material, type MaterialLine, type Problem, type Project, type ProjectPatch, type Settings } from "../../domain/model";
import { formatLength } from "../../domain/geometry";
import { Elevation } from "../designer/elevation";

export type BusinessProps = {
  project: Project;
  settings: Settings;
  customer: Customer | null;
  estimate: Estimate;
  onUpdate: (patch: ProjectPatch) => void;
  selectedId: string;
  selectedIds?: string[];
  onSelect: (id: string) => void;
  onSelectionChange?: (ids: string[]) => void;
  onDesign: () => void;
  onAdd: () => void;
  onMaterials: () => void;
  onNotify: (message: string) => void;
  readOnly?: boolean;
  catalog?: Material[];
  onCutting?: () => void;
};

export function ReportElevations({ items, materials, settings }: { items: Item[]; materials: Material[]; settings: Settings }) {
  if (!items.length) return null;
  return <details className="biz-panel biz-report-elevations">
    <summary>Opening elevations ({items.length})</summary>
    <div className="biz-elevation-strip">{items.map((item) => <figure key={item.id}>
      <Elevation item={item} materials={materials} compact />
      <figcaption><strong>{item.tag}</strong><Size width={item.width} height={item.height} settings={settings} /></figcaption>
    </figure>)}</div>
  </details>;
}

export function ViewHeading({ title, children, caption }: { title: string; children?: ReactNode; caption?: string }) {
  return <header className="biz-view-heading">
    <div><h2>{title}</h2>{caption && <p className="muted">{caption}</p>}</div>
    {children && <div className="biz-actions">{children}</div>}
  </header>;
}

export function DemoNotice() {
  return <p className="biz-demo-note"><AlertTriangle size={14} aria-hidden="true" /> Demo rules. Confirm before fabrication.</p>;
}

export function ProblemNotice({ problems, label = "Review these inputs" }: { problems: Problem[]; label?: string }) {
  if (!problems.length) return null;
  return <div className="biz-problems" role="status">
    <CircleAlert size={17} aria-hidden="true" />
    <div><strong>{label}</strong><ul>{problems.map((problem, index) =>
      <li key={`${problem.tag}-${problem.message}-${index}`}>{problem.tag && <b>{problem.tag} · </b>}{problem.message}</li>,
    )}</ul></div>
  </div>;
}

export function selectedItems({ project, selectedId, selectedIds }: BusinessProps) {
  const ids = selectedIds?.length ? selectedIds : [selectedId];
  return project.items.filter((item) => ids.includes(item.id));
}

export function ScopePicker({ value, count, onChange }: { value: "project" | "selected"; count: number; onChange: (value: "project" | "selected") => void }) {
  return <label className="biz-scope"><span>Scope</span>
    <select aria-label="Scope" value={value} className="field" onChange={(event) => onChange(event.target.value as typeof value)}>
      <option value="project">Whole project</option>
      <option value="selected" disabled={count === 0}>Selected {count === 1 ? "item" : "items"} ({count})</option>
    </select>
  </label>;
}

export function PrintButton({ label = "Print / Save as PDF", disabled = false }: { label?: string; disabled?: boolean }) {
  return <button type="button" className="btn" disabled={disabled} onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> {label}</button>;
}

export function CuttingShortcut({ onCutting }: { onCutting?: () => void }) {
  return onCutting && <button type="button" className="btn" onClick={onCutting}>Open cutting plans <ArrowUpRight size={15} aria-hidden="true" /></button>;
}

export function Size({ width, height, settings }: { width: number; height: number; settings: Settings }) {
  return <>{formatLength(width, settings.unit, settings.fraction)} × {formatLength(height, settings.unit, settings.fraction)} {settings.unit === "mm" ? "mm" : "in"}</>;
}

export function physicalSize(length: number | undefined, width?: number) {
  if (length === undefined) return "—";
  return width === undefined ? `${number(length, 2)} mm` : `${number(length, 2)} × ${number(width, 2)} mm`;
}

export function materialCutSize({ length, width }: Pick<MaterialLine, "length" | "width">) {
  if (length === undefined) return "—";
  return width === undefined ? number(length, 3) : `${number(width, 3)} × ${number(length, 3)}`;
}

export function briefDate(value: string) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(date);
}

export function CommitField({
  label, value, onCommit, disabled, suffix, decimal = true, maxLength = 12,
}: {
  label: string; value: number | string; onCommit: (value: string) => string | void;
  disabled?: boolean; suffix?: string; decimal?: boolean; maxLength?: number;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const errorId = useId();

  function commit() {
    if (editing === null) return;
    const message = onCommit(editing);
    setError(message ?? "");
    if (!message) setEditing(null);
  }

  return <label className="biz-field">
    <span>{label}</span>
    <span className="biz-input-wrap">
      <input className="field" aria-label={label} value={editing ?? value} disabled={disabled}
        inputMode={decimal ? "decimal" : "text"} maxLength={maxLength}
        aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
        onChange={(event) => { setEditing(event.target.value); setError(""); }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
          if (event.key === "Escape") { setEditing(null); setError(""); }
        }} />
      {suffix && <span className="biz-input-suffix" aria-hidden="true">{suffix}</span>}
    </span>
    {error && <span className="biz-field-error" id={errorId}>{error}</span>}
  </label>;
}

export function EmptyState({ children, title }: { children?: ReactNode; title: string }) {
  return <div className="biz-empty"><strong>{title}</strong>{children}</div>;
}

export function Confirmation({
  title, body, confirm, onClose, onConfirm,
}: {
  title: string; body: string; confirm: string; onClose: () => void; onConfirm: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onConfirm();
  }
  return <form className="biz-confirm" onSubmit={submit}>
    <div><strong>{title}</strong><p>{body}</p></div>
    <div className="biz-actions"><button className="btn" type="button" onClick={onClose}>Cancel</button>
      <button className="btn biz-destructive" type="submit">{confirm}</button></div>
  </form>;
}
