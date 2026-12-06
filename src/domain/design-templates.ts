import { buildBOM } from "./bom";
import { availableCorners, frameProfiles, hardwareOptions, hardwareRole, meshOptions, resolveSlidingArrangement } from "./fabrication-options";
import { finishes, glassOptions, type Cell, type Finish, type FrameOptions, type Item, type PanelOptions, type Project, type Scene, type Series } from "./model";
import { duplicateItem } from "./transactions";

export const designCategories = [
  "Sliding Windows", "Sliding Doors", "Awning Windows", "Casement Windows", "Fixed Windows", "Tubular Frames", "Screens", "Other Supported Designs",
] as const;
export type DesignCategory = typeof designCategories[number];
export type DesignTemplate = { id: string; category: DesignCategory; name: string; detail: string; sample: Item; pending?: string };

const cell = (type: Cell["type"], parts: Partial<Cell> = {}): Cell => ({
  id: "panel", kind: "cell", type, opening: type === "Awning" ? "Top" : type === "Door" || type === "Casement" ? "Left" : "Both", ...parts,
});

function template(id: string, category: DesignCategory, name: string, series: Series, scene: Scene, detail: string,
  dimensions: [number, number] = [1200, 1200], pending?: string): DesignTemplate {
  return { id, category, name, detail, pending, sample: {
    id, tag: category === "Screens" ? "SC-01" : category === "Sliding Doors" || scene.kind === "cell" && scene.type === "Door" ? "D-01" : "W-01",
    location: "", description: name, series, finish: "Black", glass: "Clear 6 mm", width: dimensions[0], height: dimensions[1], quantity: 1, scene,
  } };
}

function sliding(series: "798" | "900", tracks: 2 | 3, panels: 2 | 3 | 4 = 2, arrangement?: string) {
  const pending = series === "798" && tracks === 3 ? "Needs the 798 three-track head, sill and jamb specifications and cut deductions." : undefined;
  const detail = `${tracks} tracks · ${panels} panels${arrangement === "ends-fixed" ? " · F/S/S/F" : ""}`;
  return template(`sliding-${series}-${tracks}-${panels}${arrangement ? `-${arrangement}` : ""}`, "Sliding Windows", `${series} Series sliding window`, series,
    cell("Sliding", { panels, options: { tracks, arrangement } }), detail, [panels > 2 ? 1800 : 1200, 1200], pending);
}

function transom(id: string, series: "798" | "900", tracks: 2 | 3, panels: 2 | 4, position: "head" | "sill", door = false) {
  const moving = cell("Sliding", { panels, options: { tracks } });
  function fixedStrip(count: number, branch: string): Scene {
    if (count === 1) return cell("Fixed", { id: `${branch}-pane` });
    return { id: `${branch}-divider`, kind: "split", axis: "vertical", ratio: 1 / count,
      first: fixedStrip(1, `${branch}a`), second: fixedStrip(count - 1, `${branch}b`) };
  }
  const fixed = fixedStrip(panels, `${id}-light`);
  const result: Scene = { id: `${id}-divider`, kind: "split", axis: "horizontal", ratio: position === "head" ? .27 : .73,
    first: position === "head" ? fixed : moving, second: position === "head" ? moving : fixed };
  return template(id, door ? "Sliding Doors" : "Sliding Windows", `${series} sliding ${door ? "door" : "window"} with fixed ${position}`, series, result,
    `${tracks} tracks · ${panels} panels`, [panels === 4 ? 2100 : 1500, door ? 2450 : 1500],
    `Needs the ${series} ${tracks}-track ${door ? "door" : "window"} transom profile, joints and cut deductions.`);
}

function split(axis: "vertical" | "horizontal", first: Cell, second: Cell, ratio = 0.5): Scene {
  return { id: "divider", kind: "split", axis, ratio, first: { ...first, id: "first" }, second: { ...second, id: "second" } };
}

