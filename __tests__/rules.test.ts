import { describe, expect, test } from "vitest";

import {
  conditionKey,
  isDay,
  isTaxScope,
  ruleInForce,
  rulesOverlap,
  TAX_SCOPES,
  validateTaxRule,
} from "../lib/index";
import type { TaxRule } from "../lib/index";
import { pct } from "./support/units";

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

const fields = (extra: Partial<TaxRule>): string[] =>
  validateTaxRule(rule(extra)).map((problem) => problem.field);

describe("isDay", () => {
  test("should take a real calendar day of the year 1 on", () => {
    for (const day of [
      "2026-11-12",
      "2024-02-29",
      "2000-02-29",
      "0001-01-01",
      "0099-12-31",
      "0004-02-29",
      "9999-12-31",
    ]) {
      expect(isDay(day), day).toBe(true);
    }
  });

  test("should refuse what is not one", () => {
    for (const value of [
      "2023-02-29",
      "1900-02-29",
      "0100-02-29",
      "2026-04-31",
      "2026-00-10",
      "2026-13-01",
      "2026-01-00",
      "0000-01-01",
      "2026-1-1",
      " 2026-01-01",
      "2026-01-01T00:00",
      "",
      20260101,
      null,
      undefined,
      new Date(),
    ]) {
      expect(isDay(value), String(value)).toBe(false);
    }
  });
});

describe("isTaxScope", () => {
  test("should take a lower-case key of at most 40 characters", () => {
    for (const scope of [
      ...TAX_SCOPES,
      "a",
      "kooperatif_mustahsil",
      "x9",
      "a".repeat(40),
    ])
      expect(isTaxScope(scope), scope).toBe(true);
    for (const scope of [
      "",
      "A",
      "Fatura",
      "9a",
      "_a",
      "a-b",
      "a b",
      "ç",
      "a".repeat(41),
      5,
      null,
    ])
      expect(isTaxScope(scope), String(scope)).toBe(false);
  });

  test("should list the package's own scopes, frozen", () => {
    expect(TAX_SCOPES).toEqual([
      "fatura",
      "smm",
      "gider_pusulasi",
      "mustahsil",
    ]);
    expect(Object.isFrozen(TAX_SCOPES)).toBe(true);
  });
});

describe("conditionKey", () => {
  test("should trim and lower the condition the Turkish way", () => {
    expect(conditionKey("  ŞİRKET ")).toBe("şirket");
    expect(conditionKey("IĞDIR")).toBe("ığdır");
    expect(conditionKey("İstanbul")).toBe("istanbul");
    expect(conditionKey("")).toBe("");
  });
});

describe("rulesOverlap", () => {
  const span = (validFrom: string, validTo: string | null) => ({
    validFrom,
    validTo,
  });

  test("should find a shared day, the ends included", () => {
    expect(
      rulesOverlap(span("2026-01-01", "2026-06-30"), span("2026-06-30", null))
    ).toBe(true);
    expect(
      rulesOverlap(span("2026-06-30", null), span("2026-01-01", "2026-06-30"))
    ).toBe(true);
    expect(
      rulesOverlap(span("2026-01-01", null), span("2020-01-01", null))
    ).toBe(true);
    expect(
      rulesOverlap(
        span("2026-03-01", "2026-03-31"),
        span("2026-01-01", "2026-12-31")
      )
    ).toBe(true);
  });

  test("should find none between two spans that touch without sharing a day", () => {
    expect(
      rulesOverlap(span("2026-01-01", "2026-06-29"), span("2026-06-30", null))
    ).toBe(false);
    expect(
      rulesOverlap(span("2026-06-30", null), span("2026-01-01", "2026-06-29"))
    ).toBe(false);
  });
});

