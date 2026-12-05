# Screenshot feature checklist

Screenshot numbers refer to the 38 reference images supplied with the brief. Many screenshots show the same workflow at different stages or viewport sizes.

| Reference | Feature | Status | Evidence or scope |
| --- | --- | --- | --- |
| 1, 21, 32 | Project-first creation, existing and inline customer selection, deferred assignment, project site, saved projects, search and status | Implemented and tested | Started projects with all three customer choices in Chromium. Saved a late customer assignment after estimating, then reopened the project. Renamed, duplicated, searched, archived, restored, and exported a saved project. |
| 4, 6, 18, 28, 36 | Opening schedule with elevation, configuration, finish, glass, sizes, quantity, and prices | Implemented and tested | The new opening flowed through Designer, Estimate, Cutting Plans, and Quotation. Multi-item selections changed the estimate and cutting-plan scope. |
| 4, 6 | Copy last, reorder, and remove opening | Implemented but untested | Application actions use the same schedule and unique item IDs. Copy geometry and IDs are covered by a domain test. |
| 3, 7–10, 29, 30 | Editable opening dimensions and shared dividers | Implemented and tested | Live SVG and estimate updates, numeric centerline editing, zoomed and panned dragging, keyboard steps, invalid clearance, mobile inspector, and undo/redo. |
| 3, 11–14, 33–34 | Tubular, 798, 900, YC 38, YC 50, and screen layouts | Implemented and tested | Automated rule and packing fixtures cover the declared demo configurations. See the fabrication rule guide for exact coverage. |
| 3, 11–14, 33–34 | Supplier-specific track, accessory, lock, roller, screen, and template combinations pictured in the references | Pending | The demo uses declared profiles and compatible hardware sets. Additional series, hardware combinations, and manufacturer-specific rules require shop data and validation. |
| 3, 7, 31 | Finish, glass, quantity, and French divisions | Implemented and tested | Browser edits demonstrably propagated to estimate, drawings, and quote. French-grid horizontal and vertical bars have a quantity fixture. |
| 2, 27, 37 | Material and stock library, different prices by finish, CSV/XLSX | Implemented and tested | Changed a stock-linked material price, verified preserved draft pricing, deliberately applied the new price, mapped a CSV import, and exported and reimported XLSX. Formula and malformed price tests passed. |
| 15, 18, 23, 28, 35 | Bill of materials with rules, dimensions, provenance, categories, and cost | Implemented and tested | Browser and engine tests check the same item, billable vs. physical dimensions, missing inputs, and the PHP 28,164.42 arithmetic fixture. |
| 5, 20 | Actual aluminum bars, kerf, trims, overlength issues, and offcuts | Implemented and tested | Browser diagram and printed aluminum report reviewed. Exact-piece and length accounting tests include the supplied kerf fixture. |
| 17, 19 | Glass sheets, offcuts, guillotine sequence, roll mesh, and hard mesh | Implemented and tested | Browser glass plan and printed report reviewed. The engine suite replays cut steps and checks stock boundaries, quantity, and orientation for glass and mesh. |
| 16, 24–26 | Markup, terms, pricing adjustments, quotation and PDF | Implemented and tested | Live quote recalculated, issued, printed, and retained as a revision. Chromium and Poppler verified A4 sizing, elevations, totals, and multipage quotation headers. Whole-stock pricing gates stale drafts. |
| 1, 32 | Payment ledger, deposit, outstanding balance, and voids | Implemented and tested | Browser checks covered deposit and reload, quote acceptance, carried deposits, and an auditable void. |
| 22, 38 | Overview with quoted work, receipts, balances, and plan utilization | Implemented but untested | Values derive from the applicable quotation, live project records, and fresh modeled plans. |
| 2, 27 | Display units and theme | Implemented and tested | Browser checks verified fractional inches preserve canonical dimensions and theme persists through save and backup restore. |
| 2, 27 | Quotation logo upload, cutting allowances, and new rule versions | Implemented but untested | The settings controls persist these values. The engine separately tests cutting with nonzero trim and allowance. |
| 2, 27 | Database owner, estimator, and viewer membership | Implemented and tested | The embedded PostgreSQL migration test verified cross-shop reads fail, direct writes are denied, viewers cannot save, estimator catalog writes are denied, and stale writes are rejected. |
| 2, 27 | Hosted shop sign-in and persistence | Implemented but untested | The separate shop route, server Auth, and repository are wired. An authorized Supabase project is required for an end-to-end test. |

## Remaining production work

- Verify the authenticated application against an authorized Supabase project, including sign-in, session refresh, membership changes, and SMTP or account recovery setup.
- Validate the demo deductions, clearances, stock, and hardware against shop drawings and supplier profiles. Add additional production assemblies from explicitly approved specifications.
- Add shop switching for accounts with multiple memberships and a membership administration screen. The current shop deployment uses the first authorized membership and provisions roles through Supabase.