export const designTemplates: DesignTemplate[] = [
  sliding("798", 2), sliding("900", 2), sliding("900", 3), sliding("798", 3),
  sliding("798", 2, 3), sliding("798", 2, 4), sliding("798", 2, 4, "ends-fixed"), sliding("798", 3, 4), sliding("900", 3, 3), sliding("900", 2, 4),
  ...([2, 4] as const).flatMap(panels => [transom(`798-head-2-${panels}`, "798", 2, panels, "head"), transom(`798-head-3-${panels}`, "798", 3, panels, "head"), transom(`798-sill-2-${panels}`, "798", 2, panels, "sill")]),
  ...([2, 3] as const).flatMap(tracks => ([2, 4] as const).flatMap(panels => [
    template(`sliding-door-${tracks}-${panels}`, "Sliding Doors", "900 Series sliding glass door", "900", cell("Sliding", { panels, options: { tracks } }), `${tracks} tracks · ${panels} panels`, [panels === 2 ? 1700 : 2600, 2100],
      "Needs a sliding-door-specific supplier rule for the threshold, stiles, glass deductions and hardware."),
    transom(`900-door-head-${tracks}-${panels}`, "900", tracks, panels, "head", true),
  ])),
  ...(["Awning", "Casement"] as const).flatMap((type) => (["YC 38", "YC 50"] as const).flatMap((series) => {
    const category = type === "Awning" ? "Awning Windows" : "Casement Windows";
    const key = `${type.toLowerCase()}-${series.slice(3)}`;
    return [
      template(key, category, `${series} ${type.toLowerCase()} window`, series, cell(type), "1 opening sash", [850, 900]),
      template(`${key}-pair`, category, `${series} ${type.toLowerCase()} pair`, "Tubular", split("vertical", cell(type, { series }), cell(type, { series, opening: type === "Casement" ? "Right" : "Top" })),
        `${series} · 2 independent inserts in a tubular carrier`, [1650, 1000]),
      template(`${key}-stack`, category, `${series} ${type.toLowerCase()} grid`, series, cell(type, { referenceGrid: { columns: 1, rows: 2 } }),
        "1 × 2 shared-frame layout · adjustable rows and columns", [600, 1100], "Needs shared perimeter, intermediate rail and screen attachment rules for this multi-sash assembly."),
    ];
  })),
  ...(["798", "900", "YC 38", "YC 50"] as const).map((series) => template(`fixed-${series}`, "Fixed Windows", `${series} fixed window`, series, cell("Fixed"), "1 fixed pane")),
  template("tubular-fixed", "Tubular Frames", "Tubular fixed frame", "Tubular", cell("Fixed"), "1 fixed pane"),
  template("tubular-divided", "Tubular Frames", "Divided tubular frame", "Tubular", split("vertical", cell("Fixed"), cell("Fixed")), "Vertical divider · 2 fixed panes", [1600, 1200]),
  template("tubular-transom", "Tubular Frames", "Tubular frame with transom", "Tubular", split("horizontal", cell("Fixed"), cell("Fixed"), .3), "Top transom · 2 fixed panes"),
  template("tubular-mixed", "Tubular Frames", "Custom tubular combination", "Tubular", split("vertical", cell("Fixed"), cell("Awning", { series: "YC 38" })), "Fixed glass + configurable YC 38 insert", [1600, 1200]),
  template("screen", "Screens", "Fixed mesh screen", "Screen", cell("Screen"), "1 mesh panel", [750, 1000]),
  template("security-screen", "Screens", "Security Interlocker screen", "Screen", cell("Screen"), "Hard mesh panel with hinged frame", [750, 1000], "Needs the security frame, hinge attachments, mesh deduction and priced stock specifications."),
  template("ys-221", "Screens", "YS-221 screen", "Screen", cell("Screen"), "Screen assembly", [750, 1000], "Needs the YS-221 profile, accessory and mesh deductions and priced stock specifications."),
  template("hinged-door-900", "Other Supported Designs", "900 Series hinged glass door", "900", cell("Door"), "1 hinged leaf", [900, 2050]),
];

function stockedTemplate(template: DesignTemplate, project: Project) {
  const sample = template.sample;
  const finishesInStock = finishes.filter((finish) => project.materials.some((material) => material.active && material.category === "Aluminum" && material.series === sample.series && material.finish === finish));
  const glassInStock = glassOptions.filter((glass) => project.materials.some((material) => material.active && material.category === "Glass" && material.finish === glass));
  for (const finish of [sample.finish, ...finishesInStock.filter((finish) => finish !== sample.finish)]) {
    for (const glass of [sample.glass, ...glassInStock.filter((glass) => glass !== sample.glass)]) {
      const candidate = { ...sample, finish, glass };
      if (!buildBOM(project, [candidate]).problems.length) return candidate;
    }
  }
  return undefined;
}

