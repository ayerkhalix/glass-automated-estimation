"use client";

import { ArrowUpRight, ChevronDown, Grid2X2, Ruler, Trash2 } from "lucide-react";
import { useId, useState, type RefObject } from "react";
import {
  availableCorners, frameCornerLabels, frameProfiles, hardwareOptions, hardwareRole, hasFixedStops, hasInsertFrame,
  meshOptions, resolveSlidingArrangement, slidingArrangements, supportedPanelTypes, trackOptions,
} from "../../domain/fabrication-options";
import { formatLength, layout, minimumClearance, parseLength } from "../../domain/geometry";
import {
  finishes, glassOptions, money, seriesOptions, type Cell, type Finish, type FrameOptions, type Item, type Material,
  type PanelOptions, type PanelType, type Project, type Scene, type Series, type Settings, type Unit,
} from "../../domain/model";
import styles from "./designer.module.css";
import { oppositeDividerDistance } from "./scene-edit";

const unitLabel = { mm: "mm", in: "in", fraction: "in" } satisfies Record<Unit, string>;
const finishSamples = { White: "#f1f1ed", Black: "#343f3d", Gray: "#929e9b", Silver: "#becac7", Analok: "#716057", Wood: "#a8825d" };
const seriesLabel = (series: Series) => series === "798" || series === "900" ? `${series} Series` : series;
const openingFor = (type: PanelType) => type === "Awning" ? "Top" : type === "Door" || type === "Casement" ? "Left" : "Both";
const hardwareLabels = { lock: "Lock", roller: "Roller", hinge: "Hinge", bracket: "Bracket" } as const;

function LengthField({ label, value, unit, precision, inputRef, apply, preview, rollback }: {
  label: string; value: number; unit: Unit; precision: number; inputRef?: RefObject<HTMLInputElement | null>;
  apply: (length: number) => string | undefined; preview?: (length: number) => void; rollback?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const measurementDescription = useId();
  const formatted = formatLength(value, unit, precision);
  function commit() {
    if (draft === null) return;
    const parsed = parseLength(draft, unit);
    if (parsed === null || !Number.isFinite(parsed)) {
      rollback?.();
      setError(unit === "fraction" ? "Enter decimal or fractional inches." : "Enter a positive length.");
      return;
    }
    const problem = apply(parsed);
    if (problem) rollback?.();
    setError(problem ?? "");
    if (!problem) setDraft(null);
  }
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.measureField}>
        <input ref={inputRef} value={draft ?? formatted} inputMode={unit === "fraction" ? "text" : "decimal"}
          aria-label={label} aria-describedby={measurementDescription}
          aria-invalid={Boolean(error)} onChange={(event) => {
            const value = event.currentTarget.value;
            setDraft(value);
            setError("");
            const parsed = parseLength(value, unit);
            if (parsed !== null) preview?.(parsed);
          }}
          onBlur={commit} onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
            if (event.key === "Escape" && (draft !== null || error)) {
              event.preventDefault(); event.stopPropagation(); rollback?.(); setDraft(null); setError("");
            }
          }} />
        <span aria-hidden="true">{unitLabel[unit]}</span>
      </span>
      <span id={measurementDescription} className={styles.visuallyHidden}>{unit === "mm" ? "Millimeters" : unit === "in" ? "Decimal inches" : "Fractional inches"}</span>
      {error && <small className={styles.fieldError} role="alert">{error}</small>}
    </label>
  );
}

function FinishField({ label = "Finish", finish, onChange, disabled }: {
  label?: string; finish: Finish; onChange: (finish: Finish) => void; disabled?: boolean;
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.finishField}><i style={{ backgroundColor: finishSamples[finish] }} />
        <select value={finish} disabled={disabled} onChange={(event) => onChange(event.currentTarget.value as Finish)}>
          {finishes.map((value) => <option key={value}>{value}</option>)}
        </select>
      </span>
    </label>
  );
}

