"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowUpRight, Boxes, Check, ChevronRight, Cloud, CloudAlert, FileText, FolderOpen, LayoutDashboard,
  List, LogOut, Menu, Moon, PanelTop, Pencil, Plus, Receipt, Ruler, Scissors, Settings2, Sun, UsersRound, X,
} from "lucide-react";
import { estimate } from "@/domain/engine";
import { demoFabricationMaterials } from "@/domain/catalog";
import { instantiateTemplate, withTemplate, type DesignTemplate } from "@/domain/design-templates";
import { layout } from "@/domain/geometry";
import { duplicateItem, nextItemTag } from "@/domain/transactions";
import { createDemo } from "@/domain/seed";
import { companyName, id, money, type Item, type Project, type ProjectPatch, type Workspace } from "@/domain/model";
import { requestShop } from "@/domain/repository";
import { createTutorialProjects } from "@/domain/tutorial-references";
import { CuttingView, EstimateView, ItemsView, PaymentsView, QuoteView } from "./business";
import { Designer } from "./designer";
import { DesignCatalog } from "./designer/design-catalog";
import { Customers, Overview, ProjectDialog, Projects } from "./projects";
import { Materials } from "./materials";
import { ShopSettings } from "./shop-settings";
import { Field, Mark } from "./ui";
import { useWorkspace } from "./use-workspace";

const sections = [
  { label: "Projects", icon: FolderOpen }, { label: "Materials", icon: Boxes }, { label: "Customers", icon: UsersRound },
  { label: "Overview", icon: LayoutDashboard }, { label: "Settings", icon: Settings2 },
] as const;
const tabs = [
  { label: "Items", mobile: "Items", icon: List }, { label: "Designer", mobile: "Design", icon: PanelTop }, { label: "Estimate", mobile: "Estimate", icon: Ruler },
  { label: "Cutting Plans", mobile: "Cuts", icon: Scissors }, { label: "Quotation", mobile: "Quote", icon: FileText }, { label: "Payments", mobile: "Payments", icon: Receipt },
] as const;
type Section = typeof sections[number]["label"] | "Project";
type Tab = typeof tabs[number]["label"];
type DesignDraft = { item: Item; templateId: string };
type RecentDesign = { templateId: string; projectId?: string; itemId?: string };

const recentDesignKey = "manalo-glass.design-history.v1";

