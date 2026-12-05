# Fabrication rules

**Demo rules. Confirm before fabrication.**

The sample catalog declares manual assumptions for estimation and stock planning. Each rule records a series, allowed cell types, parameters in millimeters or pieces, version, provenance, a worked example, and a validation status. The shop can version its own deductions after checking representative openings against its profiles, machining, installation clearances, and suppliers.

## Sample coverage and dimensions

| Series | Implemented cell types | Width deduction for head and sill | Sash deduction | Glass or mesh fit deduction | Hardware parameter |
| --- | --- | ---: | ---: | ---: | ---: |
| Tubular | Fixed | 90 mm | 30 mm | 60 mm | 0 |
| 798 | Fixed, sliding with 2–4 panels | 32 mm | 64 mm | 90 mm | 2 rollers per sliding panel |
| 900 | Fixed, sliding with 2–4 panels, single glazed swing door | 38 mm | 70 mm | 95 mm | 2 rollers per sliding panel or 2 hinges per door |
| YC 38 | Fixed, awning, casement | 28 mm | 55 mm | 74 mm | 2 friction stays per awning or 2 hinges per casement |
| YC 50 | Fixed, awning, casement | 35 mm | 66 mm | 85 mm | 2 friction stays per awning or 2 hinges per casement |
| Screen | Single mesh panel | 18 mm | 12 mm | 5 mm | 0 |

The Tubular example takes 90 mm off a 2,700 mm horizontal member to yield 2,610 mm. The selected 900 Series fixture takes 38 mm off the head and sill. Both follow the arithmetic described in the brief. The other constants are illustrative. In particular, the sliding overlap, jamb heights, glass bite, machining, fastener spacing, decorative fixings, and door clearances need shop-specific rules before production use.

The opening is stored in millimeters to 0.001 mm. Decimal inch and fractional inch views convert for display and explicit edits at 25.4 mm per inch. Divider ratios are measured from the parent opening edge to the divider centerline. The geometry model applies a 20 mm outer inset and 36 mm shared mullion width to calculate clear openings. Every cell needs at least 160 mm clear in both axes. An outer perimeter uses full-height vertical members and horizontal members reduced by the rule's width deduction. Each structural divider is counted once at its clear span. An inset assembly with a different series receives its own perimeter where a matching rule exists.

For a single cell using the outer frame's series, sash and pane cuts reference the outer opening. Cells inside splits and inserts use their clear opening. Sliding rails use width less the sash deduction divided by panel count. Each sash has two rails and two stiles. An interlock is counted between each pair of adjacent panels, and a latch is counted once per sliding assembly. The sash profile length is modeled with square ends. A swinging assembly uses the configured hinges or friction stays and one handle set. Demo panes use width and height less the fit deduction, with the width divided by the panel count. Glazed items include one sample sealant tube per opening. Flexible roll mesh and hard mesh sheet are separate stock forms, and spline length follows the physical mesh perimeter.

Horizontal splits support transoms. A French grid adds the selected count of surface-applied bars in each direction on every glazed pane. The bars follow the pane width and height. Grid intersections use full-span illustrative bars and require the shop's joining detail before fabrication. Unsupported series and cell type combinations appear as calculation errors. Remaining coverage includes validated track overlap and telescoping panel arrangements, locks and specialty door hardware, nonrectangular glass, and production-ready machine or supplier profile geometry.

## Configurable frames, tracks and fittings

- Equal-section Tubular, YC 38, YC 50 and screen frames offer separately priced demo profiles with a defined face width, stock length and finish. With a selected profile, the face sets the clear-opening inset and each overlap deduction is twice that face. Sides overlap shortens the head and sill. Head and sill overlap shortens the jambs. A 45° miter retains the complete outer lengths measured at the long points. 798 and 900 keep their series-specific head, sill and jamb sections and currently support the two square overlap arrangements.
- A panel in a divided opening can have its own perimeter. A different series makes an insert explicit even when no separate frame options are set. The outer perimeter and shared mullions are counted once. Each insert takes the clear cutout around it as its outer opening. The insert's own face is shown separately and affects the sash and pane cuts. A profile with a larger face reduces the opening available for the current sash and fit deductions.
- 798 and 900 offer discrete two-track arrangements. 900 also uses its own 3-track head, sill and jamb roles with a 28 mm demo face, plus a configured three-panel stack. A fixed position uses fixed stops instead of a moving sash and its rollers. Fixed panes reduce the sample fit deduction by up to 20 mm. A configured arrangement needs at least 80 mm of cut width and height per pane. The three-track arrangement requires a standalone or an inserted perimeter.
- A spare track on supported 900 arrangements can receive one separately fabricated removable screen. The screen width is one adjusted bay less an 18 mm track allowance. Its sample height follows the window pane height. It uses a screen frame and that series' mesh fit deduction, plus spline. The three-panel stack reserves all three tracks for glass. Choose priced roll or hard mesh stock from the project snapshot.
- Fittings match a supported role and series. Standard and alternative lock, roller and hinge selections replace their default line on the same assembly. Selected support brackets add two per opening sash. Appliance-specific machining, roller loads, glass overlap, jamb clearances and screen engagement still need a shop profile system.

