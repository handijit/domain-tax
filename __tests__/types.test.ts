import type { Kurus, Pct2, Price4 } from "@handijitcom/decimal";
import { describe, expect, expectTypeOf, test } from "vitest";

import {
  addVat,
  calculateDocument,
  calculateExpenseVoucher,
  calculateFreelanceReceipt,
  canonicalCode,
  isDay,
  isTaxScope,
  ruleInForce,
  validateTaxRule,
  vatRateOn,
} from "../lib/index";
import type {
  DocumentResult,
  ExpenseVoucher,
  FieldProblem,
  FreelanceReceipt,
  TaxRule,
} from "../lib/index";
import { createTaxService } from "../lib/sqlite";
import type { TaxRuleRecord, TaxService } from "../lib/sqlite";
import { p, pct, tl } from "./support/units";

describe("type surface", () => {
  test("should keep the scale of a price or an amount", () => {
    expectTypeOf(addVat(tl(1), pct(20))).toEqualTypeOf<Kurus>();
    expectTypeOf(addVat(p(1), pct(20))).toEqualTypeOf<Price4>();
    expectTypeOf(
      vatRateOn("general", "2026-11-12")
    ).toEqualTypeOf<Pct2 | null>();
  });

  test("should type the calculations' results", () => {
    expectTypeOf(calculateDocument).returns.toEqualTypeOf<DocumentResult>();
    expectTypeOf(
      calculateFreelanceReceipt
    ).returns.toEqualTypeOf<FreelanceReceipt>();
    expectTypeOf(
      calculateExpenseVoucher
    ).returns.toEqualTypeOf<ExpenseVoucher>();
    expectTypeOf(validateTaxRule).returns.toEqualTypeOf<FieldProblem[]>();
    expectTypeOf(canonicalCode).returns.toEqualTypeOf<string | null>();
  });

  test("should narrow with its guards and keep a rule's own type", () => {
    const value: unknown = "2026-11-12";
    if (isDay(value)) expectTypeOf(value).toEqualTypeOf<string>();
    if (isTaxScope(value)) expectTypeOf(value).toEqualTypeOf<string>();
    expectTypeOf(
      ruleInForce<TaxRuleRecord>
    ).returns.toEqualTypeOf<TaxRuleRecord | null>();
    expectTypeOf(createTaxService).returns.toEqualTypeOf<TaxService>();
    expectTypeOf<TaxRuleRecord>().toMatchTypeOf<TaxRule>();
  });

  test("should refuse a receipt with neither the gross nor the net", () => {
    expect(() =>
      // @ts-expect-error a receipt names its gross or its net
      calculateFreelanceReceipt({ stopajRate: pct(20), vatRate: pct(20) })
    ).toThrow(TypeError);
  });

  test("should refuse a document without its day", () => {
    expect(() =>
      // @ts-expect-error a document's codes are checked on its day
      calculateDocument({ lines: [] })
    ).toThrow(TypeError);
  });
});
