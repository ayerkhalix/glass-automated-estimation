"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { formatLength, layout, parseLength } from "../../domain/geometry";
import { frameSpec, frenchGridDimensions, hasInsertFrame, resolveSlidingArrangement } from "../../domain/fabrication-options";
import type { Cell, Finish, Item, Material, Series, Unit } from "../../domain/model";
import styles from "./designer.module.css";
import inksStyles from "./elevation.module.css";

const finishInks: Record<Finish, { surface: string; edge: string; highlight: string }> = {
  White: { surface: "#f0f1ee", edge: "#40514f", highlight: "#fff" },
  Black: { surface: "#303938", edge: "#182524", highlight: "#677571" },
  Gray: { surface: "#8f9b98", edge: "#455552", highlight: "#b8c2bf" },
  Silver: { surface: "#bcc9c6", edge: "#657571", highlight: "#f0f5f4" },
  Analok: { surface: "#71635a", edge: "#443930", highlight: "#a79889" },
  Wood: { surface: "#a88058", edge: "#694c32", highlight: "#c6a479" },
};

type Box = { x: number; y: number; width: number; height: number };
type Axis = "width" | "height";
type CanvasEdit = { axis: Axis; value: string; initial: string; x: number; y: number; error?: string };
export type ElevationProps = { item: Item; materials?: Material[]; compact?: boolean; unit?: Unit; className?: string };
type InteractiveProps = {
  selected?: string;
  openSash?: boolean;
  bottomInspection?: { x: number; width: number };
  drawingRef: Ref<SVGGElement>;
  onSelect: (id: string) => void;
  onDividerDown: (event: PointerEvent<SVGGElement>, id: string) => void;
  onDividerKey: (id: string, movement: number) => void;
  onDimension?: (axis: Axis, label: SVGGElement) => void;
};
type DrawingProps = ElevationProps & InteractiveProps & {
  precision?: number;
  zoom: number;
  pan: { x: number; y: number };
  svgRef: Ref<SVGSVGElement>;
  onStageDown: (event: PointerEvent<SVGSVGElement>) => void;
  onStageMove: (event: PointerEvent<SVGSVGElement>) => void;
  onStageUp: (event: PointerEvent<SVGSVGElement>) => void;
  onPreviewDimension?: (axis: Axis, millimeters: number) => void;
  onCommitDimension?: (axis: Axis, millimeters: number) => string | undefined;
  onCancelDimension?: (axis: Axis) => void;
};

const widthOfStage = 660;
const heightOfStage = 424;
const visualFaces: Record<Series, number> = { Tubular: 39, "798": 29, "900": 37, "YC 38": 29, "YC 50": 36, Screen: 22 };

function paneName(index: number): string {
  const letter = String.fromCharCode(65 + index % 26);
  return index < 26 ? letter : `${letter}${Math.floor(index / 26) + 1}`;
}

function activate(event: KeyboardEvent<SVGGElement>, action: () => void) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  action();
}

