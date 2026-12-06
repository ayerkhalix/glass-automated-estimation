import { availableCorners, demoAssemblyAllowances, frameProfiles, frameSpec, frenchGridDimensions, hardwareOptions, hardwareRole, hasFixedStops, hasInsertFrame, legacyFrameFace, meshOptions, miterAngleLabel, resolveSlidingArrangement, trackOptions, tripleTrackFace, tripleTrackProfiles, type HardwareField } from "./fabrication-options";
import { layout, millimetersPerFoot, roundMm, type CellPlacement } from "./geometry";
import type { Category, Finish, FrameOptions, Item, Material, MaterialLine, PanelType, Problem, Project, Rule, Series } from "./model";
import { halfUp, validCents } from "./pricing";

const micrometersPerFoot = BigInt(millimetersPerFoot * 1000);
export const toMicrometers = (mm: number) => BigInt(Math.round(mm * 1000));
const ceilUnits = (used: bigint, unit: bigint) => (used + unit - 1n) / unit;
const maximumItemQuantity = 100;
const maximumDecorativeBars = 8;
const hardwareFields: HardwareField[] = ["lock", "roller", "hinge", "bracket"];

type MeasuredLine = {
  key: string; category: Category; label: string; count: number; material?: Material; rule: Rule;
  explanation: string; length?: number; width?: number; angle?: string;
};

