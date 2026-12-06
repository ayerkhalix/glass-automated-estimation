"use client";

import { useState, type FormEvent } from "react";
import { Archive, ArrowLeft, ArrowUpRight, Copy, FolderOpen, Pencil, Plus, RotateCcw, Search, UsersRound } from "lucide-react";
import { id, money, statuses, type Customer, type Project, type Workspace, type WorkspacePatch } from "@/domain/model";
import { fingerprint, quoteTotals } from "@/domain/engine";
import { currentQuote, paymentBalance } from "@/domain/transactions";
import { Dialog, Field, PageHeading } from "./ui";

function dateLabel(input: string) {
  const value = new Date(input);
  return Number.isNaN(value.getTime()) ? "—" : new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" }).format(value);
}

type ProjectFields = Pick<Project, "name" | "site" | "customerId" | "status" | "notes">;
export function ProjectDialog({ project, customers, onSave, onClose, initialCustomer }: {
  project?: Project; customers: Customer[]; onSave: (fields: ProjectFields, newCustomer?: Customer) => void; onClose: () => void;
  initialCustomer?: string;
}) {
  const [customerId, setCustomerId] = useState(project?.customerId ?? initialCustomer ?? "");
  const [addingCustomer, setAddingCustomer] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) ?? "").trim();
    const name = value("name");
    if (!name) return;
    let newCustomer: Customer | undefined;
    if (addingCustomer) {
      const newName = value("customerName");
      if (!newName) return;
      newCustomer = { id: id(), name: newName, email: value("customerEmail"), phone: value("customerPhone"), address: "", notes: "" };
    }
    onSave({ name, site: value("site"), customerId: newCustomer?.id ?? customerId, notes: value("notes"), status: (values.get("status") || "Draft") as Project["status"] }, newCustomer);
  }
  return <Dialog title={project ? "Edit project details" : "New project"} onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Project name"><input name="name" required pattern={String.raw`.*\S.*`} maxLength={120} autoFocus defaultValue={project?.name}/></Field>
        <Field label="Project site"><input name="site" maxLength={220} defaultValue={project?.site}/></Field>
      </div>
      <div className="project-customer-fields">
        {!addingCustomer && <Field label="Customer (optional)"><select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
          <option value="">Add customer later</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
        </select></Field>}
        <button type="button" className="text-button" onClick={() => setAddingCustomer(!addingCustomer)}>
          {addingCustomer ? <><ArrowLeft size={15}/>Back to customer selection</> : <><Plus size={15}/>Add new customer</>}
        </button>
        {addingCustomer && <div className="inline-form">
          <Field label="Customer name"><input name="customerName" maxLength={120} required pattern={String.raw`.*\S.*`} autoFocus/></Field>
          <div className="form-grid"><Field label="Email (optional)"><input name="customerEmail" type="email" maxLength={160}/></Field><Field label="Phone (optional)"><input name="customerPhone" type="tel" maxLength={50}/></Field></div>
        </div>}
      </div>
      {project && <Field label="Project status"><select name="status" defaultValue={project.status}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></Field>}
      <Field label="Notes"><textarea name="notes" rows={3} maxLength={4000} defaultValue={project?.notes}/></Field>
      <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">{project ? "Save project details" : "Create project"}</button></div>
    </form>
  </Dialog>;
}