function Arrow({ x, y, direction, size }: { x: number; y: number; direction: "left" | "right"; size: number }) {
  const family = direction === "right" ? 1 : -1;
  return (
    <path
      d={`M ${x - family * size / 2} ${y} h ${family * size} m ${-family * size * 0.22} ${-size * 0.2} l ${family * size * 0.22} ${size * 0.2} l ${-family * size * 0.22} ${size * 0.2}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  );
}

function FrenchGrid({ x, y, width, height, columns, rows, ink }: Box & { columns: number; rows: number; ink: string }) {
  if (width <= 0 || height <= 0 || columns === 1 && rows === 1) return null;
  return (
    <g fill="none" stroke={ink} strokeWidth={1.25} data-french-grid={columns === rows ? columns - 1 : `${columns}x${rows}`}>
      {Array.from({ length: columns - 1 }, (_, bar) => <path key={`vertical-${bar}`} d={`M ${x + width * (bar + 1) / columns} ${y} v ${height}`} />)}
      {Array.from({ length: rows - 1 }, (_, bar) => <path key={`horizontal-${bar}`} d={`M ${x} ${y + height * (bar + 1) / rows} h ${width}`} />)}
    </g>
  );
}

function ProfileFrame({ box, face, finish, corner, patternId }: {
  box: Box; face: number; finish: Finish; corner: ReturnType<typeof frameSpec>["corner"]; patternId: string;
}) {
  const { x, y, width, height } = box;
  if (width <= 0 || height <= 0) return null;
  const rim = Math.min(Math.min(width, height) / 5, face);
  const colors = finishInks[finish] ?? finishInks.Silver;
  const right = x + width;
  const bottom = y + height;
  const seams = corner === "miter"
    ? `M${x} ${y}l${rim} ${rim}M${right} ${y}l-${rim} ${rim}M${x} ${bottom}l${rim} -${rim}M${right} ${bottom}l-${rim} -${rim}`
    : corner === "head-sill-overlap"
      ? `M${x} ${y + rim}h${rim}m${width - 2 * rim} 0h${rim}M${x} ${bottom - rim}h${rim}m${width - 2 * rim} 0h${rim}`
      : `M${x + rim} ${y}v${rim}m0 ${height - 2 * rim}v${rim}M${right - rim} ${y}v${rim}m0 ${height - 2 * rim}v${rim}`;
  return <g pointerEvents="none" fill="none" data-frame-finish={finish} data-corner-connection={corner}>
    <rect x={x + rim / 2} y={y + rim / 2} width={width - rim} height={height - rim} stroke={colors.surface} strokeWidth={rim}/>
    {(finish === "Wood" || finish === "Silver" || finish === "Gray") && <rect x={x + rim / 2} y={y + rim / 2}
      width={width - rim} height={height - rim} stroke={`url(#${patternId}-${finish === "Wood" ? "wood" : "metal"})`} strokeWidth={rim}/>}
    <rect x={x} y={y} width={width} height={height} stroke={colors.edge} strokeWidth="1.05"/>
    <rect x={x + rim} y={y + rim} width={width - 2 * rim} height={height - 2 * rim} stroke={colors.edge} strokeWidth=".85"/>
    <rect x={x + rim * .3} y={y + rim * .3} width={width - rim * .6} height={height - rim * .6} stroke={colors.highlight} strokeWidth=".85"/>
    <path d={seams} stroke={colors.edge} strokeWidth=".7" opacity=".82"/>
  </g>;
}

function SlidingTracks({ box, count, rim, ink }: { box: Box; count: number; rim: number; ink: string }) {
  const { x, y, width, height } = box;
  if (width <= rim * 2 || height <= rim * 2) return null;
  const span = width - rim * 2;
  return <g data-sliding-tracks={count} pointerEvents="none" fill="none" stroke={ink} strokeWidth=".65">
    {Array.from({ length: count }, (_, index) => {
      const offset = (index + 1) * Math.max(1, rim * .38);
      return <path key={index} d={`M${x + rim} ${y + offset}h${span}M${x + rim} ${y + height - offset}h${span}`}/>;
    })}
  </g>;
}

function HingeSymbol({ box, type, opening, inset }: { box: Box; type: Cell["type"]; opening: Cell["opening"]; inset: number }) {
  const { x, y, width, height } = box;
  const left = x + inset;
  const right = x + width - inset;
  const top = y + inset;
  const bottom = y + height - inset;
  const center = y + height / 2;
  const path = type === "Awning" ? `M${left} ${bottom}L${x + width / 2} ${top}L${right} ${bottom}`
    : opening === "Right" ? `M${right} ${top}L${left} ${center}L${right} ${bottom}` : `M${left} ${top}L${right} ${center}L${left} ${bottom}`;
  return <path d={path} fill="none" stroke="var(--draft-ink)" strokeWidth={1} strokeDasharray="4 4" />;
}

function CellDrawing({ cell, box, index, compact, selected, fallback, meshId, glass, interactive, series, insert, frame, face }: {
  cell: Cell; box: Box; index: number; compact: boolean; selected: boolean; fallback: Finish;
  meshId: string; glass: Item["glass"]; interactive?: InteractiveProps;
  series: Series; insert: boolean; frame: ReturnType<typeof frameSpec>; face: number;
}) {
  const hitBox = box;
  const insertFace = insert ? Math.min(face, box.width / 8, box.height / 8) : 0;
  if (insertFace > 0) box = { x: box.x + insertFace, y: box.y + insertFace, width: box.width - 2 * insertFace, height: box.height - 2 * insertFace };
  const { x, y, width, height } = box;
  const rim = Math.min(series === "YC 50" || series === "900" ? 11 : 8, Math.max(2, Math.min(width, height) * 0.045));
  const inks = finishInks[cell.finish ?? fallback] ?? finishInks.Silver;
  const paneType = cell.type;
  const count = paneType === "Sliding" ? cell.panels ?? 2 : 1;
  const arrangement = paneType === "Sliding" ? resolveSlidingArrangement(series, cell.panels ?? 2, cell.options) : undefined;
  const trackCount = cell.options?.tracks ?? 2;
  const screenPanel = cell.options?.screen && arrangement?.screen ? arrangement.motions.findIndex((motion) => motion !== "Fixed") : -1;
  const glassType = cell.glass ?? glass;
  const glassFill = glassType === "Tinted 6 mm" ? "var(--draft-tinted)"
    : glassType === "Frosted 6 mm" ? "var(--draft-frosted)"
    : "var(--draft-glass)";
  const fill = selected ? `color-mix(in srgb, ${glassFill}, var(--draft-selected) 68%)` : glassFill;
  const name = paneName(index);
  const panelWidth = Math.max(0, (width - rim) / count);
  const hasSash = paneType !== "Fixed";
  const grid = paneType === "Screen" ? { columns: 1, rows: 1 } : frenchGridDimensions(cell);
  const columns = Math.min(9, Math.max(1, grid.columns));
  const rows = Math.min(9, Math.max(1, grid.rows));
  const sashGrid = cell.referenceGrid;
  const panes = Array.from({ length: count }, (_, panel) => {
    const motion = arrangement?.motions[panel];
    const direction = cell.options?.arrangement && motion && motion !== "Fixed" ? (motion === "Left" ? "left" : "right")
      : cell.opening === "Both" ? (panel < count / 2 ? "right" : "left") : cell.opening === "Left" ? "left" : "right";
    return { panel, motion, direction } as const;
  });
  const movingPane = arrangement && interactive ? panes.find(({ panel, motion, direction }) =>
    motion !== "Fixed" && (direction === "left" ? panel > 0 : panel < count - 1)) : undefined;
  const opened = Boolean(selected && interactive?.openSash && movingPane);
  const stack = movingPane ? [...panes.filter((pane) => pane !== movingPane), movingPane] : panes;

  return (
    <g
      className={interactive && !compact ? styles.drawingCell : undefined}
      role={interactive && !compact ? "button" : undefined}
      aria-label={interactive && !compact ? `Panel ${name}, ${paneType}` : undefined}
      aria-pressed={interactive && !compact ? selected : undefined}
      data-assembly-series={series}
      data-assembly-type={paneType}
      data-insert-frame={insert || undefined}
      data-profile-id={frame.profile?.id}
      tabIndex={interactive && !compact ? 0 : undefined}
      onClick={interactive ? (event) => { event.stopPropagation(); interactive.onSelect(cell.id); } : undefined}
      onKeyDown={interactive ? (event) => activate(event, () => interactive.onSelect(cell.id)) : undefined}
    >
      {insert && <>
        <rect {...hitBox} fill={fill}/>
        <ProfileFrame box={hitBox} face={insertFace} finish={cell.finish ?? fallback} corner={frame.corner} patternId={meshId}/>
      </>}
      <rect x={x} y={y} width={width} height={height} fill={opened ? "var(--canvas)" : fill} className={inksStyles.glassBed}
        stroke={selected ? "var(--brand-blue)" : "var(--draft-outline)"} strokeWidth={selected ? 1.4 : 0.65} />
      {!compact && !opened && <rect x={x} y={y} width={width} height={height} fill={`url(#${meshId}-light)`} pointerEvents="none" />}
      {cell.type === "Screen" && <rect x={x} y={y} width={width} height={height} fill={`url(#${meshId})`} />}
      {hasSash && stack.map(({ panel, motion, direction }) => {
        const paneX = x + rim / 2 + panel * panelWidth;
        const moved = opened && panel === movingPane?.panel;
        const travel = Math.max(0, panelWidth - rim) * (direction === "right" ? 1 : -1);
        return (
          <g key={panel} data-pane-motion={paneType === "Sliding" ? motion === "Fixed" ? "fixed" : direction : undefined}
            data-sash-open={moved || undefined} className={panel === movingPane?.panel ? inksStyles.slidingSash : undefined}
            style={moved ? { transform: `translateX(${travel}px)` } : undefined}>
            {movingPane && <>
              <rect x={paneX} y={y + rim / 2} width={panelWidth} height={Math.max(0, height - rim)} fill={fill} />
              <rect x={paneX} y={y + rim / 2} width={panelWidth} height={Math.max(0, height - rim)} fill={`url(#${meshId}-light)`} />
            </>}
            <rect x={paneX} y={y + rim / 2} width={Math.max(0, panelWidth)} height={Math.max(0, height - rim)}
              fill="none" stroke={inks.edge} strokeWidth={1.1} />
            <rect x={paneX + rim / 3} y={y + rim * 0.82} width={Math.max(0, panelWidth - rim * 0.66)}
              height={Math.max(0, height - rim * 1.64)} fill="none" stroke={inks.surface} strokeWidth={rim * (motion === "Fixed" ? .24 : .6)} />
            {screenPanel === panel && <rect x={paneX + rim} y={y + rim * 1.5} width={Math.max(0, panelWidth - rim * 2)}
              height={Math.max(0, height - rim * 3)} fill={`url(#${meshId})`} data-screen-pane="true"/>}
            <FrenchGrid x={paneX + rim * 0.7} y={y + rim}
              width={panelWidth - rim * 1.4} height={height - rim * 2} columns={columns} rows={rows} ink={inks.edge} />
            {paneType === "Sliding" && (
              <g color="var(--draft-ink)">
                {!compact && panelWidth > 27 && <text x={paneX + panelWidth / 2} y={y + height * 0.43} textAnchor="middle"
                  className={styles.panelIdentifier} fill="var(--draft-ink)" fontSize={9.5} fontWeight={800}>{name}{panel + 1}</text>}
                {motion === "Fixed"
                  ? <text x={paneX + panelWidth / 2} y={y + height * 0.57} textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="750">F</text>
                  : <Arrow x={paneX + panelWidth / 2} y={y + height * 0.56} direction={direction} size={Math.min(25, panelWidth * 0.43)} />}
              </g>
            )}
          </g>
        );
      })}
      {paneType === "Sliding" && <SlidingTracks box={box} count={trackCount} rim={rim} ink={inks.edge}/>}
      {!hasSash && <FrenchGrid x={x + rim} y={y + rim} width={width - rim * 2} height={height - rim * 2} columns={columns} rows={rows} ink={inks.edge} />}
      {(paneType === "Awning" || paneType === "Casement" || paneType === "Door") && (sashGrid ? <g data-reference-sash-grid={`${sashGrid.columns}x${sashGrid.rows}`}>
        <FrenchGrid x={x + rim / 2} y={y + rim / 2} width={width - rim} height={height - rim} columns={sashGrid.columns} rows={sashGrid.rows} ink={inks.edge} />
        {Array.from({ length: sashGrid.columns * sashGrid.rows }, (_, index) => {
          const paneWidth = (width - rim) / sashGrid.columns;
          const paneHeight = (height - rim) / sashGrid.rows;
          return <HingeSymbol key={index} box={{ x: x + rim / 2 + index % sashGrid.columns * paneWidth,
            y: y + rim / 2 + Math.floor(index / sashGrid.columns) * paneHeight, width: paneWidth, height: paneHeight }}
            type={paneType} opening={cell.opening} inset={Math.min(rim, paneWidth / 4, paneHeight / 4)} />;
        })}
      </g> : <HingeSymbol box={box} type={paneType} opening={cell.opening} inset={rim} />)}
      {paneType === "Door" && <path d={`M ${x + (cell.opening === "Right" ? rim * 1.5 : width - rim * 1.5 - 8)} ${y + height / 2} h 8`}
        fill="none" stroke={inks.edge} strokeLinecap="round" strokeWidth={2.5} />}
      {paneType === "Fixed" && !compact && width > 36 && height > 33 && (
        <text x={x + width / 2} y={y + height * 0.57 + 4} textAnchor="middle" fill="var(--draft-ink)" fontSize={11} fontWeight={750}>F</text>
      )}
      {!compact && paneType !== "Sliding" && width > 32 && height > 31 && (
        <text x={x + width / 2} y={y + height * 0.42} textAnchor="middle" className={styles.panelIdentifier} fill="var(--draft-ink)" fontSize={9.5} fontWeight={800}>{name}</text>
      )}
    </g>
  );
}

function Dimensions({ box, item, unit, precision, interactive }: {
  box: Box; item: Item; unit: Unit; precision?: number; interactive?: InteractiveProps;
}) {
  const { x, y, width, height } = box;
  const top = y - 25;
  const left = x - 25;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const display = (value: number) => `${formatLength(value, unit, precision)}${unit === "mm" ? "" : "″"}`;
  const edit = interactive?.onDimension;
  return (
    <g className={styles.dimensions}>
      <g fill="none" stroke="currentColor" strokeWidth={0.85}>
        <path d={`M ${x} ${y - 4} V ${top - 8} M ${x + width} ${y - 4} V ${top - 8} M ${x} ${top} H ${x + width}
          M ${x + 6} ${top - 3} l -6 3 6 3 M ${x + width - 6} ${top - 3} l 6 3 -6 3`} />
        <path d={`M ${x - 4} ${y} H ${left - 8} M ${x - 4} ${y + height} H ${left - 8} M ${left} ${y} V ${y + height}
          M ${left - 3} ${y + 6} l 3 -6 3 6 M ${left - 3} ${y + height - 6} l 3 6 3 -6`} />
      </g>
      {(["width", "height"] as const).map((axis) => (
        <g key={axis} transform={axis === "width" ? `translate(${centerX} ${top})` : `translate(${left} ${centerY}) rotate(-90)`}
          className={styles.dimensionLabel} role={edit ? "button" : undefined}
          tabIndex={edit ? 0 : undefined} aria-label={edit ? `Edit opening ${axis}` : undefined}
          onClick={edit ? (event) => { event.stopPropagation(); edit(axis, event.currentTarget); } : undefined}
          onKeyDown={edit ? (event) => activate(event, () => edit(axis, event.currentTarget)) : undefined}>
          {edit && <title>{`Edit opening ${axis}`}</title>}
          <rect className={styles.dimensionBackdrop} x={-34} y={-9} width={68} height={18} rx={3} fill="var(--canvas)" />
          <text x={0} y={0.5} dominantBaseline="central" textAnchor="middle" fill="currentColor" fontSize={12} fontWeight={750}>{display(item[axis])}</text>
        </g>
      ))}
    </g>
  );
}

function Drawing({ item, materials, box, scale, compact, unit, precision, interactive, meshId }: {
  item: Item; materials: Material[]; box: Box; scale: number; compact: boolean; unit: Unit; precision?: number; interactive?: InteractiveProps; meshId: string;
}) {
  const scene = layout(item, materials);
  const outer = frameSpec(item, materials);
  const outerFinish = item.scene.kind === "cell" && !hasInsertFrame(item, item.scene) ? item.scene.finish ?? item.finish : item.finish;
  const inks = finishInks[outerFinish] ?? finishInks.Silver;
  const profileFace = (series: Series, spec: typeof outer) => Math.max(1.5, (spec.profile ? spec.face : visualFaces[series]) * scale);
  const rim = profileFace(item.series, outer);
  if (!(box.width > 0 && box.height > 0)) return null;

  return (
    <>
      <defs>
        <pattern id={meshId} width={4} height={4} patternUnits="userSpaceOnUse">
          <path d="M0 0H4 M0 0V4" fill="none" stroke="var(--draft-outline)" strokeWidth={0.45} opacity={0.6} />
        </pattern>
        <pattern id={`${meshId}-wood`} width="18" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 2Q5 1 9 2t9 0M0 5Q5 7 9 5t9 0" fill="none" stroke={finishInks.Wood.highlight} strokeWidth=".55" opacity=".75"/>
        </pattern>
        <pattern id={`${meshId}-metal`} width="9" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 1h9M0 4h9" fill="none" stroke={finishInks.Silver.highlight} strokeWidth=".45" opacity=".68"/>
        </pattern>
        <linearGradient id={`${meshId}-light`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="white" stopOpacity=".32" />
          <stop offset="58%" stopColor="white" stopOpacity="0" />
          <stop offset="100%" stopColor="#19547f" stopOpacity=".08" />
        </linearGradient>
      </defs>
      <rect x={box.x} y={box.y} width={box.width} height={box.height} fill="var(--draft-glass)" />
      {scene.cells.map((placement, index) => {
        const { cell } = placement;
        const series = cell.series ?? item.series;
        const insert = hasInsertFrame(item, cell);
        const frame = insert ? frameSpec({ ...item, series, frame: cell.frame, finish: cell.finish ?? item.finish, scene: { ...cell, series: undefined } }, materials) : outer;
        const physical = insert
          ? { x: placement.clearX, y: placement.clearY, width: placement.clearWidth, height: placement.clearHeight }
          : placement;
        return <CellDrawing key={cell.id} cell={cell} index={index} compact={compact} fallback={item.finish} series={series} insert={insert}
          frame={frame} face={insert ? Math.max(1.5, placement.frameInset * scale) : profileFace(series, frame)}
          selected={interactive?.selected === cell.id} meshId={meshId} glass={item.glass} interactive={interactive}
          box={{ x: box.x + physical.x * scale, y: box.y + physical.y * scale, width: Math.max(0, physical.width * scale), height: Math.max(0, physical.height * scale) }}/>;
      })}
      <ProfileFrame box={box} face={rim} finish={outerFinish} corner={outer.corner} patternId={meshId}/>
      {interactive?.bottomInspection && <path pointerEvents="none" data-frame-inspection="bottom"
        d={`M${box.x + interactive.bottomInspection.x * scale} ${box.y + box.height - rim / 2}h${interactive.bottomInspection.width * scale}`}
        stroke="var(--brand-sky)" strokeWidth={Math.max(2, rim * .65)} strokeDasharray="7 2" />}
      {scene.dividers.map(({ split, x, y, width, height, position, thickness }) => {
        const vertical = split.axis === "vertical";
        const startX = box.x + (vertical ? position : x) * scale;
        const startY = box.y + (vertical ? y : position) * scale;
        const endX = vertical ? startX : startX + width * scale;
        const endY = vertical ? startY + height * scale : startY;
        const middleX = (startX + endX) / 2;
        const middleY = (startY + endY) / 2;
        const selected = interactive?.selected === split.id;
        const path = `M ${startX} ${startY} L ${endX} ${endY}`;
        const memberWidth = Math.max(2, thickness * scale);
        return (
          <g key={split.id} className={vertical ? styles.verticalDivider : styles.horizontalDivider}
            role={interactive ? "button" : undefined} tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `Move ${split.axis} divider` : undefined} aria-pressed={interactive ? selected : undefined}
            onPointerDown={interactive ? (event) => interactive.onDividerDown(event, split.id) : undefined}
            onClick={interactive ? (event) => { event.stopPropagation(); interactive.onSelect(split.id); } : undefined}
            onKeyDown={interactive ? (event) => {
              if (event.key === (vertical ? "ArrowLeft" : "ArrowUp") || event.key === (vertical ? "ArrowRight" : "ArrowDown")) {
                event.preventDefault();
                const sign = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
                interactive.onDividerKey(split.id, sign * (event.shiftKey ? 10 : 1));
              } else activate(event, () => interactive.onSelect(split.id));
            } : undefined}>
            {interactive && <rect
              x={vertical ? startX - 11 : startX}
              y={vertical ? startY : startY - 11}
              width={vertical ? 22 : endX - startX}
              height={vertical ? endY - startY : 22}
              fill="transparent" pointerEvents="all"/>}
            <path d={path} stroke={selected ? "var(--accent)" : inks.edge} strokeWidth={memberWidth + 1} />
            <path d={path} stroke={selected ? "var(--brand-sky)" : inks.surface} strokeWidth={memberWidth - 1} />
            {selected && <rect x={middleX - 6} y={middleY - 6} width={12} height={12} rx={2} fill="var(--surface)" stroke="var(--accent)" strokeWidth={1.5} />}
          </g>
        );
      })}
      {!compact && <Dimensions box={box} item={item} unit={unit} precision={precision} interactive={interactive} />}
    </>
  );
}

export function Elevation({ item, materials = [], compact = false, unit = "mm", className }: ElevationProps) {
  const meshId = useId();
  const width = Number.isFinite(item.width) && item.width > 0 ? item.width : 0;
  const height = Number.isFinite(item.height) && item.height > 0 ? item.height : 0;
  const drawingWidth = compact ? 156 : widthOfStage;
  const drawingHeight = compact ? 102 : heightOfStage;
  const scale = width && height ? Math.min((drawingWidth - (compact ? 16 : 160)) / width, (drawingHeight - (compact ? 16 : 144)) / height) : 0;
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  const box = {
    x: (drawingWidth - scaledWidth) / 2 + (compact ? 0 : 12),
    y: (drawingHeight - scaledHeight) / 2 + (compact ? 0 : 12),
    width: scaledWidth,
    height: scaledHeight,
  };
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${drawingWidth} ${drawingHeight}`}
      role="img" aria-label={`${item.tag} elevation`} className={`${styles.elevation} ${className ?? ""}`}>
      <Drawing item={item} materials={materials} box={box} scale={scale} compact={compact} unit={unit} meshId={meshId} />
    </svg>
  );
}

export function InteractiveElevation({
  item, materials = [], unit = "mm", precision, zoom, pan, svgRef, drawingRef, selected, onSelect, onDividerDown,
  onDividerKey, onDimension, onPreviewDimension, onCommitDimension, onCancelDimension, onStageDown, onStageMove, onStageUp, className, openSash, bottomInspection,
}: DrawingProps) {
  const meshId = useId();
  const editorDescription = useId();
  const [activeEdit, setActiveEdit] = useState<CanvasEdit | null>(null);
  const width = Math.max(1, Number.isFinite(item.width) ? item.width : 1);
  const height = Math.max(1, Number.isFinite(item.height) ? item.height : 1);
  const scale = Math.min(500 / width, 278 / height);
  const box = {
    x: (widthOfStage - width * scale) / 2 + 12, y: (heightOfStage - height * scale) / 2 + 12,
    width: width * scale, height: height * scale,
  };

  function beginEdit(axis: Axis, hotspot: SVGGElement) {
    const viewport = hotspot.ownerSVGElement?.parentElement;
    if (!viewport || !onCommitDimension) {
      onDimension?.(axis, hotspot);
      return;
    }
    const area = viewport.getBoundingClientRect();
    const label = hotspot.getBoundingClientRect();
    const initial = formatLength(item[axis], unit, precision);
    setActiveEdit({
      axis, value: initial, initial,
      x: Math.max(Math.min(104, area.width / 2), Math.min(area.width - 104, label.left + label.width / 2 - area.left)),
      y: Math.max(23, Math.min(area.height - 23, label.top + label.height / 2 - area.top)),
    });
  }

  function finishEdit(keepInvalid: boolean) {
    if (!activeEdit) return;
    if (activeEdit.value === activeEdit.initial) {
      onCancelDimension?.(activeEdit.axis);
      setActiveEdit(null);
      return;
    }
    const parsed = parseLength(activeEdit.value, unit);
    const error = parsed === null
      ? unit === "mm" ? "Enter a positive dimension in millimeters." : "Enter a positive decimal or fractional inch value."
      : onCommitDimension?.(activeEdit.axis, parsed);
    if (error) {
      onCancelDimension?.(activeEdit.axis);
      if (keepInvalid) { setActiveEdit({ ...activeEdit, error }); return; }
    }
    setActiveEdit(null);
  }

  return (
    <>
    <svg xmlns="http://www.w3.org/2000/svg" ref={svgRef} viewBox={`0 0 ${widthOfStage} ${heightOfStage}`}
      className={`${styles.interactiveElevation} ${className ?? ""}`} aria-label={`Editable elevation of ${item.tag}`}
      onPointerDown={onStageDown} onPointerMove={onStageMove} onPointerUp={onStageUp}
      onPointerCancel={onStageUp} onLostPointerCapture={onStageUp}>
      <g ref={drawingRef} transform={`translate(${widthOfStage / 2 + pan.x} ${heightOfStage / 2 + pan.y}) scale(${zoom}) translate(${-widthOfStage / 2} ${-heightOfStage / 2})`}
        data-origin-x={box.x} data-origin-y={box.y} data-mm-scale={scale}>
        <Drawing item={item} materials={materials} box={box} scale={scale} compact={false} unit={unit} precision={precision} meshId={meshId}
          interactive={{ selected, openSash, bottomInspection, drawingRef, onSelect, onDividerDown, onDividerKey, onDimension: onCommitDimension || onDimension ? beginEdit : undefined }} />
      </g>
    </svg>
    {activeEdit && (
      <form className={inksStyles.dimensionEditor} style={{ left: activeEdit.x, top: activeEdit.y }}
        onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); finishEdit(true); }}>
        <input value={activeEdit.value} inputMode={unit === "fraction" ? "text" : "decimal"}
          aria-label={`Canvas ${activeEdit.axis}`} aria-describedby={editorDescription} aria-invalid={Boolean(activeEdit.error)}
          onChange={(event) => {
            const value = event.currentTarget.value;
            setActiveEdit({ ...activeEdit, value, error: undefined });
            const parsed = parseLength(value, unit);
            if (parsed !== null) onPreviewDimension?.(activeEdit.axis, parsed);
          }}
          autoFocus onFocus={(event) => event.currentTarget.select()} onBlur={() => finishEdit(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation(); event.preventDefault();
              onCancelDimension?.(activeEdit.axis);
              setActiveEdit(null);
            }
          }}/>
        <span aria-hidden="true">{unit === "mm" ? "mm" : "in"}</span>
        <small id={editorDescription} className={activeEdit.error ? inksStyles.dimensionError : "sr-only"}
          role={activeEdit.error ? "alert" : undefined}>{activeEdit.error || "Enter to apply. Escape to cancel."}</small>
      </form>
    )}
    </>
  );
}