function readRecentDesigns(): RecentDesign[] {
  try {
    const saved = JSON.parse(localStorage.getItem(recentDesignKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((entry) => entry && typeof entry.templateId === "string").slice(0, 4) : [];
  } catch { return []; }
}

function Brand() {
  return <><Mark/><div><strong>{companyName}</strong><span>Fabrication Studio</span></div></>;
}

function ShopEntry({ configured, message, onSignedIn }: { configured: boolean; message: string; onSignedIn: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await requestShop("POST", { email: fields.get("email"), password: fields.get("password") });
      await onSignedIn();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed."); }
    finally { setPending(false); }
  };
  return <div className="entry-screen">
    <div className="entry-card section-surface">
      <div className="entry-brand"><Brand/></div>
      <h1>Shop workspace</h1>
      {!configured ? <p className="muted">The shop connection needs Supabase credentials. The sample workspace is available on this device.</p>
        : <form className="entry-form" onSubmit={signIn}>
          <Field label="Email"><input name="email" autoComplete="username" type="email" required/></Field>
          <Field label="Password"><input name="password" type="password" autoComplete="current-password" required/></Field>
          {(error || message && message !== "Sign in to open the shop workspace.") && <div className="notice notice-error" role="alert">{error || message}</div>}
          <button className="btn btn-primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        </form>}
      <Link className="text-button" href="/"><ArrowLeft size={15}/>Open sample workspace</Link>
    </div>
  </div>;
}

function newProject(workspace: Workspace, { name, site, customerId, notes, status }: Pick<Project, "name" | "site" | "customerId" | "notes" | "status">, demo: boolean): Project {
  const timestamp = new Date().toISOString();
  const uuid = id();
  return {
    name, site, customerId, notes, status, id: uuid, code: `MG-${timestamp.slice(2, 4)}-${uuid.slice(0, 5).toUpperCase()}`, created: timestamp, updated: timestamp, demo,
    items: [], pricing: structuredClone(workspace.settings.pricing), materials: structuredClone(workspace.materials), rules: structuredClone(workspace.rules), quotes: [], payments: [],
  };
}

export function Studio({ mode, configured = true }: { mode: "demo" | "shop"; configured?: boolean }) {
  const router = useRouter();
  const store = useWorkspace(mode, configured);
  const state = store.workspace;
  const [section, setSection] = useState<Section>("Project");
  const [tab, setTab] = useState<Tab>("Designer");
  const [projectId, setProjectId] = useState("");
  const [selected, setSelected] = useState("");
  const [scope, setScope] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<Project | null | undefined>();
  const [initialCustomer, setInitialCustomer] = useState("");
  const [returnFromMaterials, setReturnFromMaterials] = useState(false);
  const [toast, setToast] = useState("");
  const [sessionAction, setSessionAction] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [catalogMode, setCatalogMode] = useState<"add" | "change">();
  const [designDrafts, setDesignDrafts] = useState<Record<string, DesignDraft | undefined>>({});
  const [recentDesigns, setRecentDesigns] = useState<RecentDesign[]>([]);
  const isDemo = mode === "demo";
  const readOnly = store.record?.role === "viewer";
  const canManage = isDemo || store.record?.role === "owner";

  const project = state?.projects.find((entry) => entry.id === (readOnly ? projectId || state.activeProject : state.activeProject)) ?? state?.projects.find((entry) => !entry.archived);
  const selectedItem = project?.items.find((item) => item.id === selected) ?? project?.items[0] ?? null;
  const estimateData = useMemo(() => state && project ? estimate(project, project.items, state.settings.cutting) : null, [project, state]);
  const draft = project ? designDrafts[project.id] : undefined;
  const designerProject = useMemo(() => project && draft ? { ...project, items: [...project.items, draft.item] } : project, [project, draft]);
  const draftEstimate = useMemo(() => state && draft && designerProject ? estimate(designerProject, designerProject.items, state.settings.cutting) : null, [state, draft, designerProject]);
  const customer = state?.customers.find((record) => record.id === project?.customerId) ?? null;

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((current) => current === message ? "" : current), 4200);
  };
  const navigate = (target: Section) => { setSection(target); setMenu(false); if (target === "Materials") setReturnFromMaterials(false); };
  const openProject = (active: string, initialTab: Tab = "Designer") => {
    setProjectId(active);
    setSelected("");
    setScope([]);
    setSection("Project");
    setTab(initialTab);
    setMenu(false);
    if (!readOnly) store.update((current) => current.activeProject === active ? current : { ...current, activeProject: active });
  };
  const updateProject = (patch: ProjectPatch) => {
    if (!project) return;
    store.update((current) => ({
      ...current,
      projects: current.projects.map((entry) => {
        if (entry.id !== project.id) return entry;
        const updated = patch(entry);
        return updated === entry ? entry : { ...updated, updated: new Date().toISOString() };
      }),
    }));
  };
  const askNewProject = (customerId = "") => { setInitialCustomer(customerId); setEditing(null); };
  const addItem = () => {
    if (!project || readOnly) return;
    if (draft) { setTab("Designer"); return; }
    setRecentDesigns(readRecentDesigns());
    setCatalogMode("add");
  };
  const rememberDesign = (templateId: string, source?: Item) => {
    const history = readRecentDesigns();
    const entry = source ? { templateId, projectId: project?.id, itemId: source.id } : history.find((entry) => entry.templateId === templateId) ?? { templateId };
    const next = [entry, ...history.filter((entry) => entry.templateId !== templateId)].slice(0, 4);
    setRecentDesigns(next);
    try { localStorage.setItem(recentDesignKey, JSON.stringify(next)); } catch { /* Session history still works. */ }
  };
  const discardDraft = () => {
    if (!project) return;
    setDesignDrafts((current) => ({ ...current, [project.id]: undefined }));
  };
  const chooseDesign = (template: DesignTemplate, custom = false) => {
    if (!project || readOnly) return "This project is read-only.";
    if (catalogMode === "change") {
      const current = draft?.item ?? selectedItem;
      if (!current) return "Select an opening to change its design.";
      const item = withTemplate(current, template, project);
      const problem = layout(item, project.materials).problems[0];
      if (problem) return `${problem.message} Adjust the opening before replacing its design.`;
      if (draft) setDesignDrafts((drafts) => ({ ...drafts, [project.id]: { item, templateId: template.id } }));
      else {
        updateProject((entry) => ({ ...entry, items: entry.items.map((existing) => existing.id === item.id ? item : existing) }));
        rememberDesign(template.id, item);
      }
    } else {
      const previous = recentDesigns.find((entry) => entry.templateId === template.id);
      const previousItem = state?.projects.find(({ id }) => id === previous?.projectId)?.items.find(({ id }) => id === previous?.itemId);
      const item = instantiateTemplate(template, project, previousItem);
      setDesignDrafts((drafts) => ({ ...drafts, [project.id]: { item, templateId: template.id } }));
      rememberDesign(template.id);
      setAdvanced(custom);
    }
    setCatalogMode(undefined);
    setTab("Designer");
  };
  const updateDesigner = (patch: ProjectPatch) => {
    if (!project || !draft) { updateProject(patch); return; }
    setDesignDrafts((drafts) => {
      const active = drafts[project.id];
      if (!active) return drafts;
      const item = patch({ ...project, items: [...project.items, active.item] }).items.find(({ id }) => id === active.item.id);
      return item ? { ...drafts, [project.id]: { ...active, item } } : drafts;
    });
  };
  const saveDesign = async () => {
    if (!project || readOnly) return;
    if (draft) {
      const item = draft.item;
      updateProject((current) => {
        if (current.items.some(({ id }) => id === item.id)) return current;
        const duplicateTag = current.items.some(({ tag }) => tag.toUpperCase() === item.tag.toUpperCase());
        return { ...current, items: [...current.items, duplicateTag ? { ...item, tag: nextItemTag(current.items, item.tag) } : item] };
      });
      setSelected(item.id);
      setScope([]);
      rememberDesign(draft.templateId, item);
      discardDraft();
    }
    if (await store.flush()) notify("Item saved.");
  };
  const editMaterials = () => { setReturnFromMaterials(true); setSection("Materials"); };
  const sample = (reset: boolean) => {
    if (!isDemo) return;
    const seed = createDemo();
    store.update((current) => ({
      ...current,
      customers: [...current.customers, ...seed.customers.filter((entry) => !current.customers.some((customer) => customer.id === entry.id))],
      projects: [...current.projects.filter((entry) => !reset || !seed.projects.some((candidate) => candidate.id === entry.id)),
        ...seed.projects.filter((entry) => reset || !current.projects.some((known) => known.id === entry.id))],
      activeProject: seed.activeProject,
    }));
    openProject(seed.activeProject);
    notify(reset ? "Sample projects restored." : "Sample project opened.");
  };

  if (!state) {
    if (mode === "shop" && (!configured || store.loadMessage)) return <ShopEntry configured={configured} message={store.loadMessage} onSignedIn={store.reload}/>;
    return <div className="entry-screen"><div className="entry-card section-surface"><div className="entry-brand"><Brand/></div>
      {store.loadMessage ? <><h1>Open workspace</h1><p role="alert">{store.loadMessage}</p><div className="action-row">
        <button className="btn btn-primary" onClick={store.recover}>Restore previous save</button><button className="btn" onClick={store.reload}>Try again</button>
      </div></> : <p className="muted" role="status">Opening workspace…</p>}
    </div></div>;
  }

  const currentSection = section === "Project" && !project ? "Projects" : section;
  const missingDemoFabrication = isDemo && project?.demo
    ? demoFabricationMaterials.filter((addition) => !project.materials.some((material) => material.id === addition.id))
    : [];
  function installDemoFabrication() {
    if (!project || readOnly || !missingDemoFabrication.length) return;
    store.update((current) => {
      const library = new Map(current.materials.map((material) => [material.id, material]));
      const extras = missingDemoFabrication.map((material) => ({ ...(library.get(material.id) ?? material) }));
      return {
        ...current,
        materials: [...current.materials, ...extras.filter((material) => !library.has(material.id))],
        projects: current.projects.map((entry) => entry.id === project.id ? {
          ...entry, updated: new Date().toISOString(), materials: [...entry.materials, ...extras.filter((material) => !entry.materials.some((existing) => existing.id === material.id))],
        } : entry),
      };
    });
    notify("Demo profiles and hardware added to this project.");
  }
  const projectProps = project && estimateData ? {
    project, settings: state.settings, customer, estimate: estimateData, onUpdate: updateProject,
    selectedId: selectedItem?.id ?? "", selectedIds: scope, onSelectionChange: setScope, onSelect: setSelected,
    onDesign: () => setTab("Designer"), onAdd: addItem, onMaterials: editMaterials, onNotify: notify, readOnly,
    onCutting: () => setTab("Cutting Plans"), catalog: state.materials,
  } : null;
  const logoLink = isDemo ? "/shop" : "/";
  const topProject = state.projects.find((entry) => entry.id === state.activeProject && !entry.archived);
  const needsTutorial = isDemo && !state.projects.some((entry) => entry.id === "demo-tutorial-mobile");

  return <div className={`app-shell${collapsed ? " rail-collapsed" : ""}`} data-theme={state.settings.theme}>
    <a className="skip-link" href="#workspace">Skip to workspace</a>
    {menu && <button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenu(false)}/>}
    <aside className={`app-sidebar${menu ? " menu-open" : ""}`} aria-label="Main navigation">
      <div className="sidebar-brand"><Brand/><button type="button" className="rail-close" aria-label="Close navigation" onClick={() => setMenu(false)}><X size={19}/></button></div>
      <nav className="nav-list" aria-label="Workspace">
        <p className="nav-label">Workspace</p>
        {sections.map(({ label, icon: Icon }) => <button type="button" key={label} title={label}
          className={`nav-link${currentSection === label || currentSection === "Project" && label === "Projects" ? " nav-current" : ""}`}
          aria-current={currentSection === label || currentSection === "Project" && label === "Projects" ? "page" : undefined}
          onClick={() => navigate(label)}><Icon size={18} strokeWidth={1.7}/><span>{label}</span></button>)}
      </nav>
      {topProject && <div className="sidebar-project"><p className="nav-label">Current project</p>
        <button type="button" className="nav-project" title={topProject.name} onClick={() => openProject(topProject.id)}><span className="project-glyph"><PanelTop size={16}/></span><span className="project-rail-name"><strong>{topProject.name}</strong><small>{topProject.code}</small></span><ChevronRight size={15} className="project-chevron"/></button>
      </div>}
      <div className="sidebar-footer"><div className="workspace-identity"><span className="workspace-dot"/><div><strong>{isDemo ? "Sample workspace" : store.record?.shop ?? "Shop workspace"}</strong><small>{isDemo ? "Saved on this device" : store.record?.role}</small></div></div>
        {isDemo ? <Link className="shop-entry-link" href={logoLink}>Shop sign-in <ArrowUpRight size={13}/></Link>
          : <button type="button" className="shop-entry-link" onClick={async () => {
            setSessionAction("Signing out…");
            try {
              if (store.saveState !== "Saved" && !await store.flush()) { setSessionAction(""); return; }
              await requestShop("DELETE"); router.replace("/"); router.refresh();
            } catch (error) { notify(error instanceof Error ? error.message : "Sign-out failed."); setSessionAction(""); }
          }}><LogOut size={14}/>{sessionAction || "Sign out"}</button>}
      </div>
    </aside>
    <main className="app-main" id="workspace">
      <header className="app-topbar">
        <div className="topbar-left">
          <button type="button" className="btn btn-ghost icon-btn desktop-menu" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} onClick={() => setCollapsed(!collapsed)}><Menu size={19}/></button>
          <button type="button" className="btn btn-ghost icon-btn mobile-menu" aria-expanded={menu} aria-label="Open navigation" onClick={() => setMenu(true)}><Menu size={21}/></button>
          <div className="topbar-mobile-brand"><Mark/><strong>{companyName}</strong></div>
          <div className="breadcrumbs">
            {currentSection === "Project" && project ? <><button type="button" className="text-button" onClick={() => navigate("Projects")}>Projects</button><ChevronRight size={14}/><span>{project.code}</span></> : <span>{currentSection}</span>}
          </div>
        </div>
        <div className="topbar-right">
          <span className={`save-status ${store.saveState === "Save failed" ? "save-error" : ""}`} role="status">{store.saveState === "Save failed" ? <CloudAlert size={17}/> : store.saveState === "Saving" ? <Cloud size={17}/> : <Check size={16}/>}<span>{store.saveState}</span></span>
          {canManage && <button className="btn btn-ghost icon-btn theme-switch" type="button" aria-label={state.settings.theme === "light" ? "Use dark theme" : "Use light theme"} onClick={() => store.update((current) => ({ ...current, settings: { ...current.settings, theme: current.settings.theme === "light" ? "dark" : "light" } }))}>
            {state.settings.theme === "light" ? <Moon size={17}/> : <Sun size={17}/>}</button>}
          {!readOnly && currentSection !== "Projects" && <button type="button" className="btn new-project-button" aria-label="New Project" onClick={() => askNewProject()}><Plus size={16}/><span>New Project</span></button>}
        </div>
      </header>
      {store.error && <div className="notice notice-error shell-notice" role="alert">{store.error} <button type="button" className="btn btn-small" onClick={() => void store.flush()}>Retry save</button></div>}
      {project && projectProps && currentSection === "Project" ? <>
        <div className="project-top">
          <div className="project-title-row">
            <div className="project-heading">
              <div className="project-heading-line"><h1>{project.name}</h1><span className="pill draft-status">{project.archived ? "Archived" : project.status}</span></div>
              <p>
                {project.site && <><span>{project.site}</span><i/></>}
                {customer ? <><span>{customer.name}</span><i/></> : !readOnly && <><button type="button" className="text-button" onClick={() => setEditing(project)}>Add customer</button><i/></>}
                <span>{project.items.length} {project.items.length === 1 ? "item" : "items"}</span>
              </p>
            </div>
            <div className="project-actions">
              {!readOnly && <>
                <button className="btn btn-ghost icon-btn project-edit" type="button" aria-label="Edit project details" title="Edit project details" onClick={() => setEditing(project)}><Pencil size={16}/></button>
                <button type="button" className="btn project-save" onClick={async () => { if (await store.flush()) notify("Project saved."); }} disabled={store.saveState === "Saving"}>Save project</button>
              </>}
              {tab === "Designer" ? <button type="button" className="btn btn-primary" onClick={() => setTab("Quotation")}><FileText size={16}/>Preview quotation</button>
                : <button type="button" className="btn btn-primary" onClick={() => setTab("Designer")}><PanelTop size={16}/>Open designer</button>}
            </div>
          </div>
          <nav className="project-tabs" aria-label="Project sections">
            {tabs.map(({ label, mobile, icon: Icon }) => <button type="button" key={label} aria-label={label} aria-current={label === tab ? "page" : undefined} className={label === tab ? "tab-active" : ""} onClick={() => setTab(label)}><Icon size={16} strokeWidth={1.75}/><span className="tab-full">{label}</span><span className="tab-short">{mobile}</span></button>)}
          </nav>
        </div>
        <div className={`workspace-view ${tab === "Designer" ? "designer-view" : ""}`} key={project.id}>
          {tab === "Designer" && designerProject && <Designer project={designerProject} item={draft?.item ?? selectedItem} settings={state.settings} estimate={draftEstimate ?? projectProps.estimate} onUpdate={updateDesigner} onSelect={setSelected} onAdd={addItem} onEditMaterials={editMaterials} readOnly={readOnly}
            advanced={advanced} setAdvanced={setAdvanced} onSave={saveDesign} onDiscard={draft ? discardDraft : undefined}
            onAluminumPolicy={(Aluminum) => updateProject((current) => ({ ...current, pricing: { ...current.pricing, policies: { ...current.pricing.policies, Aluminum } } }))}
            recentDesigns={recentDesigns.map(({ templateId }) => templateId)} onRecentDesign={rememberDesign}
            onChangeDesign={() => { setRecentDesigns(readRecentDesigns()); setCatalogMode("change"); }}
            onInstallFabricationMaterials={missingDemoFabrication.length && !readOnly ? installDemoFabrication : undefined}/>}
          {tab === "Items" && <ItemsView {...projectProps}/>}
          {tab === "Estimate" && <EstimateView {...projectProps}/>}
          {tab === "Cutting Plans" && <CuttingView {...projectProps}/>}
          {tab === "Quotation" && <QuoteView {...projectProps}/>}
          {tab === "Payments" && <PaymentsView {...projectProps}/>}
        </div>
        {tab === "Designer" && <footer className="designer-foot"><span><span className="live-dot"/>Live material estimate</span><span><strong>{estimateData?.problems.length ? "Review estimate" : money(estimateData?.base ?? 0, state.settings.currency)}</strong><button className="text-button" type="button" onClick={() => setTab("Estimate")}>View estimate <ArrowUpRight size={14}/></button></span></footer>}
      </> : <div className="workspace-view page-workspace">
        {currentSection === "Projects" && <Projects workspace={state} onOpen={openProject} onNew={() => askNewProject()} onEdit={setEditing} readOnly={readOnly}
          onTutorial={needsTutorial ? () => {
            store.update((current) => ({ ...current, projects: [...current.projects, ...createTutorialProjects().filter((reference) => !current.projects.some(({ id }) => id === reference.id))] }));
            notify("Tutorial references added.");
          } : undefined}
          onDuplicate={(entry) => {
            const copy = { ...newProject(state, { ...entry, name: `${entry.name} (copy)`, status: "Draft" }, isDemo),
              items: entry.items.map((item) => ({ ...duplicateItem(item, []), tag: item.tag })), pricing: structuredClone(entry.pricing), materials: structuredClone(entry.materials), rules: structuredClone(entry.rules) };
            store.update((current) => ({ ...current, projects: [...current.projects, copy], activeProject: copy.id }));
            openProject(copy.id, "Items");
          }}
          onArchive={(entry) => { store.update((current) => ({ ...current, activeProject: current.activeProject === entry.id && !entry.archived ? "" : current.activeProject, projects: current.projects.map((project) => project.id === entry.id ? { ...project, archived: !project.archived, updated: new Date().toISOString() } : project) })); notify(entry.archived ? "Project restored." : "Project archived."); }}/>}
        {currentSection === "Customers" && <Customers workspace={state} onUpdate={store.update} onOpen={openProject} onNewProject={askNewProject} readOnly={readOnly}/>}
        {currentSection === "Materials" && <Materials materials={state.materials} currency={state.settings.currency} readOnly={!canManage}
          onReturn={returnFromMaterials && project ? () => { setSection("Project"); setTab("Estimate"); } : undefined}
          onChange={(materials) => store.update((current) => ({ ...current, materials }))} onNotify={notify}/>}
        {currentSection === "Overview" && <Overview workspace={state} onOpen={openProject} onProjects={() => navigate("Projects")}/>}
        {currentSection === "Settings" && <ShopSettings workspace={state} mode={mode} readOnly={!canManage} onUpdate={store.update} onSample={sample} onNotify={notify}/>}
      </div>}
    </main>
    {catalogMode && project && <DesignCatalog project={project} mode={catalogMode} recent={recentDesigns.map(({ templateId }) => templateId)}
      replacesCustom={catalogMode === "change" && ((draft?.item ?? selectedItem)?.scene.kind === "split" || (draft?.item ?? selectedItem)?.offered !== undefined || (draft?.item ?? selectedItem)?.offeredTotal !== undefined)}
      onClose={() => setCatalogMode(undefined)} onChoose={chooseDesign} onCustom={(template) => chooseDesign(template, true)} />}
    {editing !== undefined && <ProjectDialog project={editing ?? undefined} initialCustomer={initialCustomer} customers={state.customers} onClose={() => setEditing(undefined)} onSave={(fields, newCustomer) => {
      if (editing) {
        const editingId = editing.id;
        store.update((current) => ({
          ...current,
          customers: newCustomer ? [...current.customers, newCustomer] : current.customers,
          projects: current.projects.map((project) => project.id === editingId ? { ...project, ...fields, updated: new Date().toISOString() } : project),
        }));
      } else {
        const created = newProject(state, fields, isDemo);
        store.update((current) => ({ ...current, customers: newCustomer ? [...current.customers, newCustomer] : current.customers, projects: [...current.projects, created], activeProject: created.id }));
        openProject(created.id, "Items");
      }
      notify(editing ? "Project details saved." : "Project created.");
      setEditing(undefined);
    }}/>}
    {toast && <div className="toast" role="status"><Check size={17}/>{toast}<button type="button" className="btn btn-ghost icon-btn" aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15}/></button></div>}
  </div>;
}