export function Projects({ workspace, onOpen, onNew, onEdit, onDuplicate, onArchive, readOnly, onTutorial }: {
  workspace: Workspace; onOpen: (id: string) => void; onNew: () => void; onEdit: (project: Project) => void;
  onDuplicate: (project: Project) => void; onArchive: (project: Project) => void; readOnly: boolean; onTutorial?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Active");
  const rows = workspace.projects.filter((project) => {
    const customer = workspace.customers.find((entry) => entry.id === project.customerId);
    const values = [project.name, project.code, project.site, customer?.name, ...project.quotes.map((quote) => quote.number)];
    return (filter === "Archived" ? project.archived : !project.archived && (filter === "Active" || filter === project.status)) &&
      values.some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()));
  }).sort((a, b) => b.updated.localeCompare(a.updated));
  return <section>
    <PageHeading title="Projects" description="Opening schedules, estimates, and quotations in one place.">
      {onTutorial && <button type="button" className="btn" onClick={onTutorial}>Add tutorial references</button>}
      {!readOnly && <button type="button" className="btn btn-primary" onClick={onNew}><Plus size={17}/>New Project</button>}
    </PageHeading>
    <div className="section-surface">
      <div className="list-toolbar">
        <label className="search"><Search size={16}/><input aria-label="Search projects" placeholder="Search project, customer, or quote" value={search} onChange={(event) => setSearch(event.target.value)}/></label>
        <select aria-label="Filter projects" value={filter} onChange={(event) => setFilter(event.target.value)}><option>Active</option>{statuses.map((status) => <option key={status}>{status}</option>)}<option>Archived</option></select>
        <span className="muted result-count">{rows.length} {rows.length === 1 ? "project" : "projects"}</span>
      </div>
      {rows.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Project</th><th>Status</th><th>Items</th><th>Quotation</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{rows.map((project) => {
          const total = currentQuote(project)?.totals.total;
          const customer = workspace.customers.find((entry) => entry.id === project.customerId);
          return <tr key={project.id}>
            <td><strong>{project.name}</strong><small>{project.code}{customer && ` · ${customer.name}`}{project.demo && " · Sample"}</small></td>
            <td><span className="pill">{project.archived ? "Archived" : project.status}</span></td><td>{project.items.length}</td>
            <td>{total === undefined ? "—" : money(total, workspace.settings.currency)}</td><td>{dateLabel(project.updated)}</td>
            <td><div className="table-actions">
              <button type="button" className="btn btn-small" onClick={() => onOpen(project.id)}>Open <ArrowUpRight size={14}/></button>
              {!readOnly && <>
                <button type="button" className="btn btn-ghost icon-btn" aria-label={`Edit ${project.name}`} onClick={() => onEdit(project)}><Pencil size={15}/></button>
                <button type="button" className="btn btn-ghost icon-btn" aria-label={`Duplicate ${project.name}`} onClick={() => onDuplicate(project)}><Copy size={15}/></button>
                <button type="button" className="btn btn-ghost icon-btn" aria-label={`${project.archived ? "Restore" : "Archive"} ${project.name}`} onClick={() => onArchive(project)}>{project.archived ? <RotateCcw size={15}/> : <Archive size={15}/>}</button>
              </>}
            </div></td>
          </tr>;
        })}</tbody></table></div> : <div className="empty-state"><FolderOpen size={28}/><h2>{search ? "No matching projects" : "No projects here yet"}</h2><p>{search ? "Try a project name, customer, or quotation number." : "Create a project to start an opening schedule."}</p></div>}
    </div>
  </section>;
}

function CustomerDialog({ customer, onClose, onSave }: { customer: Customer | null; onClose: () => void; onSave: (customer: Customer) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    if (!value("name")) return;
    onSave({ id: customer?.id ?? id(), name: value("name"), email: value("email"), phone: value("phone"), address: value("address"), notes: value("notes") });
  };
  return <Dialog title={customer ? "Edit customer" : "New customer"} onClose={onClose}><form className="dialog-form" onSubmit={submit}>
    <Field label="Customer name"><input name="name" defaultValue={customer?.name} required maxLength={120} autoFocus/></Field>
    <div className="form-grid">
      <Field label="Email"><input type="email" name="email" defaultValue={customer?.email} maxLength={160}/></Field>
      <Field label="Phone"><input type="tel" name="phone" defaultValue={customer?.phone} maxLength={50}/></Field>
    </div>
    <Field label="Address"><input name="address" defaultValue={customer?.address} maxLength={250}/></Field>
    <Field label="Notes"><textarea name="notes" defaultValue={customer?.notes} maxLength={4000} rows={3}/></Field>
    <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary">Save customer</button></div>
  </form></Dialog>;
}

export function Customers({ workspace, onUpdate, onOpen, onNewProject, readOnly }: {
  workspace: Workspace; onUpdate: (patch: WorkspacePatch) => void; onOpen: (id: string) => void; onNewProject: (customerId: string) => void; readOnly: boolean;
}) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Customer | null | undefined>();
  const [selected, setSelected] = useState("");
  const customer = workspace.customers.find((entry) => entry.id === selected);
  const records = workspace.customers.filter((entry) => [entry.name, entry.email, entry.phone].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));
  return <section>
    <PageHeading title="Customers" description="Manage contact details and open a customer’s project history.">
      {!readOnly && <button type="button" className="btn btn-primary" onClick={() => setEditing(null)}><Plus size={17}/>New customer</button>}
    </PageHeading>
    <div className="section-surface">
      <div className="list-toolbar"><label className="search"><Search size={16}/><input aria-label="Search customers" placeholder="Search customers" value={search} onChange={(event) => setSearch(event.target.value)}/></label></div>
      {records.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Projects</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{records.map((entry) => <tr key={entry.id}><td><button type="button" className="text-button" onClick={() => setSelected(entry.id)}>{entry.name}</button></td>
          <td>{entry.email || "—"}</td><td>{entry.phone || "—"}</td><td>{workspace.projects.filter((project) => project.customerId === entry.id).length}</td>
          <td>{!readOnly && <button type="button" className="btn btn-small" onClick={() => setEditing(entry)}>Edit customer</button>}</td></tr>)}</tbody></table></div>
        : <div className="empty-state"><UsersRound size={27}/><h2>No customers found</h2><p>Add a customer to reuse their details on future quotations.</p></div>}
    </div>
    {customer && <div className="section-surface detail-panel">
      <div className="section-heading"><div><h2>{customer.name}</h2><p>{[customer.address, customer.notes].filter(Boolean).join(" · ") || "Project history"}</p></div>
        {!readOnly && <button type="button" className="btn" onClick={() => onNewProject(customer.id)}><Plus size={16}/>New project for customer</button>}</div>
      {workspace.projects.filter((project) => project.customerId === customer.id).map((project) => <div key={project.id} className="history-row"><span>{project.name}</span><span className="muted">{project.archived ? "Archived" : project.status}</span><button type="button" className="btn btn-small" onClick={() => onOpen(project.id)}>Open project</button></div>)}
    </div>}
    {editing !== undefined && <CustomerDialog customer={editing} onClose={() => setEditing(undefined)} onSave={(entry) => {
      onUpdate((current) => ({ ...current, customers: current.customers.some((customer) => customer.id === entry.id) ? current.customers.map((customer) => customer.id === entry.id ? entry : customer) : [...current.customers, entry] }));
      setSelected(entry.id);
      setEditing(undefined);
    }}/>}
  </section>;
}

