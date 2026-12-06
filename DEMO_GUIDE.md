# Three-minute Manalo Glass demo

Open the [client demo](https://glass-automated-estimation.vercel.app/) or run `npm run dev` and open the [local studio](http://127.0.0.1:3000). The landing project shows a live sliding-window elevation and sample estimate.

## Start with an empty project

1. **Start with New Project.** Enter a project name and site. Choose an existing customer, select **Add new customer** to enter a fictional name in the form, or leave **Add customer later** selected. Click **Create project**. Use **Add customer** next to the project name to fill in customer details later.
2. **Draw an opening.** Open **Add item**. The **798 Series sliding window** is immediately selectable in two tracks and two panels. For the custom workflow, choose **Custom Tubular Frame**. Set Width to **1500 mm**, Height to **1050 mm**, Finish to **Black**, Glass to **Tinted 6 mm**, and Quantity to **2**. Add a vertical divider and set **Centerline position** to **720 mm**. Open **Live takeoff**, then select **Save item** before generating project reports.
3. **Verify materials and cuts.** Open **Estimate** and expand a **Rule and basis** row. Show the physical piece size alongside its billed quantity. Open **Cutting Plans**, generate the plan, and switch between **Aluminum** and **Glass**. The glass layout shows four tinted pieces across the two openings.
4. **Change a price deliberately.** Open **Materials**, search for `GL-06-TI`, and change its unit price to **₱95.00**. Return to the project's Estimate. Select **Reprice draft**, check the before and after amounts, and **Apply price snapshot**. The prior plan now shows **Needs regeneration**. Generate the updated plan.
5. **Issue a quotation.** Open **Quotation** and set Markup to **42%**. Review the quantity, unit price, and grand total. Select **Issue quotation**, **Accept revision**, and **Print / Save as PDF**. The customer copy uses Manalo Glass’s logo and the same total as the preview.
6. **Record a deposit.** Open **Payments → Record payment** and enter **₱1,000.00**, with reference `SAMPLE-DEPOSIT`. The balance drops by that amount. Reload the browser and return to **Payments** to show the saved ledger and accepted quotation.

## If you want the shorter seeded route

Open **Puerto Princesa Residence**, choose **W-01**, edit a dimension, then follow Estimate, Cutting Plans, Quotation, and Payments. Open **Rizal Avenue Storefront** from Projects to show a mesh roll plan. Use **Fabrication Validation** separately to show clear feedback for an oversized pane and an unsupported assembly.

## Tutorial reference projects

In Projects, select **Add tutorial references** to add both examples alongside the current projects, then open either **Tutorial reference** project. The tutorial examples preserve the recorded dimensions and manual quotation totals. Their held components display the missing supplier specifications, and those items stay out of fabrication cutting plans. [Video reference audit](VIDEO_REFERENCE_AUDIT.md)
