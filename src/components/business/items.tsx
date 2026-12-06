"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, PanelsTopLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { quoteTotals } from "../../domain/engine";
import { money, type Item } from "../../domain/model";
import { configuration, duplicateItem, parsePesos } from "../../domain/transactions";
import { Elevation } from "../designer";
import { CommitField, Confirmation, EmptyState, Size, ViewHeading, type BusinessProps } from "./common";

export function ItemsView(props: BusinessProps) {
  const { project, settings, estimate, selectedId, selectedIds, onSelect, onSelectionChange, onDesign, onAdd, onUpdate, onNotify, readOnly } = props;
  const [editingId, setEditingId] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const selected = project.items.find((item) => item.id === selectedId);
  const editing = project.items.find((item) => item.id === editingId);
  const removing = project.items.find((item) => item.id === deleteId);
  const index = selected ? project.items.indexOf(selected) : -1;
  const totals = useMemo(() => quoteTotals(project, settings.cutting), [project, settings.cutting]);
  const quoteLines = new Map(totals.lines.map((line) => [line.item.id, line]));
  const invalid = new Set(estimate.problems.map((problem) => problem.itemId));
  const priceInvalid = new Set(totals.problems.filter((problem) => problem.itemId).map((problem) => problem.itemId));
  const scope = selectedIds ?? [];

  function open(item: Item) {
    onSelect(item.id);
    onDesign();
  }

  function copy(item: Item) {
    const duplicate = duplicateItem(item, project.items);
    onUpdate((current) => ({ ...current, items: [...current.items, duplicate] }));
    onSelect(duplicate.id);
    onNotify(`${item.tag} copied to ${duplicate.tag}.`);
  }

  function update(item: Item, values: Partial<Item>) {
    onUpdate((current) => ({
      ...current,
      items: current.items.map((entry) => entry.id === item.id ? { ...entry, ...values } : entry),
    }));
  }

  function move(itemId: string, direction: -1 | 1) {
    onUpdate((current) => {
      const source = current.items.findIndex((item) => item.id === itemId);
      const target = source + direction;
      if (source < 0 || target < 0 || target >= current.items.length) return current;
      const items = [...current.items];
      [items[source], items[target]] = [items[target], items[source]];
      return { ...current, items };
    });
  }

  function remove(item: Item) {
    onUpdate((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }));
    if (scope.includes(item.id)) onSelectionChange?.(scope.filter((itemId) => itemId !== item.id));
    if (selectedId === item.id) onSelect(project.items.find((entry) => entry.id !== item.id)?.id ?? "");
    setDeleteId("");
    setEditingId("");
    onNotify(`${item.tag} removed from the draft.`);
  }

  return <section className="biz-view">
    <ViewHeading title="Item schedule" caption={`${project.items.length} ${project.items.length === 1 ? "opening" : "openings"} in this project`}>
      <button type="button" className="btn" onClick={() => {
        const last = project.items.at(-1);
        if (last) { copy(last); onDesign(); }
      }} disabled={readOnly || !project.items.length}><Copy size={15} /> Copy last item</button>
      <button type="button" className="btn btn-primary" onClick={onAdd} disabled={readOnly}><Plus size={16} /> Add item</button>
    </ViewHeading>

    {project.items.length ? <>
      <div className="biz-panel">
        <div className="biz-panel-bar">
          <span>{scope.length ? `${scope.length} marked for estimate or cutting scope` : "Project openings"}</span>
          {scope.length > 0 && <button type="button" className="btn btn-ghost" onClick={() => onSelectionChange?.([])}>Clear marked items</button>}
        </div>
        <div className="table-scroll biz-table-scroll" tabIndex={0} role="region" aria-label="Project item schedule">
          <table className="data-table biz-table biz-schedule">
            <thead><tr>
              {onSelectionChange && <th className="biz-check-col"><input type="checkbox" aria-label="Mark all items for estimate or cutting scope" checked={scope.length === project.items.length} onChange={(event) => onSelectionChange(event.currentTarget.checked ? project.items.map((item) => item.id) : [])} /></th>}
              <th>Tag / elevation</th><th>Series / configuration</th><th>Location</th><th>Opening size</th><th className="biz-num">Qty</th><th>Finish / glass</th>
              <th className="biz-num">Materials total</th><th className="biz-num">Calculated per set</th><th className="biz-num">Offered price</th><th className="biz-num">Quote line total</th>
            </tr></thead>
            <tbody>{project.items.map((item) => {
              const priced = quoteLines.get(item.id);
              const hasMaterials = !invalid.has(undefined) && !invalid.has(item.id);
              const hasPrice = priced && hasMaterials && !priceInvalid.has(item.id);
              const offered = item.offeredTotal ?? item.offered;
              return <tr key={item.id} className={selectedId === item.id ? "biz-selected" : undefined}>
                {onSelectionChange && <td className="biz-check-col"><input type="checkbox" aria-label={`Mark ${item.tag} for estimate or cutting scope`} checked={scope.includes(item.id)} onChange={(event) => onSelectionChange(event.currentTarget.checked ? [...scope, item.id] : scope.filter((key) => key !== item.id))} /></td>}
                <td><button type="button" className="biz-item-cell" aria-label={item.tag} aria-pressed={selectedId === item.id} onClick={() => onSelect(item.id)}>
                  <span className="biz-thumb" aria-hidden="true"><Elevation item={item} materials={project.materials} compact /></span>
                  <strong>{item.tag}</strong>
                </button></td>
                <td><strong>{item.series}</strong><small>{configuration(item.scene)}</small></td>
                <td>{item.location || "—"}</td><td className="biz-no-wrap"><Size width={item.width} height={item.height} settings={settings} /></td>
                <td className="biz-num">{item.quantity}</td>
                <td>{item.finish}<small>{item.glass}</small></td>
                <td className="biz-num">{hasMaterials ? money(estimate.byItem[item.id] ?? 0, settings.currency) : "—"}</td>
                <td className="biz-num">{hasPrice ? money(priced.suggested, settings.currency) : "—"}</td>
                <td className="biz-num">{offered === undefined ? "—" : <>{money(offered, settings.currency)}<small>{item.offeredTotal === undefined ? "per set" : "line offer"}</small></>}</td>
                <td className="biz-num"><strong>{priced && (hasPrice || offered !== undefined) ? money(priced.total, settings.currency) : "—"}</strong></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {selected && <div className="biz-panel-bar biz-selected-tools">
          <strong>{selected.tag} <span className="muted">· {selected.description || configuration(selected.scene)}</span></strong>
          <div className="biz-actions">
            <button className="btn btn-ghost" type="button" onClick={() => open(selected)}><PanelsTopLeft size={15} /> Design</button>
            <button className="btn btn-ghost" type="button" aria-expanded={editingId === selected.id} onClick={() => setEditingId(editingId === selected.id ? "" : selected.id)} disabled={readOnly}><Pencil size={15} /> Edit item</button>
            <button className="btn btn-ghost" type="button" onClick={() => copy(selected)} disabled={readOnly}><Copy size={15} /> Duplicate</button>
            <button className="btn btn-ghost biz-icon-btn" type="button" aria-label="Move item up" title="Move item up" onClick={() => move(selected.id, -1)} disabled={readOnly || index <= 0}><ArrowUp size={16} /></button>
            <button className="btn btn-ghost biz-icon-btn" type="button" aria-label="Move item down" title="Move item down" onClick={() => move(selected.id, 1)} disabled={readOnly || index >= project.items.length - 1}><ArrowDown size={16} /></button>
            <button className="btn btn-ghost biz-icon-btn" type="button" aria-label="Remove item" title="Remove item" onClick={() => setDeleteId(selected.id)} disabled={readOnly}><Trash2 size={16} /></button>
          </div>
        </div>}
      </div>
      {editing && !readOnly && <div key={editing.id} className="biz-panel biz-editor">
        <header><h3>Edit {editing.tag}</h3><button className="btn" type="button" onClick={() => setEditingId("")}>Done</button></header>
        <div className="form-grid biz-form-grid">
          <CommitField label="Tag" value={editing.tag} decimal={false} maxLength={30} onCommit={(value) => {
            const tag = value.trim();
            if (!tag) return "Enter a tag.";
            if (project.items.some((item) => item.id !== editing.id && item.tag.toLowerCase() === tag.toLowerCase())) return "This tag is already in use.";
            update(editing, { tag });
          }} />
          <CommitField label="Location" value={editing.location} decimal={false} maxLength={90} onCommit={(value) => update(editing, { location: value.trim() })} />
          <CommitField label="Description" value={editing.description} decimal={false} maxLength={220} onCommit={(value) => update(editing, { description: value.trim() })} />
          <CommitField label="Quantity" value={editing.quantity} onCommit={(value) => {
            const quantity = Number(value);
            if (!/^\d+$/.test(value.trim()) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) return "Enter a whole quantity from 1 to 100.";
            update(editing, { quantity });
          }} />
          <CommitField label="Offered unit price" value={editing.offered === undefined ? "" : (editing.offered / 100).toFixed(2)} suffix="PHP" onCommit={(value) => {
            const offered = value.trim() ? parsePesos(value) : undefined;
            if (offered === null) return "Enter a peso amount, or leave blank for the suggested price.";
            update(editing, { offered, ...(offered !== undefined ? { offeredTotal: undefined } : {}) });
          }} />
          <CommitField label="Offered line total" value={editing.offeredTotal === undefined ? "" : (editing.offeredTotal / 100).toFixed(2)} suffix="PHP" onCommit={(value) => {
            const offeredTotal = value.trim() ? parsePesos(value) : undefined;
            if (offeredTotal === null) return "Enter a peso amount for all sets on this line, or leave blank.";
            update(editing, { offeredTotal, ...(offeredTotal !== undefined ? { offered: undefined } : {}) });
          }} />
        </div>
      </div>}
      {removing && !readOnly && <Confirmation title={`Remove ${removing.tag}?`} body="The draft schedule and its current estimate will change. Issued revisions retain their original items." confirm="Remove item" onClose={() => setDeleteId("")} onConfirm={() => remove(removing)} />}
    </> : <EmptyState title="Add the first opening"><p>Start with a window or door and set its dimensions in the designer.</p></EmptyState>}
  </section>;
}
