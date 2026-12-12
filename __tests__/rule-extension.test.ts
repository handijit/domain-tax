import { describe, expect, test } from "vitest";

import {
  calculateExpenseVoucher,
  ruleInForce,
  TAX_SCOPES,
  validateTaxRule,
} from "../lib/index";
import type { TaxRule } from "../lib/index";
import { pct, tl } from "./support/units";

// Üye-kurs PLAN (lines 308, 472, 712, 789): a cooperative's producer deductions (müstahsil
// kesintisi) are a dated rule of this package. A rule's scope is open to a sector package's own
// key, and a rule carries deductions besides the stopaj (borsa tescil, bağ-kur…), each a rate the
// user keeps: no rate is shipped.

const mustahsil = (extra: Partial<TaxRule> = {}): TaxRule => ({
  scope: "mustahsil",
  condition: "fındık",
  name: "Fındık müstahsil kesintileri",
  vatRate: null,
  stopajRate: pct(2),
  withholdingCode: null,
  deductions: [
    { code: "8001", name: "Borsa tescil ücreti", rate: pct(0.2) },
    { code: null, name: "Bağ-Kur", rate: pct(1) },
  ],
  validFrom: "2026-01-01",
  validTo: null,
  ...extra,
});

describe("dated rules: a sector package's scope and deductions", () => {
  test("the producer receipt is one of the package's scopes", () => {
    expect(TAX_SCOPES).toEqual([
      "fatura",
      "smm",
      "gider_pusulasi",
      "mustahsil",
    ]);
    expect(validateTaxRule(mustahsil())).toEqual([]);
  });

  test("a sector package's own scope key is a rule's scope, if it is a key", () => {
    expect(validateTaxRule(mustahsil({ scope: "kooperatif_avans" }))).toEqual(
      []
    );
    for (const scope of ["", "Fatura", "9fatura", "fatura-x", "a".repeat(41)]) {
      expect(
        validateTaxRule(mustahsil({ scope })).map((x) => x.field),
        scope
      ).toEqual(["scope"]);
    }
  });

  test("deductions alone make a rule; each needs a name and a rate, a code when given is text", () => {
    expect(
      validateTaxRule(mustahsil({ stopajRate: null, vatRate: null }))
    ).toEqual([]);
    expect(
      validateTaxRule(
        mustahsil({
          deductions: [
            { code: "8001", name: " ", rate: pct(1) },
            { code: null, name: "Bağ-Kur", rate: 10_001 as never },
            { code: " " as never, name: "x", rate: pct(1) },
          ],
        })
      ).map((x) => x.field)
    ).toEqual([
      "deductions[0].name",
      "deductions[1].rate",
      "deductions[2].code",
    ]);
    expect(
      validateTaxRule(mustahsil({ deductions: "x" as never })).map(
        (x) => x.field
      )
    ).toEqual(["deductions"]);
    expect(
      validateTaxRule(
        mustahsil({
          deductions: Array.from({ length: 11 }, (_, n) => ({
            code: null,
            name: `k${String(n)}`,
            rate: pct(1),
          })),
        })
      ).map((x) => x.field)
    ).toEqual(["deductions"]);
    expect(
      validateTaxRule(mustahsil({ deductions: [null as never] })).map(
        (x) => x.field
      )
    ).toEqual(["deductions[0]"]);
    expect(
      validateTaxRule(mustahsil({ stopajRate: null, deductions: [] })).map(
        (x) => x.field
      )
    ).toEqual(["vatRate"]);
  });

  test("the rule in force feeds the voucher: gross less stopaj less each deduction", () => {
    const rules = [
      mustahsil({ validTo: "2026-06-30" }),
      mustahsil({
        validFrom: "2026-07-01",
        deductions: [
          { code: "8001", name: "Borsa tescil ücreti", rate: pct(0.2) },
        ],
      }),
    ];
    const rule = ruleInForce(rules, {
      scope: "mustahsil",
      condition: "Fındık",
      date: "2026-03-01",
    }) as TaxRule;
    const voucher = calculateExpenseVoucher({
      gross: tl(10_000),
      stopajRate: rule.stopajRate ?? pct(0),
      deductions: (rule.deductions ?? []).map(({ code, rate }) => ({
        code,
        rate,
      })),
    });
    expect(voucher).toMatchObject({
      stopaj: tl(200),
      net: tl(10_000 - 200 - 20 - 100),
    });
    expect(
      ruleInForce(rules, {
        scope: "mustahsil",
        condition: "fındık",
        date: "2026-07-01",
      })?.deductions
    ).toHaveLength(1);
  });
});