describe("ruleInForce", () => {
  const rules = [
    rule({ name: "Genel", validFrom: "2025-01-01", validTo: "2025-12-31" }),
    rule({ name: "Genel 2026", validFrom: "2026-01-01" }),
    rule({
      name: "Şirket",
      condition: " Şirket ",
      validFrom: "2026-03-01",
      validTo: "2026-06-30",
    }),
    rule({ name: "Fatura", scope: "fatura" }),
  ];

  test("should prefer the condition's own rule, by its Turkish key", () => {
    expect(
      ruleInForce(rules, {
        scope: "smm",
        condition: "ŞİRKET",
        date: "2026-04-01",
      })?.name
    ).toBe("Şirket");
  });

  test("should fall back to the scope's general rule, else to none", () => {
    expect(
      ruleInForce(rules, {
        scope: "smm",
        condition: "şirket",
        date: "2026-07-01",
      })?.name
    ).toBe("Genel 2026");
    expect(ruleInForce(rules, { scope: "smm", date: "2025-05-01" })?.name).toBe(
      "Genel"
    );
    expect(
      ruleInForce(rules, { scope: "smm", condition: "", date: "2024-05-01" })
    ).toBeNull();
    expect(
      ruleInForce(rules, {
        scope: "smm",
        condition: "kamu",
        date: "2024-05-01",
      })
    ).toBeNull();
    expect(
      ruleInForce(rules, { scope: "gider_pusulasi", date: "2026-05-01" })
    ).toBeNull();
  });

  test("should take the later start of two in force", () => {
    const both = [
      rule({ name: "Eski", validFrom: "2020-01-01" }),
      rule({ name: "Yeni", validFrom: "2026-01-01" }),
      rule({ name: "Orta", validFrom: "2023-01-01" }),
    ];
    expect(ruleInForce(both, { scope: "smm", date: "2026-02-01" })?.name).toBe(
      "Yeni"
    );
    expect(ruleInForce(both, { scope: "smm", date: "2024-02-01" })?.name).toBe(
      "Orta"
    );
  });
});

