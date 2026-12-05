"use client";

import {
  Columns2, Copy, Equal, Hand, List, Maximize, Minus, MousePointer2, PanelLeftOpen, Plus, Redo2, Rows2, SlidersHorizontal, Undo2, X,
} from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { formatLength, layout } from "../../domain/geometry";
import { resolveSlidingArrangement } from "../../domain/fabrication-options";
import type { Cell, Estimate, Item, Project, ProjectPatch, Settings, Split, Unit } from "../../domain/model";
import { duplicateItem } from "../../domain/transactions";
import { Elevation, InteractiveElevation } from "./elevation";
import { Properties, clearanceDescription } from "./inspector";
import { designName, equalize, findNode, firstCell, oppositeDividerDistance, positionDivider, splitPanel, updateNode } from "./scene-edit";
import { DesignerTakeoff } from "./takeoff";
import styles from "./designer.module.css";

export type DesignerProps = {
  project: Project;
  item: Item | null;
  onUpdate: (patch: ProjectPatch) => void;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onEditMaterials: () => void;
  settings: Settings;
  estimate: Estimate;
  readOnly?: boolean;
  onInstallFabricationMaterials?: () => void;
};
type History = { past: Item[]; future: Item[] };
type Point = { x: number; y: number };
type Axis = "width" | "height";
type Drag =
  | { mode: "pan"; pointer: number; start: Point; pan: Point }
  | { mode: "divider"; pointer: number; start: number; at: number; vertical: boolean; id: string; original: Item; changed: boolean };

const emptyHistory: History = { past: [], future: [] };
const units = { mm: "Millimeters", in: "Decimal inches", fraction: "Fractional inches" } satisfies Record<Unit, string>;

function Tool({ label, children, onClick, disabled, pressed }: {
  label: string; children: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean;
}) {
  return <button type="button" className={styles.iconButton} aria-label={label} aria-pressed={pressed}
    title={label} onClick={onClick} disabled={disabled}>{children}</button>;
}

function UnitControl({ unit, onChange, mobile = false }: { unit: Unit; onChange: (unit: Unit) => void; mobile?: boolean }) {
  return (
    <label className={`${styles.unitControl} ${mobile ? styles.mobileUnit : styles.toolbarUnit}`}>
      <span className={styles.visuallyHidden}>Drawing units</span>
      <select value={unit} onChange={(event) => onChange(event.currentTarget.value as Unit)}>
        {(Object.keys(units) as Unit[]).map((key) => <option key={key} value={key}>{units[key]}</option>)}
      </select>
    </label>
  );
}

function ItemList({ project, selected, unit, precision, onSelect, onAdd, duplicate, readOnly }: {
  project: Project; selected?: Item; unit: Unit; precision: number; onSelect: (id: string) => void;
  onAdd: () => void; duplicate: () => void; readOnly?: boolean;
}) {
  const suffix = unit === "mm" ? "mm" : "in";
  const format = (value: number) => formatLength(value, unit, precision);
  return (
    <>
      <header className={styles.panelHeader}>
        <div><h2>Project items <span className={styles.count}>{project.items.length}</span></h2><p>Select an opening to edit</p></div>
        <Tool label="Add item" disabled={readOnly} onClick={onAdd}><Plus size={17} /></Tool>
      </header>
      <div className={styles.itemList}>
        {project.items.map((candidate) => (
          <button type="button" key={candidate.id} className={styles.itemButton} aria-pressed={candidate.id === selected?.id}
            onClick={() => onSelect(candidate.id)}>
            <span className={styles.itemPreview}><Elevation item={candidate} materials={project.materials} compact /></span>
            <span className={styles.itemText}>
              <strong>{candidate.tag} <span>{candidate.location || candidate.description}</span></strong>
              <span className={styles.itemSpec}>{format(candidate.width)} × {format(candidate.height)} {suffix}</span>
              <span className={styles.itemDetail}>{designName(candidate.scene)} <i aria-hidden="true">·</i> Qty {candidate.quantity}</span>
            </span>
          </button>
        ))}
      </div>
      {!readOnly && selected && <footer className={styles.listFooter}>
        <button className={styles.outlineButton} type="button" onClick={duplicate}><Copy size={14} /> Duplicate item</button>
      </footer>}
    </>
  );
}

