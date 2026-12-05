# Manalo Glass and Aluminum Trading

An estimator’s workspace for aluminum, glass, and screen projects. Change an opening, review the resulting material lines and cuts, issue a quotation, and keep the deposit with the project.

## Run the demo

Use Node.js 24 and npm. Run these commands from this folder.

```powershell
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The home route opens the sample workspace. The Puerto Princesa residence, a storefront, and a deliberately invalid fabrication project are fictional. Choose **New Project** to start a fresh estimate. Select an existing customer, add a customer in the form, or leave the customer for later.

Drafts, issued quotations, and payments save to the current browser. Use **Settings → Export workspace JSON** for a transferable backup. **Reset sample projects** restores the three original sample records. Projects you created yourself stay in the workspace. Moving from `127.0.0.1` to `localhost`, a different port, or another browser uses a separate browser-storage origin.

## Build and verify

```powershell
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:browser
npm run build
npm run start
```

Playwright can use the installed Windows Chrome or `MANALO_CHROMIUM` on another machine. Set `MANALO_TEST_URL` to target an already running server. Tests generate A4 quotation PDFs under `test-results`. Stop the development server before using the production server on the same port.

## Optional authenticated shop

1. Create or use an authorized Supabase project. Apply [the shop migration](supabase/migrations/20261205174956_manalo_shop_workspace.sql) to that project.
2. In Supabase Auth, create the shop users. Record their Auth user UUIDs.
3. In the Supabase SQL editor, run the following statements with your shop name and the owner’s actual Auth UUID. The shop ID is generated in Postgres.

```sql
with new_shop as (
  insert into public.manalo_shops(name)
  values ('Manalo Glass and Aluminum Trading')
  returning id
), membership as (
  insert into public.manalo_members(shop_id, user_id, role)
  select id, '<owner auth user UUID>'::uuid, 'owner' from new_shop
)
insert into public.manalo_workspaces(shop_id)
select id from new_shop
returning shop_id;
```

4. For each additional account, add its UUID and role to `public.manalo_members` for the returned shop ID. Owners manage shop settings, rules, and materials. Estimators edit shop projects and customers. Viewers can open records and print available documents.
5. Copy [.env.example](.env.example) to `.env.local`. Add the project URL and publishable key. Keep `SUPABASE_SECRET_KEY` server-side. Restart the development server or rebuild the production app after changing those values.
6. Open [the shop sign-in](http://127.0.0.1:3000/shop). The owner can install the starter rule library from Settings, then review the demo rules and sample prices before starting shop projects.

The shop route uses real email/password authentication, verified membership, and a revision-checked save. The shop record is a versioned JSON document scoped by its database shop ID. The SQL migration and access policies were run against an embedded PostgreSQL test instance. Testing Auth cookies and the Data API against a configured Supabase project remains open. The app uses the first accessible shop for accounts with multiple memberships.

References for setup and access policies. [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [Supabase server authentication](https://supabase.com/docs/guides/auth/server-side/nextjs) · [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Project files

- [DEMO_GUIDE.md](DEMO_GUIDE.md) walks through a fresh project and the seeded preview.
- [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md) maps the screenshot workflows to verified behavior and pending scope.
- [DESIGNER_REFERENCE_AUDIT.md](DESIGNER_REFERENCE_AUDIT.md) maps all 38 AmberGold references to real designer behavior, test evidence, and remaining rule gaps.
- [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) describe the product and visual system.
- [FABRICATION_RULES.md](FABRICATION_RULES.md) explains rule coverage, physical dimensions, pricing, and stock heuristics.

Domain logic lives in `src/domain`. The browser and Supabase repositories share a workspace format. SVG elevations and cutting diagrams are generated from project data. Documents use the browser’s print dialog and render as A4 PDFs through **Print / Save as PDF**.
