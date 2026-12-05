"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Workspace, type WorkspacePatch } from "@/domain/model";
import { localRepository, saveLocal, shopRepository, type RecordVersion } from "@/domain/repository";
import { createBlankWorkspace, createDemo } from "@/domain/seed";

export type SaveState = "Saving" | "Saved" | "Save failed";

export function useWorkspace(mode: "demo" | "shop", enabled: boolean) {
  const repository = mode === "demo" ? localRepository : shopRepository;
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [record, setRecord] = useState<RecordVersion | null>(null);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("Saved");
  const [loadMessage, setLoadMessage] = useState("");
  const data = useRef<Workspace | null>(null);
  const revision = useRef(0);
  const saved = useRef<Workspace | null>(null);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const initialize = useCallback((record: RecordVersion) => {
    const initial = record.workspace ?? (mode === "demo" ? createDemo() : createBlankWorkspace());
    revision.current = record.revision;
    saved.current = record.workspace ? initial : null;
    data.current = initial;
    setRecord(record);
    setWorkspace(initial);
    setError("");
    setLoadMessage("");
  }, [mode]);

  const reload = useCallback(async () => {
    try { initialize(await repository.load()); }
    catch (cause) { setLoadMessage(cause instanceof Error ? cause.message : "The workspace could not be opened."); }
  }, [initialize, repository]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    repository.load().then((value) => { if (active) initialize(value); }).catch((cause: unknown) => {
      if (active) setLoadMessage(cause instanceof Error ? cause.message : "The workspace could not be opened.");
    });
    return () => { active = false; clearTimeout(timer.current); };
  }, [enabled, initialize, repository]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (saving.current || !data.current) return false;
    if (saved.current === data.current) return true;
    saving.current = true;
    setSaveState("Saving");
    try {
      while (data.current && saved.current !== data.current) {
        const candidate = data.current;
        revision.current = await repository.save(candidate, revision.current);
        saved.current = candidate;
      }
      setSaveState("Saved");
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The workspace could not be saved.");
      setSaveState("Save failed");
      return false;
    } finally { saving.current = false; }
  }, [repository]);

  const update = useCallback((patch: WorkspacePatch) => {
    if (!data.current || record?.role === "viewer") return;
    const next = patch(data.current);
    if (next === data.current) return;
    data.current = next;
    setWorkspace(next);
    setSaveState("Saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 240);
  }, [flush, record?.role]);

  useEffect(() => {
    const pageHide = () => {
      if (mode !== "demo" || !data.current || !saved.current && saveState === "Saved" || data.current === saved.current || saving.current) return;
      try { revision.current = saveLocal(data.current, revision.current); saved.current = data.current; }
      catch { /* The current record remains recoverable. */ }
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!data.current || data.current === saved.current || saveState === "Saved") return;
      if (mode === "demo" && saveState === "Saving") { pageHide(); if (data.current === saved.current) return; }
      event.preventDefault();
    };
    window.addEventListener("pagehide", pageHide);
    window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("pagehide", pageHide); window.removeEventListener("beforeunload", beforeUnload); };
  }, [mode, saveState]);

  const recover = () => {
    try { initialize(localRepository.recover()); }
    catch (cause) { setLoadMessage(cause instanceof Error ? cause.message : "The previous record could not be restored."); }
  };

  return { workspace, record, update, flush, saveState, error, loadMessage, reload, recover };
}
