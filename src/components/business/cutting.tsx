"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { CircleCheck, Grid2X2, Layers, Minus, Pause, Play, Plus, RotateCcw, Ruler, Scissors, TriangleAlert, X } from "lucide-react";
import { fingerprint, generatePlan } from "../../domain/engine";
import { miterAngleLabel } from "../../domain/fabrication-options";
import { roundMm } from "../../domain/geometry";
import { money, number, type Bar, type CuttingPlan, type CuttingSettings, type Sheet } from "../../domain/model";
import { DemoNotice, EmptyState, PrintButton, ProblemNotice, ReportElevations, ScopePicker, ViewHeading, briefDate, physicalSize, selectedItems, type BusinessProps } from "./common";

type CutCategory = "Aluminum" | "Glass" | "Screen";
type CutPlayback = { sheetId: string; step: number; playing: boolean };
const tabIcons = { Aluminum: Ruler, Glass: Layers, Screen: Grid2X2 };
const cutColors = ["#c8e1f4", "#d8e4f2", "#e4e3e0", "#dae3eb", "#cbd8e8"];
const area = (value: number) => `${number(value / 1_000_000, 3)} m²`;
const extent = (value: number) => `${number(value, 2)} mm`;
const utilization = (used: number, purchased: number) => purchased ? `${number(100 * used / purchased, 1)}%` : "—";