describe("validateTaxRule", () => {
  test("should find nothing wrong with a whole rule", () => {
    expect(validateTaxRule(rule())).toEqual([]);
    expect(
      validateTaxRule(
        rule({ vatRate: null, withholdingCode: "612", validTo: "2026-01-01" })
      )
    ).toEqual([]);
  });

  test("should name each wrong field in Turkish", () => {
    expect(
      validateTaxRule(
        rule({
          scope: "Fatura",
          name: "  ",
          vatRate: 10_001 as never,
          stopajRate: 1.5 as never,
          validFrom: "2026-13-01",
          validTo: "yarın",
        })
      )
    ).toEqual([
      { field: "scope", message: "Kuralın kapsamını seçin." },
      { field: "name", message: "Kurala bir ad verin." },
      { field: "vatRate", message: "Oran %0 ile %100 arasında olmalı." },
      { field: "stopajRate", message: "Oran %0 ile %100 arasında olmalı." },
      {
        field: "validFrom",
        message: "Geçerlilik başlangıcını GG.AA.YYYY biçiminde girin.",
      },
      {
        field: "validTo",
        message: "Geçerlilik başlangıcını GG.AA.YYYY biçiminde girin.",
      },
    ]);
    expect(fields({ name: 5 as never, vatRate: -1 as never })).toEqual([
      "name",
      "vatRate",
    ]);
  });

  test("should refuse an end before the start, but not when the start is wrong", () => {
    expect(validateTaxRule(rule({ validTo: "2025-12-31" }))).toEqual([
      {
        field: "validTo",
        message: "Geçerlilik bitişi başlangıçtan önce olamaz.",
      },
    ]);
    expect(fields({ validFrom: "x", validTo: "2025-12-31" })).toEqual([
      "validFrom",
    ]);
  });

  test("should check the withholding code against the code list, 650 with its own sentence", () => {
    expect(validateTaxRule(rule({ withholdingCode: "650" }))).toEqual([
      {
        field: "withholdingCode",
        message: "GİB bu tevkifat kodunu e-belgede kabul etmiyor.",
      },
    ]);
    expect(validateTaxRule(rule({ withholdingCode: "699" }))).toEqual([
      {
        field: "withholdingCode",
        message: "Tevkifat kodu GİB listesinde yok.",
      },
    ]);
    expect(fields({ withholdingCode: "" })).toEqual(["withholdingCode"]);
  });

  test("should check the share with the code: both or neither, among GİB's", () => {
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: 3,
        withholdingDenominator: 10,
      })
    ).toEqual([]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: 6,
        withholdingDenominator: 20,
      })
    ).toEqual([]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: null,
        withholdingDenominator: null,
      })
    ).toEqual([]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: 5,
        withholdingDenominator: 10,
      })
    ).toEqual(["withholdingShare"]);
    expect(fields({ withholdingCode: "601", withholdingNumerator: 3 })).toEqual(
      ["withholdingShare"]
    );
    expect(
      fields({ withholdingCode: "601", withholdingDenominator: 10 })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: 3,
        withholdingDenominator: 0,
      })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: -3,
        withholdingDenominator: 10,
      })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({
        withholdingCode: "601",
        withholdingNumerator: 3,
        withholdingDenominator: 2,
      })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({ withholdingNumerator: 3, withholdingDenominator: 10 })
    ).toEqual(["withholdingShare"]);
  });

  test("should check a share's code without the start day: a wrong start is the start's problem only", () => {
    expect(
      validateTaxRule(rule({ withholdingCode: "601", validFrom: "01.01.2026" }))
    ).toEqual([
      {
        field: "validFrom",
        message: "Geçerlilik başlangıcını GG.AA.YYYY biçiminde girin.",
      },
    ]);
  });

  test("should check the deductions: a list of at most ten, each named and rated, the total at most 100 %", () => {
    const deduction = { code: "8001", name: "Borsa", rate: pct(0.2) };
    expect(
      fields({ deductions: [deduction, { ...deduction, code: null }] })
    ).toEqual([]);
    expect(fields({ deductions: "x" as never })).toEqual(["deductions"]);
    expect(
      fields({ deductions: Array.from({ length: 11 }, () => deduction) })
    ).toEqual(["deductions"]);
    expect(
      fields({ deductions: Array.from({ length: 10 }, () => deduction) })
    ).toEqual([]);
    expect(fields({ deductions: [null, 5] as never })).toEqual([
      "deductions[0]",
      "deductions[1]",
    ]);
    expect(
      fields({
        deductions: [
          { code: " ", name: " ", rate: null as never },
          { code: 5 as never, name: "Bağ-Kur", rate: 10_001 as never },
        ],
      })
    ).toEqual([
      "deductions[0].name",
      "deductions[0].rate",
      "deductions[0].code",
      "deductions[1].rate",
      "deductions[1].code",
    ]);
    expect(
      fields({
        stopajRate: pct(60),
        deductions: [{ ...deduction, rate: pct(40) }],
      })
    ).toEqual([]);
    expect(
      validateTaxRule(
        rule({
          stopajRate: pct(60),
          deductions: [{ ...deduction, rate: pct(40.01) }],
        })
      )
    ).toEqual([
      {
        field: "deductions",
        message: "Stopaj ve kesintiler birlikte %100'ü aşamaz.",
      },
    ]);
  });

  test("should want at least a rate, a deduction or a withholding code", () => {
    expect(validateTaxRule(rule({ vatRate: null, stopajRate: null }))).toEqual([
      {
        field: "vatRate",
        message: "Kurala en az bir oran, kesinti ya da tevkifat kodu girin.",
      },
    ]);
    expect(fields({ vatRate: null, stopajRate: null, deductions: [] })).toEqual(
      ["vatRate"]
    );
    expect(
      fields({ vatRate: null, stopajRate: null, withholdingCode: "601" })
    ).toEqual([]);
  });

  test("should speak a program's words", () => {
    expect(
      validateTaxRule(rule({ name: "" }), { rules: { name: "Ad?" } })
    ).toEqual([{ field: "name", message: "Ad?" }]);
  });
});