These options use added illustrative material records. Existing project snapshots continue to calculate with their previously recorded defaults. Use **Add demo profiles and hardware** in an older sample project to add the new material records while keeping existing prices, or explicitly reprice from the current catalog. A selected option missing from a project snapshot is reported as an error.

## Materials and prices

Each bill-of-materials row records its source item, rule identifier and version, physical cut sizes, quantity, and a calculation explanation. Project item quantity is multiplied once at the bill-of-materials stage. Every exact cut takes its own identifier when expanded for planning.

Measured costing converts physical lengths at exactly 304.8 mm per foot and multiplies once by the row's quantity and unit rate. Rounded cut billing rounds each physical dimension upward independently to a whole foot. A 570 × 846 mm pane has six billable square feet. At PHP 46.00 per square foot its cost is PHP 276.00. Its cutting layout still uses the physical rectangle.

Whole stock replaces measured and rounded billing for the selected material category. Total cost per matching stock material is allocated by finished length for profiles and finished area for sheets and rolls. Stable line identifiers determine allocation order. Cumulative shares round half up, and differences between consecutive shares sum to the exact purchase cost. Full-project allocations remain consistent when inspecting a subset of items. A plan generated for a subset can price that subset until a current whole-project plan exists.

Prices are kept in integer centavos. Currency conversions and independently calculated contingency, fabrication, and markup round half up to one centavo. Quotation markup is a percentage of material cost. The example material base of PHP 14,443.29 gives PHP 2,166.49 contingency at 15%, PHP 4,332.99 fabrication at 30%, and PHP 7,221.65 markup at 50%. The modeled price is PHP 28,164.42 before unit and offer adjustments. The application allocates modeled surcharges to items in proportion to material cost. A line's suggested or offered two-decimal unit price is multiplied by its quantity, so its rounding can differ from the unrounded allocation by a centavo or more for repeated units. The customer subtotal adds the extended lines. Discount comes off the subtotal and is capped at that amount. Named charges are applied next. Tax, when enabled, applies to the result.

## Stock plans

- Aluminum uses deterministic best-fit decreasing within each compatible material and stock specification. Same-size pieces sort by stable piece identifier. Under between-cuts mode, the blade consumes a kerf between consecutive pieces. Under separate-tail mode, any tail beyond the last piece also takes one kerf. An exactly consumed usable bar needs no separating cut. Start and end trims include their setup cuts. Each displayed bar reconciles stock to finished pieces, kerf, trims, and remainder. The configured threshold determines reusable offcuts.
- Aluminum miters run in separate groups at their conservative long-point lengths. The blade width projects onto the stock axis at 45°, so their kerf is multiplied by √2 and rounded to 0.001 mm. The planner assumes the long-point footprints do not overlap and does not model shared-angle nesting. Each piece keeps its cut-angle annotation.
- Glass and hard mesh use guillotine placement. The planner sorts by decreasing area and tests allowed orientations and free rectangles. A selected piece touches the corner of a current free rectangle. The next cuts separate a whole strip and then the individual piece, so the ordered cut list can be replayed on intact stock. Edge trim and optional clearance allowances are separate from physical rectangles. Rotation is a material setting.
- Flexible mesh is bounded by roll width and maximum roll length. A laid-out portion is severed from the roll before its cut sequence. Purchased length spans the furthest piece plus leading and trailing trim. Cost prorates the stock roll's full-width price by the length consumed. Hard mesh uses complete purchased sheets.

The default stock dimensions are illustrative: 6,400 mm aluminum, 2,133 × 1,219 mm glass, 30,480 × 1,219 mm flexible mesh, and 2,438 × 1,219 mm hard mesh. Plans flag unplaceable pieces and invalid stock values explicitly. Their utilization describes the placements found by the heuristic. An offcut indicates a potential reusable length.

Each plan fingerprints its selected item IDs, fabrication-relevant item data, price and rule snapshots, and cutting settings. A changed opening, finish, quantity, rule, stock definition, or cutting allowance can make a saved plan stale. Measurements and quotation amounts on an issued revision remain attached to its saved snapshot.