function MaterialField({ label, value, options, emptyLabel, onChange }: {
  label: string; value?: string; options: Material[]; emptyLabel: string; onChange: (id?: string) => void;
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <select value={value ?? ""} onChange={(event) => onChange(event.currentTarget.value || undefined)}>
        <option value="">{emptyLabel}</option>
        {value && !options.some(({ id }) => id === value) && <option value={value} disabled>Unavailable · {value}</option>}
        {options.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
      </select>
    </label>
  );
}

function FrameFields({ title, series, finish, frame, materials, onChange }: {
  title: string; series: Series; finish: Finish; frame?: FrameOptions; materials: Material[]; onChange: (frame: FrameOptions) => void;
}) {
  const profiles = frameProfiles(materials, series, finish);
  const corners = availableCorners(series, frame?.profile);
  return (
    <details className={styles.detailGroup}>
      <summary>{title}<ChevronDown size={13} aria-hidden="true" /></summary>
      <div className={styles.detailFields}>
        {(profiles.length > 0 || frame?.profile) && <MaterialField label="Frame profile" options={profiles} value={frame?.profile}
          emptyLabel="Standard profile" onChange={(profile) => onChange({ ...frame, profile })} />}
        <label className={styles.field}>
          <span>Corner connection</span>
          <select value={frame?.corner ?? ""} onChange={(event) => onChange({ ...frame, corner: (event.currentTarget.value || undefined) as FrameOptions["corner"] })}>
            <option value="">Series default</option>
            {frame?.corner && !corners.includes(frame.corner) && <option value={frame.corner} disabled>{frameCornerLabels[frame.corner]} · unavailable</option>}
            {corners.map((corner) => <option key={corner} value={corner}>{frameCornerLabels[corner]}</option>)}
          </select>
        </label>
      </div>
    </details>
  );
}

function reselectProfile(frame: FrameOptions | undefined, materials: Material[], series: Series, finish: Finish): FrameOptions | undefined {
  if (!frame?.profile) return frame;
  const current = materials.find(({ id }) => id === frame.profile);
  const replacement = current && frameProfiles(materials, series, finish).find(({ profile }) => profile === current.profile);
  return { ...frame, profile: replacement?.id ?? frame.profile };
}

function PanelControls({ project, item, cell, onCell, onItem }: {
  project: Project; item: Item; cell: Cell; onCell: (patch: Partial<Cell>) => void; onItem: (patch: Partial<Item>) => void;
}) {
  const nested = item.scene.kind === "split";
  const inserted = hasInsertFrame(item, cell);
  const standalone = !nested && !inserted;
  const series = cell.series ?? item.series;
  const finish = cell.finish ?? item.finish;
  const glass = cell.glass ?? item.glass;
  const version = series === item.series ? item.ruleVersion : undefined;
  const types = supportedPanelTypes(series, project.rules, version);
  const supported = types.includes(cell.type);
  const availableSeries = seriesOptions.filter((candidate) => supportedPanelTypes(candidate, project.rules).length > 0);
  const independentFrame = standalone || inserted;
  const frame = standalone ? item.frame : cell.frame;
  const sliding = supported && cell.type === "Sliding";
  const availableTracks = trackOptions(series, project.materials, finish).filter((tracks) => tracks === 2 || independentFrame);
  const fixedStock = sliding && hasFixedStops(project.materials, series, finish);
  const currentTracks = cell.options?.tracks ?? 2;
  const arrangements = sliding && availableTracks.includes(currentTracks)
    ? slidingArrangements(series, cell.panels ?? 2, currentTracks).filter(({ motions }) => fixedStock || !motions.includes("Fixed"))
    : [];
  const arrangement = sliding ? resolveSlidingArrangement(series, cell.panels ?? 2, cell.options) : undefined;
  const screenEligible = arrangements.some(({ id, screen }) => id === arrangement?.id && screen);
  const meshes = meshOptions(project.materials);
  const fittings = (Object.keys(hardwareLabels) as (keyof typeof hardwareLabels)[]).flatMap((field) => {
    const role = supported ? hardwareRole(cell.type, field) : undefined;
    if (!role) return [];
    const options = hardwareOptions(project.materials, role, series, cell.type);
    return options.length || cell.options?.[field] ? [{ field, options }] : [];
  });
  const openingChoices = cell.type === "Sliding" ? ["Both", "Left", "Right"] : cell.type === "Awning" ? ["Top"] : ["Left", "Right"];
  const allowOpening = supported && (cell.type === "Awning" || cell.type === "Casement" || cell.type === "Door" || sliding && !cell.options?.arrangement);

  function changeSeries(next: Series) {
    const applicable = supportedPanelTypes(next, project.rules);
    const type = applicable.includes(cell.type) ? cell.type : applicable[0];
    if (!type) return;
    const patch: Partial<Cell> = {
      type, opening: type === cell.type ? cell.opening : openingFor(type), frame: undefined,
      options: undefined, mesh: undefined, panels: type === "Sliding" ? cell.panels : undefined,
    };
    if (standalone) onItem({ series: next, ruleVersion: undefined, frame: undefined, scene: { ...cell, ...patch, series: undefined } });
    else onCell({ ...patch, series: next, finish, glass });
  }

  function changeType(type: PanelType) {
    onCell({
      type, opening: openingFor(type), options: undefined, mesh: undefined, panels: type === "Sliding" ? cell.panels : undefined,
    });
  }

  function changeFinish(value: Finish) {
    const nextFrame = reselectProfile(frame, project.materials, series, value);
    if (standalone) onItem({ finish: value, frame: nextFrame, scene: { ...cell, finish: undefined } });
    else onCell({ finish: value, frame: nextFrame });
  }

  function setOptions(options: Partial<PanelOptions>) {
    onCell({ options: { ...cell.options, ...options } });
  }

  const direction = allowOpening && (
    <label className={styles.field}>
      <span>Opening direction</span>
      <select value={cell.opening} onChange={(event) => onCell({ opening: event.currentTarget.value as Cell["opening"] })}>
        {!openingChoices.includes(cell.opening) && <option value={cell.opening} disabled>{cell.opening} · unavailable</option>}
        {openingChoices.map((choice) => <option key={choice}>{choice}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <div className={styles.fieldsPair}>
        <label className={styles.field}>
          <span>Series</span>
          <select value={series} onChange={(event) => changeSeries(event.currentTarget.value as Series)}>
            {!availableSeries.includes(series) && <option value={series} disabled>{seriesLabel(series)} · unavailable</option>}
            {availableSeries.map((candidate) => <option key={candidate} value={candidate}>{seriesLabel(candidate)}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          <span>Panel type</span>
          <select value={cell.type} onChange={(event) => changeType(event.currentTarget.value as PanelType)}>
            {!supported && <option value={cell.type} disabled>{cell.type} · unavailable</option>}
            {types.map((type) => <option key={type}>{type}</option>)}
          </select>
        </label>
      </div>
      {!supported ? <p className={styles.fieldError}>This series and panel type need a fabrication rule. Choose a supported combination to calculate materials.</p> : <>
        {sliding ? (
          <div className={styles.fieldsPair}>
            <label className={styles.field}>
              <span>Panel count</span>
              <select value={cell.panels ?? 2} onChange={(event) => onCell({
                panels: Number(event.currentTarget.value) as Cell["panels"], options: { ...cell.options, arrangement: undefined, screen: undefined },
              })}>
                {[2, 3, 4].map((count) => <option key={count} value={count}>{count} panels</option>)}
              </select>
            </label>
            {direction}
          </div>
        ) : direction}
        <div className={styles.fieldsPair}>
          {!independentFrame && cell.type === "Fixed"
            ? <FinishField label="Shared finish" finish={item.finish} onChange={changeFinish} disabled />
            : <FinishField finish={finish} onChange={changeFinish} />}
          {cell.type === "Screen" ?
            <MaterialField label="Mesh" options={meshes} value={cell.options?.screen ?? cell.mesh} emptyLabel="Default mesh"
              onChange={(screen) => onCell({ mesh: undefined, options: { ...cell.options, screen } })} /> :
            <label className={styles.field}>
              <span>Glass</span>
              <select value={glass} onChange={(event) => {
                const value = event.currentTarget.value as Item["glass"];
                if (standalone) onItem({ glass: value, scene: { ...cell, glass: undefined } });
                else onCell({ glass: value });
              }}>
                {glassOptions.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>}
        </div>
        {cell.type !== "Screen" && <label className={styles.field}>
          <span>French grid</span>
          <select value={cell.decorative ?? 0} onChange={(event) => onCell({ decorative: Number(event.currentTarget.value) })}>
            <option value={0}>None</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((bars) => <option key={bars} value={bars}>{bars + 1} × {bars + 1} grid</option>)}
          </select>
        </label>}
        {sliding && <details className={styles.detailGroup}>
          <summary>Tracks and arrangement<ChevronDown size={13} aria-hidden="true" /></summary>
          <div className={styles.detailFields}>
            <label className={styles.field}>
              <span>Tracks</span>
              <select value={cell.options?.tracks ?? 2} onChange={(event) => setOptions({
                tracks: Number(event.currentTarget.value) as PanelOptions["tracks"], arrangement: undefined, screen: undefined,
              })}>
                {cell.options?.tracks && !availableTracks.includes(cell.options.tracks) && <option value={cell.options.tracks} disabled>{cell.options.tracks} tracks · unavailable</option>}
                {availableTracks.map((tracks) => <option key={tracks} value={tracks}>{tracks} tracks</option>)}
              </select>
            </label>
            <label className={styles.field}>
              <span>Panel arrangement</span>
              <select value={cell.options?.arrangement ?? ""} onChange={(event) => {
                const value = event.currentTarget.value;
                const permitsScreen = arrangements.find(({ id }) => id === value)?.screen;
                setOptions({ arrangement: value || undefined, screen: permitsScreen ? cell.options?.screen : undefined });
              }}>
                <option value="">Series default</option>
                {cell.options?.arrangement && !arrangements.some(({ id }) => id === cell.options?.arrangement) &&
                  <option value={cell.options.arrangement} disabled>Unavailable arrangement</option>}
                {arrangements.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {(screenEligible || cell.options?.screen) && <MaterialField label="Sliding screen mesh" value={cell.options?.screen}
              options={screenEligible ? meshes : []} emptyLabel="No screen" onChange={(screen) => setOptions({ screen })} />}
          </div>
        </details>}
        {fittings.length > 0 && <details className={styles.detailGroup}>
          <summary>Hardware<ChevronDown size={13} aria-hidden="true" /></summary>
          <div className={styles.detailFields}>
            {fittings.map(({ field, options }) => <MaterialField key={field} label={hardwareLabels[field]} value={cell.options?.[field]}
              options={options} emptyLabel={field === "bracket" ? "No bracket" : "Series default"} onChange={(value) => setOptions({ [field]: value })} />)}
          </div>
        </details>}
        {nested && series === item.series && <label className={styles.frameToggle}>
          <input type="checkbox" checked={inserted} onChange={(event) => onCell({
            frame: event.currentTarget.checked ? {} : undefined, finish: event.currentTarget.checked ? finish : undefined,
          })} /> Independent insert frame
        </label>}
        {independentFrame && <FrameFields title={standalone ? "Frame connection" : "Insert frame connection"}
          series={series} finish={finish} frame={frame} materials={project.materials}
          onChange={(next) => standalone ? onItem({ frame: next }) : onCell({ frame: next })} />}
      </>}
    </>
  );
}

export function Properties({ project, item, selected, unit, settings, widthRef, heightRef, cost, applyItem, applyDimension, cancelDimension, applyCell, moveDivider, removeDivider, editMaterials, installMaterials, readOnly }: {
  project: Project; item: Item; selected: Scene; unit: Unit; settings: Settings; widthRef: RefObject<HTMLInputElement | null>;
  heightRef: RefObject<HTMLInputElement | null>; cost: number | undefined;
  applyItem: (patch: Partial<Item>) => string | undefined; applyCell: (patch: Partial<Cell>) => string | undefined;
  applyDimension: (axis: "width" | "height", length: number, preview?: boolean) => string | undefined;
  cancelDimension: (axis: "width" | "height") => void;
  moveDivider: (length: number, edge?: "start" | "end") => string | undefined;
  removeDivider: () => void; editMaterials: () => void; installMaterials?: () => void; readOnly?: boolean;
}) {
  const drawing = layout(item, project.materials);
  const cell = selected.kind === "cell" ? drawing.cells.find(({ id }) => id === selected.id) : undefined;
  const divider = selected.kind === "split" ? drawing.dividers.find(({ id }) => id === selected.id) : undefined;
  const nested = item.scene.kind === "split";
  const vertical = divider?.split.axis === "vertical";
  const length = (mm: number) => formatLength(mm, unit, settings.fraction);
  const [configuration, setConfiguration] = useState(true);
  const [error, setError] = useState("");
  const itemChange = (patch: Partial<Item>) => setError(applyItem(patch) ?? "");
  const cellChange = (patch: Partial<Cell>) => setError(applyCell(patch) ?? "");
  const outerHasRule = supportedPanelTypes(item.series, project.rules, item.ruleVersion).length > 0;

  return (
    <>
      <header className={styles.panelHeader}>
        <div><h2>Properties</h2><p>{item.tag} <span aria-hidden="true">·</span> {item.location || item.description}</p></div>
      </header>
      <fieldset className={styles.propertyFields} disabled={readOnly}>
        <section className={styles.propertySection}>
          <h3><Ruler size={14} /> Opening dimensions</h3>
          <div className={styles.fieldsPair}>
            <LengthField key={`${item.id}-width-${unit}`} label="Width" value={item.width} unit={unit}
              precision={settings.fraction} inputRef={widthRef} apply={(value) => applyDimension("width", value)}
              preview={(value) => applyDimension("width", value, true)} rollback={() => cancelDimension("width")} />
            <LengthField key={`${item.id}-height-${unit}`} label="Height" value={item.height} unit={unit}
              precision={settings.fraction} inputRef={heightRef} apply={(value) => applyDimension("height", value)}
              preview={(value) => applyDimension("height", value, true)} rollback={() => cancelDimension("height")} />
          </div>
          <p className={styles.hint}>Outside edge to outside edge</p>
        </section>
        {divider ? (
          <section className={styles.propertySection}>
            <h3><Grid2X2 size={14} /> {vertical ? "Vertical" : "Horizontal"} divider</h3>
            <div className={styles.fieldsPair}>
              <LengthField key={`${selected.id}-start-${unit}`} label="Centerline position" value={divider.position} unit={unit}
                precision={settings.fraction} apply={(value) => moveDivider(value)} />
              <LengthField key={`${selected.id}-end-${unit}`} label={vertical ? "From right edge" : "From bottom edge"}
                value={oppositeDividerDistance(item, divider)} unit={unit} precision={settings.fraction} apply={(value) => moveDivider(value, "end")} />
            </div>
            <p className={styles.hint}>Centerline measured from the {vertical ? "left" : "top"} edge. Either field positions the divider in the full opening.</p>
            <button className={styles.textButton} type="button" onClick={removeDivider}><Trash2 size={15} /> Remove divider and keep {vertical ? "left" : "top"} layout</button>
            <FinishField label="Shared frame finish" finish={item.finish} onChange={(finish) => itemChange({
              finish, frame: reselectProfile(item.frame, project.materials, item.series, finish),
            })} />
            {outerHasRule && <FrameFields title="Outer frame connection" series={item.series} finish={item.finish}
              frame={item.frame} materials={project.materials} onChange={(frame) => itemChange({ frame })} />}
          </section>
        ) : selected.kind === "cell" && (
          <section className={styles.propertySection}>
            <button className={styles.sectionButton} type="button" onClick={() => setConfiguration(!configuration)}
              aria-expanded={configuration}><Grid2X2 size={14} /> {nested ? "Panel configuration" : "Configuration"}<span className={styles.sectionIndicator}>{configuration ? "−" : "+"}</span></button>
            {configuration && (
              <>
                <PanelControls key={selected.id} project={project} item={item} cell={selected} onCell={cellChange} onItem={itemChange} />
                {cell && nested && <div className={styles.hint}>
                  <p>Carrier opening {length(cell.clearWidth)} × {length(cell.clearHeight)} {unitLabel[unit]}</p>
                  {cell.frameInset > 0 && <p>Inside insert {length(cell.clearWidth - 2 * cell.frameInset)} × {length(cell.clearHeight - 2 * cell.frameInset)} {unitLabel[unit]}</p>}
                </div>}
              </>
            )}
          </section>
        )}
        <section className={styles.propertySection}>
          <div className={styles.fieldsPair}>
            <label className={styles.field}>
              <span>Quantity</span>
              <input type="number" min={1} max={100} key={`${item.id}-qty-${item.quantity}`} defaultValue={item.quantity}
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (!Number.isInteger(value) || value < 1 || value > 100) {
                    event.currentTarget.value = String(item.quantity);
                    setError("Enter a whole quantity from 1 to 100.");
                  } else itemChange({ quantity: value });
                }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
            </label>
            <label className={styles.field}>
              <span>Item tag</span>
              <input key={`${item.id}-tag-${item.tag}`} defaultValue={item.tag} maxLength={24}
                onBlur={(event) => { const value = event.currentTarget.value.trim(); if (value) itemChange({ tag: value }); else event.currentTarget.value = item.tag; }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
            </label>
          </div>
          {error && <p className={styles.fieldError} role="alert">{error}</p>}
        </section>
      </fieldset>
      <div className={styles.estimateFoot}>
        <div><span>Item material estimate</span><strong aria-live="polite">{cost === undefined ? "—" : money(cost, settings.currency)}</strong></div>
        <button type="button" className={styles.textButton} onClick={editMaterials}>Edit materials <ArrowUpRight size={13} /></button>
        {installMaterials && !readOnly && <button type="button" className={styles.textButton} onClick={installMaterials}>Add demo profiles and hardware</button>}
      </div>
    </>
  );
}

export const clearanceDescription = `Keep at least ${minimumClearance} mm of clear opening in each panel.`;