export function templateProblem(template: DesignTemplate, project: Project, insert: boolean): string | undefined {
  if (insert && template.sample.scene.kind === "split") return "Choose a single assembly for this section. Divided frames are available as full items.";
  if (template.pending) return template.pending;
  if (!stockedTemplate(template, project)) return buildBOM(project, [template.sample]).problems[0]?.message;
}

function compatibleFrame(frame: FrameOptions | undefined, project: Project, series: Series, finish: Finish) {
  const profile = frameProfiles(project.materials, series, finish).find(({ id }) => id === frame?.profile)?.id;
  const corner = frame?.corner && availableCorners(series, profile).includes(frame.corner) ? frame.corner : undefined;
  return profile || corner ? { profile, corner } : undefined;
}

function keepCompatible(cell: Cell, source: Cell, project: Project, series: Series, finish: Finish, sameSeries: boolean): Cell {
  const options: PanelOptions = { ...cell.options };
  for (const field of ["lock", "roller", "hinge", "bracket"] as const) {
    const role = hardwareRole(cell.type, field);
    if (role) options[field] = hardwareOptions(project.materials, role, series, cell.type).find(({ id }) => id === source.options?.[field])?.id;
  }
  const originalArrangement = sameSeries && cell.type === "Sliding" && source.type === "Sliding" && cell.panels === source.panels
    ? source.options?.arrangement : undefined;
  if (originalArrangement && resolveSlidingArrangement(series, cell.panels, { ...options, arrangement: originalArrangement })) options.arrangement = originalArrangement;
  const mesh = meshOptions(project.materials).find(({ id }) => id === (source.options?.screen ?? source.mesh))?.id;
  if (cell.type === "Screen" || cell.type === "Sliding" && resolveSlidingArrangement(series, cell.panels, options)?.screen) options.screen = mesh;
  return { ...cell, opening: cell.type === source.type ? source.opening : cell.opening,
    decorative: cell.type !== "Screen" ? source.decorative : undefined, frenchGrid: cell.type !== "Screen" ? source.frenchGrid : undefined,
    frame: sameSeries ? compatibleFrame(source.frame, project, series, finish) : undefined, options };
}

export function withTemplate(item: Item, template: DesignTemplate, project: Project) {
  const { series, description } = template.sample;
  const sameSeries = series === item.series;
  const finish = item.scene.kind === "cell" ? item.scene.finish ?? item.finish : item.finish;
  const glass = item.scene.kind === "cell" ? item.scene.glass ?? item.glass : item.glass;
  let scene = duplicateItem(template.sample, []).scene;
  if (scene.kind === "cell" && item.scene.kind === "cell") scene = keepCompatible(scene, item.scene, project, series, finish, sameSeries);
  return { ...item, series, description, finish, glass, scene, offered: undefined, offeredTotal: undefined, ruleVersion: undefined, fabricationHold: template.pending,
    frame: sameSeries ? compatibleFrame(item.frame, project, series, finish) : undefined };
}

export function insertTemplate(item: Item, cell: Cell, template: DesignTemplate, project: Project): Cell | undefined {
  if (template.sample.scene.kind !== "cell") return;
  const { series, scene } = template.sample;
  if (template.pending) return { ...scene, id: cell.id, series, frame: {}, finish: cell.finish, glass: cell.glass, fabricationHold: template.pending };
  const finish = cell.finish ?? item.finish;
  const insert = keepCompatible(scene, cell, project, series, finish, series === (cell.series ?? item.series));
  return { ...insert, id: cell.id, series, finish: cell.finish, glass: cell.glass, frame: insert.frame ?? {} };
}

export function instantiateTemplate(template: DesignTemplate, project: Project, recent?: Item): Item {
  const item = duplicateItem(template.pending ? { ...template.sample, fabricationHold: template.pending } : stockedTemplate(template, project) ?? template.sample, project.items);
  if (!recent || recent.scene.kind !== "cell" || item.scene.kind !== "cell") return item;
  const candidate = withTemplate({ ...recent, id: item.id, tag: item.tag, location: "", width: item.width, height: item.height, quantity: 1 }, template, project);
  return buildBOM(project, [candidate]).problems.length ? item : candidate;
}
