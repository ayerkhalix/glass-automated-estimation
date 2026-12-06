"use client";

import { ArrowRight, Clock3, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { designCategories, designTemplates, templateProblem, type DesignCategory, type DesignTemplate } from "../../domain/design-templates";
import { seriesOptions, type Project, type Series } from "../../domain/model";
import { Dialog } from "../ui";
import { Elevation } from "./elevation";
import styles from "./design-catalog.module.css";

export function DesignCatalog({ project, mode, recent, replacesCustom, onChoose, onClose, onCustom }: {
  project: Project; mode: "add" | "change" | "insert"; recent: string[]; replacesCustom?: boolean;
  onChoose: (template: DesignTemplate) => string | undefined; onClose: () => void;
  onCustom?: (template: DesignTemplate) => string | undefined;
}) {
  const [category, setCategory] = useState<DesignCategory | null>(null);
  const [standardOnly, setStandardOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [series, setSeries] = useState<Series | "">("");
  const [confirmation, setConfirmation] = useState<DesignTemplate>();
  const [error, setError] = useState("");
  const search = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const problems = useMemo(() => new Map(designTemplates.map((template) => [template.id, templateProblem(template, project, mode === "insert")])), [mode, project]);
  const filtered = designTemplates.filter((template) => {
    if (standardOnly && template.category === "Tubular Frames") return false;
    if (category && template.category !== category) return false;
    if (series && template.sample.series !== series && !template.detail.includes(series)) return false;
    const text = `${template.name} ${template.category} ${template.detail} ${template.sample.series} ${template.id}`.toLowerCase();
    return search.every((word) => text.includes(word));
  });
  const home = !category && !search.length && !series && !standardOnly;
  const resultsTitle = home ? "Popular sliding windows" : category ?? (standardOnly && !search.length ? "Standard window and door designs" : "Search results");
  const quick = home ? filtered.filter(({ category }) => category === "Sliding Windows").slice(0, 3) : filtered;
  const recentTemplates = home ? recent.flatMap(id => {
    const match = designTemplates.find((template) => template.id === id);
    return match && !problems.get(id) ? [match] : [];
  }) : [];
  const title = mode === "insert" ? "Choose a panel insert" : mode === "change" ? "Change design" : "Choose a design";

  function choose(template: DesignTemplate) {
    setError("");
    if (replacesCustom && confirmation?.id !== template.id) { setConfirmation(template); return; }
    setError(onChoose(template) ?? "");
  }

  return <Dialog title={title} className={styles.dialog} onClose={onClose}>
    <div className={styles.catalog}>
      <div className={styles.searchRow}>
        <label className={styles.search}><Search size={19} aria-hidden="true" />
          <input type="search" aria-label="Search designs" placeholder="Search sliding, 798, awning, door…" value={query} onChange={(event) => {
            setQuery(event.currentTarget.value); setCategory(null); setConfirmation(undefined); setError("");
          }} />
        </label>
        {!home && <button className="btn" type="button" onClick={() => { setCategory(null); setQuery(""); setSeries(""); setStandardOnly(false); setConfirmation(undefined); setError(""); }}>All designs</button>}
      </div>
      {mode === "add" && home && <div className={styles.paths} aria-label="Opening workflows">
        {[{ id: "sliding-798-2-2", label: "Standard Window or Door", description: "Choose a window or door template" },
          { id: "tubular-fixed", label: "Custom Tubular Frame", description: "Set the frame, then divide and configure each section" }].map((path) => {
          const template = designTemplates.find(({ id }) => id === path.id)!;
          return <button className={styles.path} key={path.id} type="button" onClick={() => {
            if (path.id !== "tubular-fixed") { setStandardOnly(true); return; }
            const issue = problems.get(template.id);
            setError(issue ?? onCustom?.(template) ?? "");
          }}><span className={styles.pathDrawing} aria-hidden="true"><Elevation item={template.sample} materials={project.materials} compact /></span>
            <span><strong>{path.label}</strong><small>{path.description}</small></span><ArrowRight size={17} aria-hidden="true" /></button>;
        })}
      </div>}
      {!search.length && <nav className={styles.categories} aria-label="Design categories">
        {designCategories.filter((name) => !standardOnly || name !== "Tubular Frames").map((name) => {
          const sample = designTemplates.find((template) => template.category === name)!.sample;
          return <button type="button" key={name} aria-pressed={category === name} className={styles.category} onClick={() => {
            setCategory(category === name ? null : name); setConfirmation(undefined); setError("");
          }}>
            <span className={styles.categoryDrawing} aria-hidden="true"><Elevation item={sample} materials={project.materials} compact /></span>
            <strong>{name}</strong>
          </button>;
        })}
      </nav>}
      {!home && <label className={styles.seriesFilter}><span>Series section</span>
        <select value={series} aria-label="Series section" onChange={(event) => { setSeries(event.currentTarget.value as Series | ""); setConfirmation(undefined); setError(""); }}>
          <option value="">All series</option>{seriesOptions.map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>}
      {recentTemplates.length > 0 && <div className={styles.recent} aria-label="Recent designs"><h3><Clock3 size={15} /> Recent designs</h3>
        {recentTemplates.map((template) => <button key={template.id} type="button" className="btn btn-small" aria-label={`Recent ${template.name}, ${template.detail}`} onClick={() => choose(template)}>{template.name} · {template.detail}</button>)}
      </div>}
      {confirmation && <div className={styles.confirmation} role="alert">
        <div><strong>Replace with {confirmation.name}?</strong><p>This replaces the current dividers and inserts, or clears its offered price. Compatible dimensions and settings are carried over.</p></div>
        <div className="action-row"><button className="btn" type="button" onClick={() => { setConfirmation(undefined); setError(""); }}>Keep current design</button>
          <button className="btn btn-primary" type="button" onClick={() => choose(confirmation)}>Replace design</button></div>
      </div>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <section aria-label={resultsTitle}>
        <h3 className={styles.resultsTitle}>{resultsTitle}</h3>
        {!quick.length && <p className={styles.noResults}>No designs match this search. Try a series or opening type.</p>}
        <div className={styles.cards}>{quick.map((template) => {
          const problem = problems.get(template.id);
          const content = <>
            <span className={styles.templateDrawing} aria-hidden="true"><Elevation item={template.sample} materials={project.materials} compact /></span>
            <span className={styles.cardText}><strong>{template.name}</strong><small>{template.sample.series === "Screen" ? "Screen profile" : `${template.sample.series} series`} · {template.detail}</small></span>
          </>;
          return problem ? <article className={`${styles.card} ${styles.pending}`} key={template.id}>
            {content}<span className={styles.pendingText}><strong>Fabrication unavailable</strong>{problem}</span>
            {template.pending && (mode !== "insert" || template.sample.scene.kind === "cell") &&
              <button className={`btn btn-small ${styles.referenceAction}`} type="button" aria-label={`Use reference geometry: ${template.name}, ${template.detail}`}
                onClick={() => choose(template)}>Use reference geometry</button>}
          </article> : <button type="button" className={styles.card} key={template.id} aria-label={`${template.name}, ${template.detail}`} onClick={() => choose(template)}>
            {content}<ArrowRight size={17} className={styles.chooseArrow} aria-hidden="true" />
          </button>;
        })}</div>
      </section>
      {project.rules.some((rule) => rule.status !== "Approved") && <p className={styles.note}>Demo rules apply to sample designs. Confirm with the fabricator before cutting.</p>}
    </div>
  </Dialog>;
}