function CutTotals({ values }: { values: [string, ReactNode][] }) {
  return <dl className="biz-summary biz-cut-summary">
    {values.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function barOffsets(bar: Bar, trim: number, kerf: number, cutCount: number) {
  let remainingStart = trim;
  const starts: number[] = [];
  for (const [index, piece] of bar.pieces.entries()) {
    starts.push(remainingStart);
    remainingStart += piece.length + (index < cutCount ? kerf : 0);
  }
  return { starts, remainingStart };
}

function BarDiagram({ bar, settings }: { bar: Bar; settings: CuttingSettings }) {
  const height = 74;
  const miter = bar.pieces[0]?.angle === miterAngleLabel;
  const kerf = roundMm(settings.kerf * (miter ? Math.SQRT2 : 1));
  const cutCount = kerf > 0 ? Math.round(bar.loss / kerf) : 0;
  const { starts, remainingStart } = barOffsets(bar, settings.startTrim, kerf, cutCount);
  const scale = 960 / bar.stock;
  const viewWidth = 960;
  const hatch = useId();

  return <svg className="biz-bar-svg" viewBox={`0 0 ${viewWidth} ${height}`} role="img" aria-label={`Stock bar, ${extent(bar.stock)}, ${bar.pieces.length} cuts, ${extent(bar.remainder)} leftover`}>
    <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 0 0 V 7" stroke="#899890" strokeWidth="2" /></pattern></defs>
    <rect x="1" y="6" width={viewWidth - 2} height="37" rx="3" fill="#e8eae6" />
    {settings.startTrim > 0 && <rect x="1" y="6" width={Math.max(0, settings.startTrim * scale - 1)} height="37" fill="#b08554" />}
    {settings.endTrim > 0 && <rect x={(bar.stock - settings.endTrim) * scale} y="6" width={Math.max(0, settings.endTrim * scale - 1)} height="37" fill="#b08554" />}
    {bar.remainder > 0 && <rect x={remainingStart * scale} y="6" width={bar.remainder * scale} height="37" fill={bar.reusable ? `url(#${hatch})` : "#ebe0cc"} />}
    {bar.pieces.map((piece, index) => {
      const start = starts[index] * scale;
      const length = piece.length * scale;
      return <g key={piece.id}>
        <title>{`Cut ${index + 1} · ${piece.tag} · ${extent(piece.length)}${piece.angle ? ` · ${piece.angle}` : ""}`}</title>
        <rect x={Math.max(1, start)} y="6" width={Math.max(0, length - 0.5)} height="37" fill={cutColors[index % cutColors.length]} stroke="#728583" strokeWidth=".5" />
        {length > 35 && <text x={start + length / 2} y="29" textAnchor="middle" className="biz-diagram-text">{length > 84 ? `${piece.tag} · ${number(piece.length, 1)}` : index + 1}</text>}
        {index < cutCount && <line x1={start + length} x2={start + length} y1="4" y2="45" stroke="#647772" strokeWidth="1" />}
      </g>;
    })}
    <line x1="1" x2={viewWidth - 1} y1="53" y2="53" stroke="#9daaa4" />
    <path d={`M 1 48 V 59 M ${viewWidth - 1} 48 V 59`} stroke="#9daaa4" />
    <text x={viewWidth / 2} y="68" textAnchor="middle" className="biz-diagram-text biz-diagram-axis">{extent(bar.stock)} stock</text>
  </svg>;
}

function AluminumReport({ plan, settings }: { plan: CuttingPlan; settings: BusinessProps["settings"] }) {
  const sum = plan.bars.reduce((total, bar) => ({
    stock: total.stock + bar.stock, finished: total.finished + bar.finished, loss: total.loss + bar.loss + bar.trims,
    remainder: total.remainder + bar.remainder, cost: total.cost + bar.cost,
  }), { stock: 0, finished: 0, loss: 0, remainder: 0, cost: 0 });
  const grouped = new Map<string, Bar[]>();
  for (const bar of plan.bars) {
    const key = `${bar.materialId}:${bar.pieces[0]?.angle === miterAngleLabel ? "miter" : "square"}`;
    const group = grouped.get(key) ?? [];
    grouped.set(key, [...group, bar]);
  }

  if (!plan.bars.length) return <EmptyState title="No aluminum bars in this scope"><p>Aluminum profiles from supported configurations appear here after generation.</p></EmptyState>;
  return <>
    <CutTotals values={[
      ["Required bars", plan.bars.length], ["Purchased length", extent(sum.stock)], ["Finished length", extent(sum.finished)],
      ["Kerf + trim", extent(sum.loss)], ["Remainder", extent(sum.remainder)], ["Purchase cost", money(sum.cost, settings.currency)],
      ["Utilization", utilization(sum.finished, sum.stock)],
    ]} />
    <div className="biz-cut-note"><span>Deterministic packing · {extent(settings.cutting.kerf)} kerf · {settings.cutting.kerfMode === "separate" ? "Tail separation where required" : "Kerf between pieces only"}</span>
      <span>Reusable offcuts ≥ {extent(settings.cutting.reusable)}</span></div>
    {[...grouped.entries()].map(([materialId, bars]) => <section className="biz-panel biz-cut-group" key={materialId}>
      <div className="biz-panel-bar"><strong>{bars[0].material}</strong><span className="muted">{bars.length} {bars.length === 1 ? "bar" : "bars"}</span></div>
      {bars.map((bar, index) => <article className="biz-bar-record" key={bar.id}>
        <div className="biz-stock-heading"><strong>Bar {index + 1}<span className="biz-print-only"> · {bar.material}</span></strong>
          <span>{money(bar.cost, settings.currency)} · {utilization(bar.finished, bar.stock)} utilized</span></div>
        <BarDiagram bar={bar} settings={settings.cutting} />
        <ol className="biz-piece-key" aria-label="Cut sequence">{bar.pieces.map((piece, step) => <li key={piece.id}>
          <b>{step + 1}</b><span>{piece.tag} · {extent(piece.length)}{piece.angle ? ` · ${piece.angle}` : ""}</span><small className="biz-print-only">{piece.id}</small>
        </li>)}</ol>
        <details className="biz-cut-steps biz-no-print"><summary>Piece IDs</summary>
          <ol>{bar.pieces.map((piece) => <li key={piece.id}>{piece.id}</li>)}</ol>
        </details>
        <p className="biz-stock-detail">
          {extent(bar.finished)} finished · {extent(bar.loss)} kerf · {extent(bar.trims)} trim · {extent(bar.remainder)} {bar.reusable ? "reusable offcut" : "remainder waste"}
        </p>
      </article>)}
    </section>)}
  </>;
}

function SheetDiagram({ sheet, showCuts, step }: { sheet: Sheet; showCuts: boolean; step?: number }) {
  const factor = 760 / Math.max(sheet.length, sheet.width);
  const diagramWidth = Math.max(1, sheet.length * factor);
  const diagramHeight = Math.max(1, sheet.width * factor);
  const hatch = useId();

  return <svg className="biz-sheet-svg" viewBox={`-13 -13 ${diagramWidth + 26} ${diagramHeight + 26}`} role="img" aria-label={`${sheet.material} layout with ${sheet.placements.length} pieces`}>
    <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 0 0 V 7" stroke="#b0bbb3" strokeWidth="2" /></pattern></defs>
    <rect width={diagramWidth} height={diagramHeight} fill="#edece5" stroke="#70827f" />
    <rect width={diagramWidth} height={diagramHeight} fill={`url(#${hatch})`} />
    {sheet.placements.map((piece, index) => {
      const x = piece.x * factor;
      const y = piece.y * factor;
      const width = piece.length * factor;
      const height = piece.width * factor;
      return <g key={piece.id}>
        <title>{`${piece.tag} · ${piece.id} · ${physicalSize(piece.length, piece.width)}`}</title>
        <rect x={x} y={y} width={width} height={height} fill={cutColors[index % cutColors.length]} stroke="#657e78" strokeWidth="1" />
        {width > 18 && height > 14 && <text x={x + width / 2} y={y + height / 2 + 4} textAnchor="middle" className="biz-diagram-text">
          {width > 67 ? `${index + 1} · ${piece.tag}` : index + 1}
          {width > 105 && height > 43 && <tspan x={x + width / 2} dy="15" fontSize="10" fontWeight="600">{physicalSize(piece.length, piece.width)}</tspan>}
        </text>}
      </g>;
    })}
    {sheet.cuts.map((cut, index) => {
      const fixed = cut.at * factor;
      const from = cut.from * factor;
      const to = cut.to * factor;
      const isX = cut.axis === "x";
      const inset = Math.min(9, Math.abs(to - from) / 2);
      const x = isX ? fixed : from + inset;
      const y = isX ? from + inset : fixed;
      const position = index + 1;
      const state = !showCuts || step !== undefined && position > step ? "pending"
        : position === step ? "active" : step !== undefined ? "completed" : "overview";
      const line = { x1: isX ? fixed : from, x2: isX ? fixed : to, y1: isX ? from : fixed, y2: isX ? to : fixed };
      return <g key={index} className="biz-cut-marker" data-cut-state={state}>
        <line {...line} stroke="#8e4831" strokeWidth="1.2" strokeDasharray="4 3" />
        {state === "active" && <line {...line} pathLength={1} className="biz-cut-trace" />}
        <circle cx={x} cy={y} r="7" fill="#8e4831" /><text x={x} y={y + 3} fontSize="9" textAnchor="middle" fill="white">{index + 1}</text>
      </g>;
    })}
  </svg>;
}

function CutInstructions({ sheet }: { sheet: Sheet }) {
  return <>
    {sheet.cuts.length ? <ol>{sheet.cuts.map((cut, order) => <li key={order}>{cut.axis.toUpperCase()} at {extent(cut.at)}, across {extent(cut.from)} to {extent(cut.to)}</li>)}</ol>
      : <p>Piece uses the available stock opening.</p>}
    {sheet.leftovers.length > 0 && <p>Leftover rectangles: {sheet.leftovers.map((piece) => physicalSize(piece.length, piece.width)).join("; ")}</p>}
  </>;
}

function PlaybackControls({ sheet, playback, onChange }: {
  sheet: Sheet; playback: CutPlayback | null; onChange: (playback: CutPlayback | null) => void;
}) {
  const count = sheet.cuts.length;
  if (!count) return null;
  const step = playback?.step ?? 0;
  const cut = step > 0 ? sheet.cuts[step - 1] : null;
  const replay = step >= count && !playback?.playing;
  const Icon = playback?.playing ? Pause : replay ? RotateCcw : Play;
  const description = cut ? `Cut ${step} of ${count} · ${cut.axis.toUpperCase()} at ${extent(cut.at)}` : `${count} cuts`;

  return <div className="biz-playback biz-no-print" role="group" aria-label={`${sheet.material} cut playback`}>
    <button className="btn btn-small" type="button" onClick={() => onChange({
      sheetId: sheet.id, step: replay || !step ? 1 : step, playing: !playback?.playing,
    })}><Icon size={14} /> {playback?.playing ? "Pause cuts" : replay ? "Replay cuts" : "Play cuts"}</button>
    <div className="biz-playback-track">
      <span aria-live={playback?.playing ? "off" : "polite"}>{description}</span>
      <input type="range" min={0} max={count} value={step} aria-label="Cut step"
        aria-valuetext={step ? description : "Before the first cut"}
        onChange={(event) => onChange({ sheetId: sheet.id, step: Number(event.currentTarget.value), playing: false })} />
    </div>
    {playback && <button className="btn btn-ghost biz-icon-btn" type="button" title="Show all cuts"
      aria-label="Show all cuts" onClick={() => onChange(null)}><X size={16} /></button>}
  </div>;
}

function SheetReport({ sheets, category, currency }: { sheets: Sheet[]; category: CutCategory; currency: BusinessProps["settings"]["currency"] }) {
  const [zoom, setZoom] = useState(100);
  const [showCuts, setShowCuts] = useState(true);
  const [playback, setPlayback] = useState<CutPlayback | null>(null);
  const activeCount = sheets.find((sheet) => sheet.id === playback?.sheetId)?.cuts.length ?? 0;
  useEffect(() => {
    if (!playback?.playing || !activeCount) return;
    function pauseWhileHidden() {
      if (document.hidden) setPlayback((current) => current ? { ...current, playing: false } : null);
    }
    const timer = window.setTimeout(() => {
      setPlayback((current) => {
        if (current !== playback) return current;
        const end = playback.step >= activeCount;
        return { ...playback, step: end ? activeCount : playback.step + 1, playing: !end };
      });
    }, 950);
    document.addEventListener("visibilitychange", pauseWhileHidden);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", pauseWhileHidden);
    };
  }, [activeCount, playback]);
  const sums = sheets.reduce((total, sheet) => ({
    used: total.used + sheet.used, purchased: total.purchased + sheet.purchased,
    cost: total.cost + sheet.cost, leftovers: total.leftovers + sheet.leftovers.reduce((sum, piece) => sum + piece.length * piece.width, 0),
  }), { used: 0, purchased: 0, cost: 0, leftovers: 0 });
  const rollCount = sheets.filter((sheet) => sheet.form === "roll").length;

  if (!sheets.length) return <EmptyState title={`No ${category.toLowerCase()} layouts in this scope`}><p>Sheets and rolls from supported configurations appear here after generation.</p></EmptyState>;
  return <>
    <CutTotals values={[
      ["Sheets", sheets.length - rollCount], ...(rollCount ? [["Rolls used", rollCount] as [string, number]] : []),
      ["Purchased area", area(sums.purchased)], ["Used area", area(sums.used)], ["Leftover rectangles", area(sums.leftovers)],
      ["Trim + allowance", area(Math.max(0, sums.purchased - sums.used - sums.leftovers))],
      ["Purchase cost", money(sums.cost, currency)], ["Utilization", utilization(sums.used, sums.purchased)],
    ]} />
    <div className="biz-toolbar biz-no-print">
      <label className="biz-check"><input type="checkbox" checked={showCuts} onChange={(event) => {
        setShowCuts(event.currentTarget.checked);
        setPlayback(null);
      }} /> Show guillotine cut sequence</label>
      <div className="biz-actions">
        <button type="button" className="btn biz-icon-btn" aria-label="Zoom out cutting layout" onClick={() => setZoom((value) => value - 25)} disabled={zoom <= 75}><Minus size={15} /></button>
        <span className="biz-zoom-label">{zoom}%</span>
        <button type="button" className="btn biz-icon-btn" aria-label="Zoom in cutting layout" onClick={() => setZoom((value) => value + 25)} disabled={zoom >= 200}><Plus size={15} /></button>
        <button type="button" className="btn btn-ghost" onClick={() => setZoom(100)} disabled={zoom === 100}>Fit to view</button>
      </div>
    </div>
    <div className="biz-sheet-grid">{sheets.map((sheet, index) => {
      const active = playback?.sheetId === sheet.id ? playback : null;
      return <article className="biz-panel biz-sheet-record" key={sheet.id}>
        <div className="biz-panel-bar"><div><strong>{sheet.form === "roll" ? "Roll section" : "Sheet"} {index + 1}</strong><small> · {sheet.material}</small></div>
          <span className="muted">{physicalSize(sheet.length, sheet.width)}</span></div>
        {showCuts && <PlaybackControls sheet={sheet} playback={active} onChange={setPlayback} />}
        <div className="biz-sheet-viewport" role="region" tabIndex={0} aria-label={`${sheet.material} cutting layout ${index + 1}`}>
          <div className="biz-sheet-art" style={{ width: `${zoom}%` }}><SheetDiagram sheet={sheet} showCuts={showCuts} step={active?.step} /></div>
        </div>
        <div className="biz-sheet-detail">
          <ol className="biz-piece-key" aria-label="Placed pieces">{sheet.placements.map((piece, step) => <li key={piece.id}><b>{step + 1}</b>
            <span>{piece.tag} · {physicalSize(piece.length, piece.width)}{piece.rotated ? " · rotated" : ""}</span><small className="biz-print-only">{piece.id}</small>
          </li>)}</ol>
          <details className="biz-cut-steps biz-no-print"><summary>Piece IDs</summary><ol>{sheet.placements.map((piece) => <li key={piece.id}>{piece.id}</li>)}</ol></details>
          <details className="biz-cut-steps biz-no-print"><summary>Cut instructions ({sheet.cuts.length})</summary><CutInstructions sheet={sheet} /></details>
          <div className="biz-cut-steps biz-print-only"><strong>Cut instructions ({sheet.cuts.length})</strong><CutInstructions sheet={sheet} /></div>
          <p className="biz-stock-detail">{area(sheet.used)} used · {utilization(sheet.used, sheet.purchased)} utilized · {money(sheet.cost, currency)}</p>
        </div>
      </article>;
    })}</div>
  </>;
}

export function CuttingView(props: BusinessProps) {
  const { project, settings, onUpdate, onNotify, readOnly } = props;
  const [scope, setScope] = useState<"project" | "selected">("project");
  const [category, setCategory] = useState<CutCategory>("Aluminum");
  const marked = selectedItems(props);
  const isSelected = scope === "selected" && marked.length > 0;
  const items = isSelected ? marked : project.items;
  const plan = project.plan;
  const isCurrent = plan?.fingerprint === fingerprint(project, settings.cutting, items);
  const title = category === "Aluminum" ? "Aluminum cutting list" : `${category} cutting maps`;
  const sheets = plan?.sheets.filter((sheet) => sheet.category === (category === "Glass" ? "Glass" : "Mesh")) ?? [];
  const canPrint = isCurrent && !plan?.problems.length && (category === "Aluminum" ? Boolean(plan?.bars.length) : sheets.length > 0);

  function generate() {
    const next = generatePlan(project, settings.cutting, items);
    onUpdate((current) => ({ ...current, plan: next }));
    onNotify(next.problems.length ? "Plan generated with items that need attention." : "Cutting plan generated.");
  }

  return <section className="biz-view">
    <div className="biz-no-print">
      <ViewHeading title="Cutting plans" caption="Plan stock purchases and see where each finished piece comes from.">
        <PrintButton label={`Print ${category.toLowerCase()} plan`} disabled={!canPrint} />
        <button type="button" className="btn btn-primary" onClick={generate} disabled={readOnly || items.length === 0}><Scissors size={16} /> Generate cutting plan</button>
      </ViewHeading>
      <div className="biz-toolbar">
        <ScopePicker value={isSelected ? "selected" : "project"} count={marked.length} onChange={setScope} />
        <DemoNotice />
        {plan && <span className={`biz-plan-state ${isCurrent && !plan.problems.length ? "is-current" : "is-stale"}`}>
          {isCurrent && !plan.problems.length ? <CircleCheck size={15} /> : <TriangleAlert size={15} />}
          {!isCurrent ? "Needs regeneration" : plan.problems.length ? "Plan has unplaced pieces" : "Current plan"}
        </span>}
      </div>
      <div className="biz-material-tabs" aria-label="Cutting material">{(Object.keys(tabIcons) as CutCategory[]).map((key) => {
        const Icon = tabIcons[key];
        const count = isCurrent ? key === "Aluminum" ? plan?.bars.length : plan?.sheets.filter((sheet) => sheet.category === (key === "Glass" ? "Glass" : "Mesh")).length : undefined;
        return <button type="button" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}><Icon size={16} />{key}{count !== undefined && <span>{count}</span>}</button>;
      })}</div>
    </div>
    <div className="biz-print">
      <header className="biz-print-only biz-report-heading">
        <h1>{title}</h1><p>{settings.company} · {project.code} · {project.name}{project.demo ? " · Sample project" : ""}</p>
        <p>{isSelected ? items.map((item) => item.tag).join(", ") : "Whole project"} · {briefDate(plan?.created ?? "")}</p><DemoNotice />
      </header>
      {plan && isCurrent ? <>
        <ProblemNotice problems={plan.problems} label="Pieces requiring attention" />
        <ReportElevations items={items} materials={project.materials} settings={settings} />
        {category === "Aluminum" ? <AluminumReport plan={plan} settings={settings} /> : <SheetReport key={`${category}:${plan.created}`} sheets={sheets} category={category} currency={settings.currency} />}
      </> : <EmptyState title={plan ? "This scope needs a new plan" : "Generate your first cutting plan"}>
        <p>{plan ? "The openings, stock settings, or scope changed since this plan was generated." : "Use the current bill of materials to calculate bars, sheets, and roll sections."}</p>
      </EmptyState>}
    </div>
  </section>;
}