export function Overview({ workspace, onOpen, onProjects }: { workspace: Workspace; onOpen: (id: string) => void; onProjects: () => void }) {
  const active = workspace.projects.filter((project) => !project.archived);
  const figures = active.map((project) => {
    const draft = quoteTotals(project, workspace.settings.cutting);
    const value = currentQuote(project)?.totals.total ?? (draft.problems.length ? 0 : draft.total);
    return { project, value, ...paymentBalance(project) };
  });
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const fmt = (value: number) => money(value, workspace.settings.currency);
  const unapproved = figures.filter(({ project }) => project.status === "Draft" || project.status === "Quoted");
  const approved = figures.filter(({ project }) => project.status === "Approved" || project.status === "In fabrication");
  return <section>
    <PageHeading title="Overview" description="Current project values and recorded receipts."><button type="button" className="btn" onClick={onProjects}>View projects <ArrowUpRight size={16}/></button></PageHeading>
    <div className="section-surface overview-metrics">
      <dl><dt>Draft and quoted value</dt><dd>{fmt(sum(unapproved.map(({ value }) => value)))}</dd></dl>
      <dl><dt>Approved work</dt><dd>{fmt(sum(approved.map(({ value }) => value)))}</dd></dl>
      <dl><dt>Payments received</dt><dd>{fmt(sum(figures.map(({ paid }) => paid)))}</dd></dl>
      <dl><dt>Outstanding balance</dt><dd>{fmt(sum(figures.map(({ outstanding }) => outstanding)))}</dd></dl>
    </div>
    <div className="section-surface detail-panel">
      <div className="section-heading"><div><h2>Recent projects</h2><p>Latest saved project activity.</p></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Project</th><th>Status</th><th>Work value</th><th>Modeled stock utilization</th><th></th></tr></thead>
        <tbody>{figures.sort((a, b) => b.project.updated.localeCompare(a.project.updated)).slice(0, 8).map(({ project, value }) => {
          const scopedItems = project.items.filter((item) => project.plan?.scope.includes(item.id));
          const planCurrent = project.plan && !project.plan.problems.length && project.plan.fingerprint === fingerprint(project, workspace.settings.cutting, scopedItems);
          const bars = planCurrent ? project.plan?.bars ?? [] : [];
          const sheets = planCurrent ? project.plan?.sheets ?? [] : [];
          const al = sum(bars.map((bar) => bar.stock));
          const sheetArea = sum(sheets.map((sheet) => sheet.purchased));
          const ratios = [al ? `Aluminum ${Math.round(sum(bars.map((bar) => bar.finished)) / al * 100)}%` : "", sheetArea ? `Sheets / rolls ${Math.round(sum(sheets.map((sheet) => sheet.used)) / sheetArea * 100)}%` : ""].filter(Boolean);
          return <tr key={project.id}><td><strong>{project.name}</strong><small>{project.code}</small></td><td><span className="pill">{project.status}</span></td>
            <td>{value ? fmt(value) : "—"}</td><td>{ratios.join(" · ") || "—"}{ratios.length > 0 && scopedItems.length < project.items.length && <small>Selected items</small>}</td>
            <td><button type="button" className="btn btn-small" onClick={() => onOpen(project.id)}>Open project <ArrowUpRight size={14}/></button></td></tr>;
        })}</tbody></table></div>
    </div>
  </section>;
}