function SelectedDesigner({ project, item, onUpdate, onSelect, onAdd, onEditMaterials, settings, estimate, readOnly, onInstallFabricationMaterials }: DesignerProps & { item: Item }) {
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [histories, setHistories] = useState<Record<string, History>>({});
  const [unitOverride, setUnitOverride] = useState<Unit>();
  const [mobilePanel, setMobilePanel] = useState<"items" | "properties" | null>(null);
  const [panTool, setPanTool] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [message, setMessage] = useState("");
  const [openSash, setOpenSash] = useState<string>();
  const svgRef = useRef<SVGSVGElement>(null);
  const drawingRef = useRef<SVGGElement>(null);
  const widthRef = useRef<HTMLInputElement>(null);
  const heightRef = useRef<HTMLInputElement>(null);
  const itemsPane = useRef<HTMLElement>(null);
  const propertiesPane = useRef<HTMLElement>(null);
  const panelTrigger = useRef<HTMLElement | SVGElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const dimensionEdit = useRef<{ itemId: string; axis: Axis; original: number } | null>(null);
  const unit = unitOverride ?? settings.unit;
  const history = histories[item.id] ?? emptyHistory;
  const selected = findNode(item.scene, selections[item.id] ?? "") ?? firstCell(item.scene);
  const geometry = layout(item, project.materials);
  const itemIssue = estimate.problems.find((problem) => problem.itemId === item.id);
  const sliding = !geometry.problems.length && selected.kind === "cell" && selected.type === "Sliding"
    ? resolveSlidingArrangement(selected.series ?? item.series, selected.panels, selected.options) : undefined;
  const sashKey = sliding ? `${item.id}:${selected.id}:${sliding.id}` : undefined;
  const previewOpen = sashKey !== undefined && openSash === sashKey;

  function select(nodeId: string) {
    setSelections((current) => ({ ...current, [item.id]: nodeId }));
    if (nodeId !== selected.id) setOpenSash(undefined);
    setMessage("");
  }

  function fit() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function changePanel(panel: "items" | "properties" | null, focusSheet = true) {
    setMobilePanel(panel);
    if (!window.matchMedia("(max-width: 640px)").matches) return;
    if (!panel) {
      requestAnimationFrame(() => panelTrigger.current?.focus());
      return;
    }
    if (!mobilePanel && (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement)) {
      panelTrigger.current = document.activeElement;
    }
    if (focusSheet) requestAnimationFrame(() => {
      (panel === "items" ? itemsPane.current : propertiesPane.current)?.querySelector("button")?.focus();
    });
  }

  function chooseItem(itemId: string) {
    onSelect(itemId);
    setOpenSash(undefined);
    changePanel(null);
    setMessage("");
    fit();
  }

  function record(before: Item) {
    setHistories((current) => ({
      ...current, [before.id]: { past: [...(current[before.id]?.past ?? []), before].slice(-60), future: [] },
    }));
  }

  function replace(next: Item) {
    setOpenSash(undefined);
    onUpdate((current) => ({ ...current, items: current.items.map((candidate) => candidate.id === next.id ? next : candidate) }));
  }

  function apply(patch: Partial<Item>): string | undefined {
    if (readOnly) return "This workspace is read-only.";
    if (Object.entries(patch).every(([property, value]) => item[property as keyof Item] === value)) return;
    const next: Item = { ...item, ...patch };
    if (patch.scene || patch.width !== undefined || patch.height !== undefined || patch.frame || patch.finish || patch.series) {
      const issues = layout(next, project.materials).problems;
      if (issues.length) return issues[0].message;
    }
    record(item);
    replace(next);
    setMessage("");
  }

  function applyDimension(axis: Axis, length: number, preview = false): string | undefined {
    if (readOnly) return "This workspace is read-only.";
    const active = dimensionEdit.current;
    const original = active?.itemId === item.id && active.axis === axis ? active.original : item[axis];
    const next = { ...item, [axis]: length };
    const problems = layout(next, project.materials).problems;
    if (problems.length) return problems[0].message;
    if (preview) dimensionEdit.current = { itemId: item.id, axis, original };
    else {
      dimensionEdit.current = null;
      if (original !== length) record({ ...item, [axis]: original });
    }
    if (item[axis] !== length) replace(next);
    setMessage("");
  }

  function cancelDimension(axis: Axis) {
    const active = dimensionEdit.current;
    if (active?.itemId !== item.id || active.axis !== axis) return;
    dimensionEdit.current = null;
    if (item[axis] !== active.original) replace({ ...item, [axis]: active.original });
  }

  function editCell(patch: Partial<Cell>) {
    if (selected.kind !== "cell") return "Select a panel to edit its configuration.";
    const scene = updateNode(item.scene, selected.id, (node) => node.kind === "cell" ? { ...node, ...patch } : node);
    const description = item.description === designName(item.scene) ? designName(scene) : item.description;
    return apply({ scene, description });
  }

  function addDivider(axis: Split["axis"]) {
    if (selected.kind !== "cell") return;
    const next = splitPanel(item, selected.id, axis);
    const divider = layout(next, project.materials).dividers.find((candidate) => candidate.split.first.id === selected.id);
    const problem = apply({ scene: next.scene });
    if (problem) setMessage(problem);
    else if (divider) select(divider.id);
  }

  function applyEqual() {
    const problem = apply({ scene: equalize(item.scene) });
    if (problem) setMessage(problem);
  }

  function removeDivider() {
    if (selected.kind !== "split") return;
    const problem = apply({ scene: updateNode(item.scene, selected.id, () => selected.first) });
    if (problem) setMessage(problem);
    else select(firstCell(selected.first).id);
  }

  function moveDivider(position: number, edge: "start" | "end" = "start") {
    if (selected.kind !== "split") return "Select a divider to edit its position.";
    const divider = geometry.dividers.find((candidate) => candidate.id === selected.id);
    if (!divider) return "Resolve the opening dimensions before moving the divider.";
    const target = edge === "end" ? oppositeDividerDistance(item, divider, position) : position;
    const next = positionDivider(item, selected.id, target, false, project.materials);
    if (!next) return clearanceDescription;
    return apply({ scene: next.scene });
  }

  function dividerKey(dividerId: string, movement: number) {
    if (readOnly) return;
    const divider = geometry.dividers.find(({ id }) => id === dividerId);
    if (!divider) return;
    const next = positionDivider(item, dividerId, divider.position + movement, true, project.materials);
    if (next) {
      apply({ scene: next.scene });
      select(dividerId);
    }
  }

  function duplicate() {
    if (readOnly) return;
    const copy = duplicateItem(item, project.items);
    onUpdate((current) => {
      const position = current.items.findIndex(({ id }) => id === item.id);
      return { ...current, items: [...current.items.slice(0, position + 1), copy, ...current.items.slice(position + 1)] };
    });
    chooseItem(copy.id);
  }

  function undo() {
    if (readOnly || !history.past.length) return;
    const previous = history.past.at(-1);
    if (!previous) return;
    setHistories({ ...histories, [item.id]: { past: history.past.slice(0, -1), future: [item, ...history.future] } });
    replace(previous);
    setMessage("");
  }

  function redo() {
    if (readOnly || !history.future.length) return;
    const [next, ...future] = history.future;
    setHistories({ ...histories, [item.id]: { past: [...history.past, item], future } });
    replace(next);
    setMessage("");
  }

  function shortcuts(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && mobilePanel) {
      changePanel(null);
      return;
    }
    if (event.key === "Tab" && mobilePanel && window.matchMedia("(max-width: 640px)").matches) {
      const pane = mobilePanel === "items" ? itemsPane.current : propertiesPane.current;
      const controls = Array.from(pane?.querySelectorAll<HTMLElement>("button, input, select, summary") ?? [])
        .filter((control) => !control.matches(":disabled") && control.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    }
  }

  function location(event: PointerEvent<SVGElement>, matrixElement: SVGGraphicsElement | null): Point | null {
    const matrix = matrixElement?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  function openingPosition(event: PointerEvent<SVGElement>, vertical: boolean) {
    const point = location(event, drawingRef.current);
    const data = drawingRef.current?.dataset;
    if (!point || !data) return null;
    return ((vertical ? point.x : point.y) - Number(vertical ? data.originX : data.originY)) / Number(data.mmScale);
  }

  function dividerDown(event: PointerEvent<SVGGElement>, dividerId: string) {
    if (panTool || readOnly || event.button !== 0 || drag.current || !svgRef.current) return;
    const divider = geometry.dividers.find(({ id }) => id === dividerId);
    if (!divider) return;
    const vertical = divider.split.axis === "vertical";
    const start = openingPosition(event, vertical);
    if (start === null) return;
    event.preventDefault();
    event.stopPropagation();
    select(dividerId);
    drag.current = { mode: "divider", pointer: event.pointerId, start, at: divider.position, vertical, id: dividerId, original: item, changed: false };
    svgRef.current.setPointerCapture(event.pointerId);
  }

  function stageDown(event: PointerEvent<SVGSVGElement>) {
    if (!panTool || event.button !== 0 || drag.current) return;
    const start = location(event, svgRef.current);
    if (!start) return;
    event.preventDefault();
    drag.current = { mode: "pan", pointer: event.pointerId, start, pan };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function stageMove(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (active.mode === "pan") {
      const point = location(event, svgRef.current);
      if (point) setPan({
        x: Math.max(-1000, Math.min(1000, active.pan.x + point.x - active.start.x)),
        y: Math.max(-1000, Math.min(1000, active.pan.y + point.y - active.start.y)),
      });
      return;
    }
    const position = openingPosition(event, active.vertical);
    if (position === null || Math.abs(position - active.start) < 1 && !active.changed) return;
    const next = positionDivider(active.original, active.id, active.at + position - active.start, true, project.materials);
    if (!next) return;
    if (active.changed || next !== active.original) {
      replace(next);
      active.changed = next !== active.original;
    }
  }

  function stageUp(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointer) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (active.mode === "divider" && active.changed) record(active.original);
  }

  function focusDimension(axis: "width" | "height") {
    if (readOnly) return;
    changePanel("properties", false);
    requestAnimationFrame(() => {
      const input = axis === "width" ? widthRef.current : heightRef.current;
      input?.focus();
      input?.select();
    });
  }

  function zoomBy(amount: number) {
    setZoom((previous) => Math.max(0.5, Math.min(3, Math.round((previous + amount) * 100) / 100)));
  }

  return (
    <div className={styles.designer} onKeyDown={shortcuts} data-mobile-panel={mobilePanel ?? "drawing"}>
      <div className={styles.mobileChooser}>
        <button type="button" className={styles.outlineButton} aria-expanded={mobilePanel === "items"} aria-controls="designer-items"
          onClick={() => changePanel(mobilePanel === "items" ? null : "items")}><List size={16} /> Items</button>
        <button type="button" className={styles.outlineButton} aria-expanded={mobilePanel === "properties"} aria-controls="designer-properties"
          onClick={() => changePanel(mobilePanel === "properties" ? null : "properties")}><SlidersHorizontal size={16} /> Properties</button>
        <UnitControl unit={unit} onChange={setUnitOverride} mobile />
      </div>
      {mobilePanel && <button type="button" className={styles.sheetBackdrop} tabIndex={-1} aria-label="Close designer panel" onClick={() => changePanel(null)} />}
      <aside ref={itemsPane} id="designer-items" className={styles.itemPane} aria-label="Designer items">
        <div className={styles.closeSheet}><Tool label="Close item list" onClick={() => changePanel(null)}><X size={17} /></Tool></div>
        <ItemList project={project} selected={item} unit={unit} precision={settings.fraction} onSelect={chooseItem}
          onAdd={() => { changePanel(null); onAdd(); }} duplicate={duplicate} readOnly={readOnly} />
      </aside>
      <section className={styles.workspace} aria-label="Elevation workspace">
        <div className={styles.toolbar} role="group" aria-label="Designer tools">
          <div className={styles.toolGroup}>
            <Tool label="Select panels" pressed={!panTool} onClick={() => setPanTool(false)}><MousePointer2 size={16} /></Tool>
            <Tool label="Pan drawing" pressed={panTool} onClick={() => setPanTool(true)}><Hand size={16} /></Tool>
          </div>
          <div className={styles.toolGroup}>
            <Tool label="Add vertical divider" disabled={readOnly || selected.kind !== "cell"} onClick={() => addDivider("vertical")}><Columns2 size={17} /></Tool>
            <Tool label="Add horizontal divider" disabled={readOnly || selected.kind !== "cell"} onClick={() => addDivider("horizontal")}><Rows2 size={17} /></Tool>
            <Tool label="Space dividers equally" disabled={readOnly || !geometry.dividers.length} onClick={applyEqual}><Equal size={17} /></Tool>
          </div>
          <div className={styles.toolGroup}>
            <Tool label="Undo designer change" disabled={readOnly || !history.past.length} onClick={undo}><Undo2 size={17} /></Tool>
            <Tool label="Redo designer change" disabled={readOnly || !history.future.length} onClick={redo}><Redo2 size={17} /></Tool>
          </div>
          <UnitControl unit={unit} onChange={setUnitOverride} />
        </div>
        <div className={styles.drawingStage}>
          <div className={styles.drawingTitle}>
            <strong>{item.tag} <span>{item.location || item.description}</span></strong>
            <span className={styles.sheetLabel}>Front elevation</span>
          </div>
          {sashKey && <button type="button" className={`${styles.outlineButton} ${styles.sashPreview}`} aria-pressed={previewOpen}
            aria-label="Sliding sash preview" onClick={() => setOpenSash(previewOpen ? undefined : sashKey)}>
            <PanelLeftOpen size={15} /> {previewOpen ? "Close sash" : "Preview slide"}
          </button>}
          <div className={styles.drawingViewport} data-pan={panTool}>
            <InteractiveElevation item={item} materials={project.materials} unit={unit} precision={settings.fraction} zoom={zoom} pan={pan}
              selected={selected.id} openSash={previewOpen} onSelect={select} svgRef={svgRef} drawingRef={drawingRef}
              onDividerDown={dividerDown} onDividerKey={dividerKey} onDimension={readOnly ? undefined : focusDimension}
              onPreviewDimension={readOnly ? undefined : (axis, value) => applyDimension(axis, value, true)}
              onCommitDimension={readOnly ? undefined : applyDimension}
              onCancelDimension={readOnly ? undefined : cancelDimension}
              onStageDown={stageDown} onStageMove={stageMove} onStageUp={stageUp} />
          </div>
          <div className={styles.stageFooter}>
            <span className={styles.drawingNote}>Opening dimensions · {unit === "mm" ? "mm" : "in"}<small>Profile widths are illustrative</small></span>
            <div className={styles.zoomControls} role="group" aria-label="Drawing zoom">
              <Tool label="Zoom out" disabled={zoom <= 0.5} onClick={() => zoomBy(-0.25)}><Minus size={15} /></Tool>
              <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
              <Tool label="Zoom in" disabled={zoom >= 3} onClick={() => zoomBy(0.25)}><Plus size={15} /></Tool>
              <Tool label="Fit to view" onClick={fit}><Maximize size={15} /></Tool>
            </div>
          </div>
        </div>
        <footer className={styles.drawingStatus}>
          {message || geometry.problems[0] || itemIssue
            ? <span className={styles.fieldError} role="status">{message || geometry.problems[0]?.message || itemIssue?.message}</span>
            : <><span className={styles.statusDot} /> <span>{previewOpen ? "Sliding direction preview" : selected.kind === "split" ? "Divider centerline selected" : `${selected.type} panel selected`}</span></>}
        </footer>
      </section>
      <aside ref={propertiesPane} id="designer-properties" className={styles.inspector} aria-label="Designer properties">
        <div className={styles.closeSheet}><Tool label="Close properties" onClick={() => changePanel(null)}><X size={17} /></Tool></div>
        <Properties key={item.id} project={project} item={item} selected={selected} unit={unit} settings={settings}
          widthRef={widthRef} heightRef={heightRef} cost={itemIssue ? undefined : estimate.byItem[item.id]} applyItem={apply}
          applyDimension={applyDimension} cancelDimension={cancelDimension} applyCell={editCell} moveDivider={moveDivider}
          removeDivider={removeDivider} editMaterials={onEditMaterials} installMaterials={onInstallFabricationMaterials} readOnly={readOnly} />
      </aside>
      <DesignerTakeoff project={project} item={item} settings={settings} estimate={estimate}
        selectedCellId={selected.kind === "cell" ? selected.id : undefined} />
    </div>
  );
}

export function Designer(props: DesignerProps) {
  if (props.item) return <SelectedDesigner {...props} item={props.item} />;
  return (
    <section className={styles.empty}>
      <div><h2>Create an opening</h2><p>Add an item to draw its elevation and estimate the materials.</p>
        {!props.readOnly && <button type="button" className={styles.outlineButton} onClick={props.onAdd}><Plus size={17} /> Add item</button>}
      </div>
    </section>
  );
}
