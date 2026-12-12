// Every bug fixed since @handijit/domain-tax 0.4.0, named after what it did. Each test fails
// with the fix taken out.
import { describe, expect, test } from "vitest";

import {
  addVat,
  calculateDocument,
  isDay,
  validateTaxRule,
} from "../lib/index";
import type { TaxRule } from "../lib/index";
import { p, pct, q } from "./support/units";
import { open } from "./support/tax";

const rule = (extra: Partial<TaxRule> = {}): TaxRule => ({
  scope: "smm",
  condition: "",
  name: "SMM",
  vatRate: pct(20),
  stopajRate: pct(20),
  withholdingCode: null,
  validFrom: "2026-01-01",
  validTo: null,
  ...extra,
});

describe("1.0.0", () => {
  test("validateTaxRule threw instead of naming the start when a rule with a withholding code had a start that is no day", () => {
    for (const validFrom of ["2026-02-30", "01.01.2026", ""]) {
      expect(
        validateTaxRule(rule({ withholdingCode: "601", validFrom })).map(
          (problem) => problem.field
        ),
        validFrom
      ).toEqual(["validFrom"]);
    }
  });

  test("a rule starting in the year 0 was saved, after which every lookup of its scope threw", () => {
    expect(isDay("0000-06-01")).toBe(false);
    const { tax } = open();
    expect(() =>
      tax.createRule({
        ...rule({ validFrom: "0000-06-01", validTo: "2020-01-01" }),
      })
    ).toThrow("Geçerlilik başlangıcını GG.AA.YYYY biçiminde girin.");
    tax.createRule(rule());
    expect(tax.ruleFor({ scope: "smm", date: "2026-11-12" })?.name).toBe("SMM");
  });

  test("updateRule cleared the condition and opened the end of a rule when the patch left them undefined", () => {
    const { tax } = open();
    const saved = tax.createRule(
      rule({ condition: "Şirket", validTo: "2026-06-30" })
    );
    const changed = tax.updateRule(saved.id, saved.version, {
      name: "SMM 2",
      condition: undefined,
      validTo: undefined,
    });
    expect(changed).toMatchObject({
      name: "SMM 2",
      condition: "Şirket",
      validTo: "2026-06-30",
    });
  });

  test("addVat returned an inexact number past the safe integer range", () => {
    expect(() => addVat(Number.MAX_SAFE_INTEGER as never, pct(20))).toThrow(
      RangeError
    );
  });

  test("an ÖTV rate of -0 came back as -0 in the breakdown", () => {
    const result = calculateDocument({
      date: "2026-11-12",
      lines: [
        {
          quantity: q(1),
          unitPrice: p(100),
          vatRate: pct(20),
          otv: { kind: "percent", rate: -0 as never, code: "0074" },
        },
      ],
    });
    const row = result.taxes.find((tax) => tax.type === "otv");
    expect(Object.is(row?.rate, 0)).toBe(true);
  });

  test("a document whose date is no day was calculated when no line had a code to check on it", () => {
    expect(() =>
      calculateDocument({
        date: "2026-02-30",
        lines: [{ quantity: q(1), unitPrice: p(1), vatRate: pct(20) }],
      })
    ).toThrow(TypeError);
  });
});
