import { isDeepStrictEqual } from "node:util";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { workspaceSchema } from "@/domain/schema";
import { createBlankWorkspace } from "@/domain/seed";
import type { Workspace } from "@/domain/model";
import type { Role } from "@/domain/repository";

const env = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishable: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  secret: process.env.SUPABASE_SECRET_KEY,
});
const response = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
const fail = (error: string, status: number) => response({ error }, status);
const sameOrigin = (request: NextRequest) => request.headers.get("origin") === request.nextUrl.origin;

async function sessionClient() {
  const { url, publishable, secret } = env();
  if (!url || !publishable || !secret) return null;
  const jar = await cookies();
  return createServerClient(url, publishable, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => values.forEach(({ name, value, options }) => jar.set(name, value, { ...options, httpOnly: true, sameSite: "lax" })),
    },
  });
}

async function context() {
  const supabase = await sessionClient();
  if (!supabase) return { problem: fail("The shop connection needs all Supabase environment values.", 503) };
  // Verify the live user before resolving membership or accessing a shop record.
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) return { problem: fail("Sign in to open the shop workspace.", 401) };
  const user = userData.user;
  const { data: membership, error } = await supabase.from("manalo_members").select("shop_id, role")
    .eq("user_id", user.id).order("shop_id").limit(1).maybeSingle();
  if (error) return { problem: fail("Shop membership is unavailable. Check the database setup.", 503) };
  if (!membership) return { problem: fail("This account has no shop membership.", 403) };
  const { data: document, error: workspaceError } = await supabase.from("manalo_workspaces").select("document, revision").eq("shop_id", membership.shop_id).single();
  if (workspaceError) return { problem: fail("The shop workspace could not be read.", 503) };
  return { supabase, user, shopId: membership.shop_id as string, role: membership.role as Role, document };
}

function validateHistory(before: Workspace, after: Workspace) {
  if (after.projects.some((project) => project.demo)) return "Sample projects belong in the sample workspace.";
  const numbers = new Map<string, string>();
  for (const project of after.projects) {
    const revisions = new Set<number>();
    for (const quote of project.quotes) {
      const holder = numbers.get(quote.number);
      if (holder && holder !== project.id || revisions.has(quote.revision)) return "Quotation numbers and revisions must be unique.";
      if (quote.totals.problems.length || !quote.totals.lines.length) return "An issued quotation needs a complete estimate.";
      if (quote.totals.lines.some((line) => line.total !== line.unit * line.item.quantity) ||
          quote.totals.subtotal !== quote.totals.lines.reduce((sum, line) => sum + line.total, 0) ||
          quote.totals.total !== quote.totals.taxable + quote.totals.tax) return "The issued quotation totals do not reconcile.";
      revisions.add(quote.revision);
      numbers.set(quote.number, project.id);
    }
  }
  for (const previous of before.projects) {
    const next = after.projects.find((project) => project.id === previous.id);
    if (!next) return "Archive a project to keep its history.";
    for (const quote of previous.quotes) {
      if (!isDeepStrictEqual(quote, next.quotes.find((record) => record.id === quote.id))) return "Issued quotations cannot be overwritten.";
    }
    for (const payment of previous.payments) {
      const nextPayment = next.payments.find((record) => record.id === payment.id);
      if (isDeepStrictEqual(payment, nextPayment)) continue;
      if (!payment.voided && nextPayment?.voided && nextPayment.voidReason?.trim()) {
        const { voided, voidReason, ...original } = nextPayment;
        if (voided && voidReason && isDeepStrictEqual(payment, original)) continue;
      }
      return "Existing payments require a recorded void.";
    }
  }
  return null;
}

export async function GET() {
  const active = await context();
  if (active.problem) return active.problem;
  const { data: shop } = await active.supabase.from("manalo_shops").select("name").eq("id", active.shopId).maybeSingle();
  const decoded = active.document.document === null ? null : workspaceSchema.safeParse(active.document.document);
  if (decoded && !decoded.success) return fail("The saved shop document needs recovery before editing.", 409);
  return response({
    revision: active.document.revision, workspace: decoded?.data ?? null,
    shop: shop?.name ?? "Shop workspace", role: active.role, email: active.user.email,
  });
}

const credentials = z.object({ email: z.email().max(254), password: z.string().min(1).max(512) });

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Use the shop sign-in page to continue.", 403);
  const supabase = await sessionClient();
  if (!supabase) return fail("The shop connection is not configured.", 503);
  const parsed = credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Enter a valid email and password.", 400);
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return fail("Sign-in failed. Check the account details.", 401);
  return response({ ok: true });
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Use the shop sign-out control.", 403);
  const supabase = await sessionClient();
  if (!supabase) return fail("The shop connection is not configured.", 503);
  const { error } = await supabase.auth.signOut({ scope: "local" });
  return error ? fail("Sign-out failed. Try again.", 503) : response({ ok: true });
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Use the shop workspace to save changes.", 403);
  const active = await context();
  if (active.problem) return active.problem;
  if (active.role === "viewer") return fail("This account can view shop records.", 403);
  const body = await request.text();
  if (body.length > 5000000) return fail("The project workspace exceeds the save size limit.", 413);
  let raw: unknown;
  try { raw = JSON.parse(body); } catch { return fail("The workspace request was not valid JSON.", 400); }
  const input = z.object({ revision: z.number().int().nonnegative(), workspace: workspaceSchema }).safeParse(raw);
  if (!input.success) return fail(input.error.issues[0]?.message ?? "Invalid workspace data.", 400);
  if (input.data.revision !== active.document.revision) return fail("The shop workspace changed elsewhere. Export your edits before reloading.", 409);
  const saved = active.document.document === null ? undefined : workspaceSchema.safeParse(active.document.document);
  if (saved && !saved.success) return fail("The saved shop document needs recovery before editing.", 409);
  const previous = saved?.data ?? createBlankWorkspace();
  const next = input.data.workspace;
  if (active.role !== "owner" && (![["settings", previous.settings, next.settings], ["materials", previous.materials, next.materials], ["rules", previous.rules, next.rules]].every(([, before, after]) => isDeepStrictEqual(before, after)))) {
    return fail("Only owners can edit the shop settings, material catalog, and rule library.", 403);
  }
  const historyProblem = validateHistory(previous, next);
  if (historyProblem) return fail(historyProblem, 400);
  const { url, secret } = env();
  const writer = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: revision, error } = await writer.rpc("save_manalo_workspace", {
    member_id: active.user.id, target_shop: active.shopId, expected_revision: input.data.revision, payload: next,
  });
  if (error?.code === "42501") return fail("This account can no longer save the shop workspace.", 403);
  if (error) return fail("The shop workspace could not be saved.", 503);
  if (revision === null) return fail("The shop workspace changed elsewhere. Export your edits before reloading.", 409);
  return response({ revision });
}
