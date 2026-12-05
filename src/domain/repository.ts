import { decodeWorkspace } from "./schema";
import type { Workspace } from "./model";

export type Role = "owner" | "estimator" | "viewer";
export type RecordVersion = { workspace: Workspace | null; revision: number; role?: Role; shop?: string; email?: string };
export interface WorkspaceRepository {
  load(): Promise<RecordVersion>;
  save(workspace: Workspace, revision: number): Promise<number>;
}

const key = "manalo-glass.workspace.v1";
const backupKey = `${key}.backup`;

function parseRecord(raw: string): RecordVersion {
  const value = JSON.parse(raw);
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) throw new Error("Invalid workspace revision.");
  return { workspace: decodeWorkspace(value.workspace), revision: value.revision };
}

export function saveLocal(workspace: Workspace, revision: number, storage: Storage = localStorage) {
  const previous = storage.getItem(key);
  const currentRevision = previous ? parseRecord(previous).revision : 0;
  if (currentRevision !== revision) throw new Error("A newer workspace is saved in another tab. Export your edits before reloading.");
  const next = revision + 1;
  const payload = JSON.stringify({ revision: next, workspace });
  if (previous) {
    try { storage.setItem(backupKey, previous); }
    catch { /* Updating the current record is still atomic in localStorage. */ }
  }
  storage.setItem(key, payload);
  return next;
}

function recoverLocal(storage: Storage = localStorage): RecordVersion {
  const previous = storage.getItem(backupKey);
  if (!previous) throw new Error("No previous workspace backup is available.");
  const recovered = parseRecord(previous);
  const unreadable = storage.getItem(key);
  if (unreadable) storage.setItem(`${key}.recovery`, unreadable);
  storage.setItem(key, previous);
  return recovered;
}

export const localRepository = {
  async load(storage: Storage = localStorage): Promise<RecordVersion> {
    const raw = storage.getItem(key);
    if (!raw) return { workspace: null, revision: 0 };
    try { return parseRecord(raw); }
    catch { throw new Error("The saved sample workspace is unreadable. Try the previous saved copy."); }
  },
  async save(workspace, revision) { return saveLocal(workspace, revision); },
  recover: recoverLocal,
} satisfies WorkspaceRepository & { recover: typeof recoverLocal };

export async function requestShop<T>(method: string, body?: unknown): Promise<T> {
  const response = await fetch("/api/shop", {
    method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store",
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "The shop workspace is unavailable.");
  return value as T;
}

export const shopRepository: WorkspaceRepository = {
  load: () => requestShop<RecordVersion>("GET"),
  async save(workspace, revision) {
    const result = await requestShop<{ revision: number }>("PUT", { workspace, revision });
    return result.revision;
  },
};

export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadText = downloadFile;
