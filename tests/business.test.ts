import assert from "node:assert/strict";
import test from "node:test";
import { generatePlan, quoteTotals } from "../src/domain/engine";
import { makeItem, type Payment } from "../src/domain/model";
import { decodeWorkspace } from "../src/domain/schema";
import { createDemo } from "../src/domain/seed";
import { duplicateItem, makeQuote, parsePesos, paymentBalance } from "../src/domain/transactions";

test("duplicate an item with independent identifiers and equal opening geometry", () => {
  const project = createDemo().projects[0];
  const original = project.items.find((item) => item.scene.kind === "split")!;
  const copy = duplicateItem(original, project.items);
  assert.notEqual(copy.tag, original.tag);
  assert.notEqual(copy.id, original.id);
  assert.notEqual(copy.scene.id, original.scene.id);
  assert.equal(copy.scene.kind, "split");
  if (copy.scene.kind === "split" && original.scene.kind === "split") {
    assert.equal(copy.scene.ratio, original.scene.ratio);
    assert.notEqual(copy.scene.first.id, original.scene.first.id);
    assert.notEqual(copy.scene.second.id, original.scene.second.id);
  }
  assert.deepEqual([copy.width, copy.height, copy.quantity, copy.finish], [original.width, original.height, original.quantity, original.finish]);
});

test("an issued revision preserves the item, customer, rules, material prices and total across workspace export", () => {
  const workspace = createDemo();
  const project = workspace.projects[0];
  const settings = workspace.settings;
  const customer = workspace.customers[0];
  project.items.push(makeItem("W-99"));
  project.plan = generatePlan(project, settings.cutting);
  assert.deepEqual(project.plan.problems, []);
  const totals = quoteTotals(project, settings.cutting);
  assert.deepEqual(totals.problems, []);
  const issued = makeQuote(project, settings, customer, totals, "quote-1", "2026-12-06");
  project.quotes.push(issued);
  project.items[0].width += 180;
  project.materials[0].price += 555;
  project.rules[0].parameters.frameDeduction += 2;
  customer.name = "Current customer details";
  settings.company = "Current shop name";

  const exported = decodeWorkspace(JSON.parse(JSON.stringify(workspace)));
  const reopened = exported.projects[0].quotes[0];
  assert.equal(reopened.totals.total, totals.total);
  assert.equal(reopened.totals.lines[0].item.width, project.items[0].width - 180);
  assert.equal(reopened.materials[0].price, project.materials[0].price - 555);
  assert.equal(reopened.rules[0].parameters.frameDeduction, project.rules[0].parameters.frameDeduction - 2);
  assert.notEqual(reopened.customer?.name, customer.name);
  assert.notEqual(reopened.settings.company, settings.company);
  assert.equal(reopened.projectSite, project.site);
  assert.equal(exported.projects[0].plan?.fingerprint, project.plan.fingerprint);
});

test("switching the accepted revision preserves deposits, and voids adjust only the balance", () => {
  const { projects: [project], settings, customers: [customer] } = createDemo();
  const first = makeQuote(project, settings, customer, quoteTotals(project, settings.cutting), "first", "2026-12-06");
  project.quotes.push(first);
  project.pricing.markup += 15;
  const second = makeQuote(project, settings, customer, quoteTotals(project, settings.cutting), "second", "2026-12-06");
  project.quotes.push(second);
  assert.equal(first.number, second.number);
  assert.equal(second.revision, first.revision + 1);

  const deposit: Payment = { id: "deposit", quoteId: first.id, amount: 100000, date: "2026-12-06", method: "Cash", reference: "", notes: "" };
  project.payments.push(deposit);
  project.acceptedQuoteId = first.id;
  assert.equal(paymentBalance(project).outstanding, first.totals.total - deposit.amount);
  project.acceptedQuoteId = second.id;
  assert.equal(paymentBalance(project).outstanding, second.totals.total - deposit.amount);
  assert.equal(paymentBalance(project).quote?.totals.total, second.totals.total);
  project.payments[0] = { ...deposit, voided: "2026-12-07", voidReason: "Reversed sample entry" };
  assert.equal(paymentBalance(project).outstanding, second.totals.total);
  assert.equal(paymentBalance(project).paid, 0);
  assert.equal(project.payments[0].amount, deposit.amount);
});

test("peso amounts store decimal cents exactly and reject unsupported inputs", () => {
  assert.equal(parsePesos("14443.29"), 1_444_329);
  assert.equal(parsePesos(" 0.01 "), 1);
  assert.equal(parsePesos(".7"), 70);
  for (const input of ["1.005", "-10", "1e3", "=", "₱125", ""]) assert.equal(parsePesos(input), null);
});
