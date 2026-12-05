import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { createBlankWorkspace } from "../src/domain/seed";

const owner = "10000000-0000-4000-8000-000000000001";
const estimator = "10000000-0000-4000-8000-000000000002";
const viewer = "10000000-0000-4000-8000-000000000003";
const outsider = "10000000-0000-4000-8000-000000000004";
const home = "20000000-0000-4000-8000-000000000001";
const outside = "20000000-0000-4000-8000-000000000002";

test("shop migration isolates records, checks write roles, and rejects stale saves", async () => {
  const pg = await PGlite.create();
  try {
    await pg.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
    `);
    const migration = await readFile(new URL("../supabase/migrations/20261205174956_manalo_shop_workspace.sql", import.meta.url), "utf8");
    await pg.exec(migration);
    await pg.query("insert into auth.users values ($1), ($2), ($3), ($4)", [owner, estimator, viewer, outsider]);
    await pg.query("insert into public.manalo_shops (id, name) values ($1, 'Home'), ($2, 'Outside')", [home, outside]);
    await pg.query("insert into public.manalo_members values ($1, $2, 'owner'), ($1, $3, 'estimator'), ($1, $4, 'viewer'), ($5, $6, 'owner')", [home, owner, estimator, viewer, outside, outsider]);
    await pg.query("insert into public.manalo_workspaces(shop_id) values ($1), ($2)", [home, outside]);

    await pg.exec("set role anon");
    await assert.rejects(() => pg.query("select shop_id from public.manalo_workspaces"), /permission denied/i);
    await pg.exec("reset role; set role authenticated");
    for (const [user, permitted] of [[owner, home], [estimator, home], [viewer, home], [outsider, outside]]) {
      await pg.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
      assert.deepEqual((await pg.query("select shop_id from public.manalo_workspaces")).rows, [{ shop_id: permitted }]);
      assert.deepEqual((await pg.query("select id from public.manalo_shops")).rows, [{ id: permitted }]);
      assert.deepEqual((await pg.query("select user_id from public.manalo_members")).rows, [{ user_id: user }]);
    }
    const doc = createBlankWorkspace();
    const save = (user: string, shop: string, revision: number, payload: unknown) => pg.query<{ revision: number | null }>(
      "select public.save_manalo_workspace($1, $2, $3, $4::jsonb) as revision",
      [user, shop, revision, JSON.stringify(payload)],
    );
    await assert.rejects(() => save(owner, home, 0, doc), /permission denied/i);
    await assert.rejects(() => pg.query("update public.manalo_workspaces set document = null"), /permission denied/i);
    await pg.exec("reset role; set role service_role");
    await assert.rejects(() => save(outsider, home, 0, doc), /cannot save/i);
    await assert.rejects(() => save(viewer, home, 0, doc), /cannot save/i);
    await assert.rejects(() => save(owner, home, 0, { version: 1 }), /manalo_document_version/i);
    assert.deepEqual((await save(owner, home, 0, doc)).rows, [{ revision: 1 }]);
    assert.deepEqual((await save(owner, home, 0, doc)).rows, [{ revision: null }]);
    const next = { ...doc, customers: [{ id: "fictional", name: "Sample Customer", email: "", phone: "", address: "", notes: "" }] };
    assert.deepEqual((await save(estimator, home, 1, next)).rows, [{ revision: 2 }]);
    await assert.rejects(() => save(estimator, home, 2, { ...next, settings: { ...doc.settings, theme: "dark" } }), /Only owners/i);
    assert.deepEqual((await pg.query("select shop_id, revision from public.manalo_workspaces order by shop_id")).rows, [{ shop_id: home, revision: 2 }, { shop_id: outside, revision: 0 }]);
  } finally { await pg.close(); }
});