export function buildBOM(project: Project, items: Item[]): { lines: MaterialLine[]; problems: Problem[] } {
  const lines: MaterialLine[] = [];
  const problems: Problem[] = [];
  const active = project.materials.filter(material => material.active);
  const aluminum = (series: Series, profile: string, finish: Finish) =>
    active.find(material => material.category === "Aluminum" && material.series === series && material.profile === profile && material.finish === finish);
  const supply = (category: Category, profile: string) => active.find(material => material.category === category && material.profile === profile);

  for (const item of items) {
    const report = (message: string) => problems.push({ itemId: item.id, tag: item.tag, message });
    if (item.fabricationHold) { report(item.fabricationHold); continue; }
    if (item.referenceGlass) { report(`${item.referenceGlass} requires a verified glass SKU, stock size and priced material.`); continue; }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > maximumItemQuantity) {
      report(`Quantity must be a whole number from 1 to ${maximumItemQuantity}.`);
      continue;
    }
    const geometry = layout(item, active);
    if (geometry.problems.length) {
      problems.push(...geometry.problems);
      continue;
    }
    function resolveRule(series: Series, type?: PanelType, version?: string) {
      const candidates = project.rules.filter(rule => rule.series === series && (!type || rule.types.includes(type)) && (!version || rule.version === version));
      const rule = candidates.at(-1);
      if (!rule) {
        report(`${series}${type ? ` · ${type}` : ""} has no fabrication rule${version ? ` for version ${version}` : ""}.`);
        return;
      }
      const { frameDeduction, panelDeduction, glassDeduction, hardware } = rule.parameters;
      if (![frameDeduction, panelDeduction, glassDeduction].every(value => Number.isFinite(value) && value >= 0 && value <= 30000)
        || !Number.isInteger(hardware) || hardware < 0 || hardware > 30) {
        report(`${series} rule ${rule.version} has invalid deductions or hardware counts.`);
        return;
      }
      return rule;
    }
    const outerCell = item.scene.kind === "cell" && !hasInsertFrame(item, item.scene) ? item.scene : undefined;
    const outerType = outerCell?.type;
    const outerRule = resolveRule(item.series, outerType, item.ruleVersion);
    const cellRules = geometry.cells.map(placement => {
      const series = placement.cell.series ?? item.series;
      const rule = resolveRule(series, placement.cell.type, series === item.series ? item.ruleVersion : undefined);
      return { placement, rule, series };
    });
    if (!outerRule || cellRules.some(entry => !entry.rule)) continue;
    const outerFrame = frameSpec(item, active);
    const outerFinish = outerCell?.finish ?? item.finish;
    const outerTracks = outerCell?.type === "Sliding" ? outerCell.options?.tracks : undefined;

    function validateFrame(series: Series, finish: Finish, frame: FrameOptions | undefined, tracks: 2 | 3 | undefined) {
      if (frame?.profile && !frameProfiles(active, series, finish).some(material => material.id === frame.profile)) {
        report(`The selected frame profile is unavailable for ${series} in ${finish.toLowerCase()}.`);
      }
      if (frame?.corner && !availableCorners(series, frame.profile).includes(frame.corner)) {
        report(`${series} has no sample rule for the selected corner connection.`);
      }
      if (tracks === 3 && !trackOptions(series, active, finish).includes(tracks)) {
        report(`Add a complete, priced ${series} 3-track head, sill and jamb to the ${finish.toLowerCase()} project catalog.`);
      }
    }

    const priorProblems = problems.length;
    validateFrame(item.series, outerFinish, outerFrame.options, outerTracks);
    const assemblies = cellRules.map(({ placement, rule, series }) => {
      const { cell } = placement;
      const finish = cell.finish ?? item.finish;
      const insert = hasInsertFrame(item, cell);
      if (cell.fabricationHold) report(cell.fabricationHold);
      else if (cell.referenceGrid) report("A shared-frame sash grid needs its own verified fabrication rule.");
      const options = cell.options;
      const tracks = cell.type === "Sliding" ? options?.tracks : undefined;
      const arrangement = cell.type === "Sliding" ? resolveSlidingArrangement(series, cell.panels, options) : undefined;
      const meshId = options?.screen || (cell.type === "Screen" ? cell.mesh : undefined);
      const mesh = meshId ? meshOptions(active).find(material => material.id === meshId) : undefined;
      const accessoryScreen = cell.type === "Sliding" && options?.screen && arrangement?.screen ? mesh : undefined;
      const selectedHardware: Partial<Record<HardwareField, Material>> = {};

      if (insert) validateFrame(series, finish, cell.frame, tracks);
      if (cell.type === "Sliding" && !arrangement) report(`This panel arrangement is unavailable for ${series} with the selected panel and track count.`);
      if (cell.type !== "Sliding" && (options?.tracks || options?.arrangement)) report(`Track count and panel arrangement require a sliding assembly.`);
      if (tracks === 3 && !insert && cell !== outerCell) report("Add an independent perimeter frame to use three tracks inside a divided opening.");
      if (arrangement?.motions.includes("Fixed") && !hasFixedStops(active, series, finish)) report(`Add a priced ${series} fixed stop in ${finish.toLowerCase()} to use fixed panels in this arrangement.`);
      if (options?.screen && cell.type !== "Screen" && !arrangement?.screen) report("This assembly has no spare track for a sliding screen.");
      if (meshId && !mesh) report("Choose a compatible priced screen mesh in the project catalog.");
      for (const field of hardwareFields) {
        const materialId = options?.[field];
        if (!materialId) continue;
        const role = hardwareRole(cell.type, field);
        const material = role && hardwareOptions(active, role, series, cell.type).find(candidate => candidate.id === materialId);
        if (!material) {
          report(`The selected ${field} is unavailable for ${series} ${cell.type.toLowerCase()}.`);
        } else if ((field === "hinge" || field === "roller") && !rule?.parameters.hardware) {
          report(`The selected rule allows no ${field} hardware.`);
        } else {
          selectedHardware[field] = material;
        }
      }
      return { placement, series, rule, finish, insert, arrangement, tracks, mesh, accessoryScreen, selectedHardware };
    });
    const accessoryScreenRule = assemblies.some(assembly => assembly.accessoryScreen) ? resolveRule("Screen", "Screen") : undefined;
    if (problems.length !== priorProblems) continue;

    const add = (input: MeasuredLine) => {
      const { key, category, label, count, material, rule, explanation, length, width, angle } = input;
      if (count === 0) return;
      const quantity = count * item.quantity;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || [length, width].some(value => value !== undefined && (!Number.isFinite(value) || value <= 0))) {
        report(`${label} has insufficient clearance for rule ${rule.version}.`);
        return;
      }
      if (!material) {
        report(`Add an active compatible material for ${label}.`);
        return;
      }
      const expectedUnit = width !== undefined ? "sq ft" : length !== undefined ? "ft" : category === "Consumables" ? "tube" : "pcs";
      if (material.unit !== expectedUnit) {
        report(`${material.code} needs the ${expectedUnit} pricing unit for ${label}.`);
        return;
      }
      const x = length === undefined ? 1n : toMicrometers(length);
      const y = width === undefined ? 1n : toMicrometers(width);
      const unitX = length === undefined ? 1n : micrometersPerFoot;
      const unitY = width === undefined ? 1n : micrometersPerFoot;
      const denominator = unitX * unitY;
      const exact = x * y;
      const measured = Number(exact) / Number(denominator);
      const rounded = ceilUnits(x, unitX) * ceilUnits(y, unitY);
      const billRounded = project.pricing.policies[category] === "rounded";
      const billed = billRounded ? Number(rounded) : measured;
      let cost = 0;
      if (validCents(material.price)) {
        try {
          const unitPrice = BigInt(material.price);
          const totalCount = BigInt(quantity);
          cost = billRounded ? halfUp(unitPrice * totalCount * rounded, 1n) : halfUp(unitPrice * totalCount * exact, denominator);
        } catch {
          report(`Reduce the cost or quantity for ${material.code}. The amount exceeds supported precision.`);
        }
      } else {
        report(`Enter a valid price for ${material.code}.`);
      }
      lines.push({
        id: `${item.id}:${key}`, itemId: item.id, tag: item.tag, materialId: material.id, category, label,
        quantity, length, width, angle, rule: `${rule.id}@${rule.version}`, explanation, cost, measured, billed,
      });
    };
    const profile = (key: string, series: Series, finish: Finish, name: string, count: number, length: number, rule: Rule, explanation: string, angle?: string) =>
      add({ key, category: "Aluminum", label: `${series} ${name.toLowerCase()}`, count, length: roundMm(length), material: aluminum(series, name, finish), rule, explanation, angle });
    const frame = (key: string, series: Series, finish: Finish, width: number, height: number, rule: Rule, frame?: FrameOptions, tracks?: 2 | 3) => {
      const tracked = series === "798" || series === "900";
      const selected = frame?.profile ? frameProfiles(active, series, finish).find(material => material.id === frame.profile) : undefined;
      const tripleTrack = tracks === 3;
      const deduction = selected?.face ? 2 * selected.face : tripleTrack ? 2 * tripleTrackFace : rule.parameters.frameDeduction;
      const corner = frame?.corner ?? "side-overlap";
      const x = corner === "side-overlap" ? width - deduction : width;
      const y = corner === "head-sill-overlap" ? height - deduction : height;
      const horizontal = corner === "side-overlap" ? `Opening width ${width} mm less ${deduction} mm frame deduction` : `Full opening width ${width} mm`;
      const vertical = corner === "head-sill-overlap" ? `Opening height ${height} mm less ${deduction} mm frame deduction` : `Full opening height ${height} mm`;
      const note = corner === "miter" ? " measured at the miter long points" : "";
      const angle = corner === "miter" ? miterAngleLabel : "90°";
      if (tracked) {
        const sections = tripleTrack ? tripleTrackProfiles : ["Head track", "Sill track", "Jamb"];
        profile(`${key}.head`, series, finish, sections[0], 1, x, rule, horizontal, angle);
        profile(`${key}.sill`, series, finish, sections[1], 1, x, rule, horizontal, angle);
        profile(`${key}.vertical`, series, finish, sections[2], 2, y, rule, vertical, angle);
        return;
      }
      const material = selected ?? aluminum(series, "Frame", finish);
      const label = selected?.name ?? `${series} frame`;
      add({ key: `${key}.horizontal`, category: "Aluminum", label, count: 2, length: roundMm(x), material, rule, explanation: horizontal + note, angle });
      add({ key: `${key}.vertical`, category: "Aluminum", label, count: 2, length: roundMm(y), material, rule, explanation: vertical + note, angle });
    };
    const glass = (key: string, placement: CellPlacement, rule: Rule, count: number, width: number, height: number, explanation: string) => {
      const finish = placement.cell.glass ?? item.glass;
      add({
        key, category: "Glass", label: finish, count, length: roundMm(height), width: roundMm(width), rule, explanation,
        material: active.find(material => material.category === "Glass" && material.finish === finish),
      });
    };
    const hardware = (key: string, name: string, count: number, rule: Rule, explanation: string, selected?: Material) =>
      add({ key, category: "Hardware", label: selected?.name ?? name, count, material: selected ?? supply("Hardware", name), rule, explanation });
    const consumable = (key: string, name: string, rule: Rule, explanation: string, length?: number) =>
      add({ key, category: "Consumables", label: name, count: 1, material: supply("Consumables", name), rule, explanation, length });
    const screen = (key: string, width: number, height: number, explanation: string, rule: Rule, selected?: Material) => {
      const material = selected ?? supply("Mesh", "Flexible mesh");
      add({ key: `${key}.mesh`, category: "Mesh", label: material?.name ?? "Screen mesh", count: 1, length: roundMm(height), width: roundMm(width), material, rule, explanation });
      consumable(`${key}.spline`, "Screen spline", rule, "Perimeter of the mesh cut", roundMm((width + height) * 2));
    };

    frame("outer", item.series, outerFinish, item.width, item.height, outerRule, outerFrame.options, outerTracks);
    for (const divider of geometry.dividers) {
      profile(divider.id, item.series, item.finish, "Mullion", 1, divider.cutLength, outerRule, `Clear ${divider.split.axis === "vertical" ? "height" : "width"} at divider centerline`, "90°");
    }
    if (geometry.cells.some(placement => placement.cell.type !== "Screen")) {
      consumable("seal", "Neutral cure sealant", outerRule, "One sample sealant tube per glazed opening");
    }
    for (const { placement, rule, series, finish, insert, arrangement, tracks, mesh, accessoryScreen, selectedHardware } of assemblies) {
      if (!rule) continue;
      const { cell, id: key } = placement;
      const ownsFrame = cell === outerCell;
      const openingWidth = ownsFrame ? placement.width : placement.clearWidth;
      const openingHeight = ownsFrame ? placement.height : placement.clearHeight;
      const face = ownsFrame ? outerFrame.face : placement.frameInset;
      const change = face ? 2 * (face - legacyFrameFace) : 0;
      const width = roundMm(openingWidth - change);
      const height = roundMm(openingHeight - change);
      const { panelDeduction, glassDeduction, hardware: hardwareCount } = rule.parameters;
      const sizeReference = change ? "frame-adjusted opening" : ownsFrame ? "outer opening" : "clear opening";
      const panels = arrangement?.motions.length ?? 1;
      const fixed = arrangement?.motions.filter(motion => motion === "Fixed").length ?? 0;
      const moving = panels - fixed;
      const paneWidth = (width - glassDeduction) / panels;
      const paneHeight = height - glassDeduction;
      const paneExplanation = `Width and height of ${sizeReference} less ${glassDeduction} mm fit deduction. Width divided by ${panels} panel(s)`;
      if (arrangement && (cell.options?.arrangement || tracks) && Math.min(paneWidth, paneHeight) < demoAssemblyAllowances.minimumConfiguredPane) {
        report(`This arrangement needs at least ${demoAssemblyAllowances.minimumConfiguredPane} mm of cut width and height per pane.`);
        continue;
      }
      if (insert) frame(`${key}.insert`, series, finish, openingWidth, openingHeight, rule, cell.frame, tracks);
      if (cell.type === "Sliding" || cell.type === "Door" || cell.type === "Awning" || cell.type === "Casement") {
        const sashWidth = (width - panelDeduction) / panels;
        profile(`${key}.stiles`, series, finish, "Sash stile", moving * 2, height - panelDeduction, rule, `Height of ${sizeReference} less ${panelDeduction} mm sash deduction`, "90°");
        profile(`${key}.rails`, series, finish, "Sash rail", moving * 2, sashWidth, rule, `Width of ${sizeReference} less ${panelDeduction} mm, divided by ${panels} panel(s)`, "90°");
        if (cell.type === "Sliding") {
          const motions = arrangement!.motions;
          const meetings = motions.slice(1).filter((motion, index) => motion !== "Fixed" || motions[index] !== "Fixed").length;
          profile(`${key}.interlock`, series, finish, "Interlock", meetings, height - panelDeduction, rule, "One interlock at each meeting with a sliding panel", "90°");
          hardware(`${key}.rollers`, "Sliding roller", moving * hardwareCount, rule, `${hardwareCount} roller(s) per moving panel`, selectedHardware.roller);
          hardware(`${key}.latch`, "Sliding latch", 1, rule, "One closure per sliding assembly", selectedHardware.lock);
        } else {
          const fitting = cell.type === "Awning" ? "Friction stay" : "Hinge";
          hardware(`${key}.hinge`, fitting, hardwareCount, rule, `${hardwareCount} fitting(s) per opening sash`, selectedHardware.hinge);
          hardware(`${key}.handle`, "Handle set", 1, rule, "One closure set per opening sash", selectedHardware.lock);
          if (selectedHardware.bracket) hardware(`${key}.bracket`, "Sash bracket", demoAssemblyAllowances.bracketsPerSash, rule, "Two sample brackets per operable sash", selectedHardware.bracket);
        }
      }
      if (cell.type === "Screen") {
        screen(key, paneWidth, paneHeight, paneExplanation, rule, mesh);
      } else {
        glass(`${key}.pane`, placement, rule, moving, paneWidth, paneHeight, paneExplanation);
        const fixedAdjustment = Math.min(glassDeduction, demoAssemblyAllowances.fixedPaneFitReduction);
        const fixedWidth = paneWidth + fixedAdjustment / panels;
        const fixedHeight = paneHeight + fixedAdjustment;
        if (fixed) {
          glass(`${key}.fixed-pane`, placement, rule, fixed, fixedWidth, fixedHeight, `Fixed pocket fit uses a ${glassDeduction - fixedAdjustment} mm deduction rather than the moving sash deduction.`);
          profile(`${key}.fixed-stops-vertical`, series, finish, "Fixed stop", fixed * 2, fixedHeight, rule, "Two vertical stops at each fixed pane height", "90°");
          profile(`${key}.fixed-stops-horizontal`, series, finish, "Fixed stop", fixed * 2, fixedWidth, rule, "Two horizontal stops at each fixed pane width", "90°");
        }
        const { columns, rows } = frenchGridDimensions(cell);
        const vertical = columns - 1;
        const horizontal = rows - 1;
        if (![vertical, horizontal].every((count) => Number.isInteger(count) && count >= 0 && count <= maximumDecorativeBars)) {
          report(`Choose up to ${maximumDecorativeBars} decorative bars in either direction.`);
        } else if (vertical || horizontal) {
          profile(`${key}.deco-vertical`, series, finish, "Decorative bar", vertical * moving, paneHeight, rule, "Vertical surface-applied bars at the glass cut height", "90°");
          profile(`${key}.deco-horizontal`, series, finish, "Decorative bar", horizontal * moving, paneWidth, rule, "Horizontal surface-applied bars at the glass cut width", "90°");
          profile(`${key}.fixed-deco-vertical`, series, finish, "Decorative bar", vertical * fixed, fixedHeight, rule, "Vertical surface-applied bars at the fixed glass cut height", "90°");
          profile(`${key}.fixed-deco-horizontal`, series, finish, "Decorative bar", horizontal * fixed, fixedWidth, rule, "Horizontal surface-applied bars at the fixed glass cut width", "90°");
        }
      }
      if (accessoryScreen && accessoryScreenRule) {
        const screenWidth = roundMm(width / panels - demoAssemblyAllowances.slidingScreenBayClearance);
        const screenHeight = roundMm(height - glassDeduction);
        const fit = accessoryScreenRule.parameters.glassDeduction;
        const screenKey = `${key}.sliding-screen`;
        frame(screenKey, "Screen", finish, screenWidth, screenHeight, accessoryScreenRule);
        screen(screenKey, screenWidth - fit, screenHeight - fit, "One removable screen at a sample sash bay less track fit allowance", accessoryScreenRule, accessoryScreen);
      }
    }
  }
  return { lines, problems };
}
