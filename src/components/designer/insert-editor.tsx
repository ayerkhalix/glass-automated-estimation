"use client";

import { useState } from "react";
import { layout, formatLength } from "../../domain/geometry";
import { buildBOM } from "../../domain/bom";
import type { Cell, Item, Project, Settings, Unit } from "../../domain/model";
import { Dialog } from "../ui";
import { Elevation } from "./elevation";
import { PanelControls } from "./inspector";
import { updateNode } from "./scene-edit";
import styles from "./design-catalog.module.css";

export function InsertEditor({ item, project, initial, title, unit, settings, onChooseDesign, onSave, onClose }: {
  item: Item; project: Project; initial: Cell; title: string; unit: Unit; settings: Settings;
  onChooseDesign: () => void; onSave: (cell: Cell) => string | undefined; onClose: () => void;
}) {
  const [cell, setCell] = useState(initial);
  const [message, setMessage] = useState("");
  const parent = { ...item, scene: updateNode(item.scene, cell.id, () => cell) };
  const placement = layout(parent, project.materials).cells.find(({ id }) => id === cell.id);
  const series = cell.series ?? item.series;
  const patch = (changes: Partial<Cell>) => { setCell((current) => ({ ...current, ...changes })); setMessage(""); };
  const preview = placement && {
    ...item, quantity: 1, tag: "Insert", scene: { ...cell, series: undefined, frame: undefined, finish: undefined, glass: undefined },
    series, width: placement.clearWidth, height: placement.clearHeight, frame: cell.frame,
    finish: cell.finish ?? item.finish, glass: cell.glass ?? item.glass, ruleVersion: undefined,
  } satisfies Item;
  const estimate = preview ? buildBOM(project, [preview]) : undefined;
  const formattedSize = preview && `${formatLength(preview.width, unit, settings.fraction)} × ${formatLength(preview.height, unit, settings.fraction)} ${unit === "mm" ? "mm" : "in"}`;

  return <Dialog title={`Configure ${series} insert`} onClose={onClose} className={styles.insertDialog}>
    <div className={styles.insertBody}>
      <section className={styles.insertPreview} aria-label="Insert elevation preview">
        <header><h3>{title}</h3><p>{formattedSize || "Resolve the carrier opening dimensions"}</p></header>
        {preview && <Elevation item={preview} materials={project.materials} unit={unit} />}
        <p>Insert dimensions follow the clear space inside this frame section.</p>
      </section>
      <section className={styles.insertFields} aria-label="Insert configuration">
        <label className="check"><input type="checkbox" checked={cell.finish === undefined}
          onChange={(event) => patch({ finish: event.currentTarget.checked ? undefined : item.finish })} /> Inherit frame finish</label>
        {cell.type !== "Screen" && <label className="check"><input type="checkbox" checked={cell.glass === undefined}
          onChange={(event) => patch({ glass: event.currentTarget.checked ? undefined : item.glass })} /> Inherit frame glass</label>}
        <PanelControls project={project} item={parent} cell={cell} onCell={patch} onItem={() => {}} standard inInsertEditor />
        {estimate?.problems[0] && <p className="notice notice-error" role="status">{estimate.problems[0].message}</p>}
      </section>
    </div>
    <footer className={styles.insertFooter}>
      {message && <p className={`notice notice-error ${styles.insertError}`} role="alert">{message}</p>}
      <button className="btn" type="button" onClick={onChooseDesign}>Change insert design</button>
      <button className="btn btn-primary" type="button" disabled={!preview} onClick={() => setMessage(onSave(cell) ?? "")}>Confirm insert</button>
    </footer>
  </Dialog>;
}
