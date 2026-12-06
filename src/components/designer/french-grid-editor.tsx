"use client";

import { useState } from "react";
import { frenchGridDimensions } from "../../domain/fabrication-options";
import type { Cell, Item, Material } from "../../domain/model";
import { Dialog, Field } from "../ui";
import { Elevation } from "./elevation";
import styles from "./design-catalog.module.css";

export function FrenchGridEditor({ item, cell, materials, size, onApply, onClose }: {
  item: Item; cell: Cell; materials: Material[]; size?: { width: number; height: number };
  onApply: (grid: NonNullable<Cell["frenchGrid"]>) => void; onClose: () => void;
}) {
  const original = frenchGridDimensions(cell);
  const [columns, setColumns] = useState(String(original.columns > 1 || original.rows > 1 ? original.columns : 3));
  const [rows, setRows] = useState(String(original.columns > 1 || original.rows > 1 ? original.rows : 3));
  const grid = { columns: Number(columns), rows: Number(rows) };
  const valid = Object.values(grid).every((value) => Number.isInteger(value) && value >= 1 && value <= 9);
  const preview: Item = { ...item, ...size, tag: "French grid", series: cell.series ?? item.series, finish: cell.finish ?? item.finish,
    glass: cell.glass ?? item.glass, frame: cell.frame ?? item.frame, scene: { ...cell, series: undefined, frame: undefined, frenchGrid: valid ? grid : original } };

  return <Dialog title="Configure French grid" onClose={onClose}>
    <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); if (valid) onApply(grid); }}>
      <div className="form-grid">
        <Field label="Columns per panel"><input type="number" min={1} max={9} required value={columns} onChange={(event) => setColumns(event.currentTarget.value)} /></Field>
        <Field label="Rows per panel"><input type="number" min={1} max={9} required value={rows} onChange={(event) => setRows(event.currentTarget.value)} /></Field>
      </div>
      <div className={styles.insertPreview}><Elevation item={preview} materials={materials} />
        <p role="status">{valid ? `${grid.columns * grid.rows} lights and ${grid.columns + grid.rows - 2} grid bars per panel` : "Enter between 1 and 9 rows and columns."}</p>
        <p>Surface-applied grid bars. Each glazed panel keeps its single glass cut.</p>
      </div>
      <div className="dialog-actions"><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!valid}>Apply French grid</button></div>
    </form>
  </Dialog>;
}
