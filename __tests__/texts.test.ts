import { describe, expect, test } from "vitest";

import { mergeTaxTexts, TAX_TEXTS } from "../lib/index";
import type { TaxIssueCode } from "../lib/index";

const ISSUE_CODES: readonly TaxIssueCode[] = [
  "EXEMPTION_REQUIRED",
  "EXEMPTION_UNKNOWN",
  "EXEMPTION_NOT_IN_FORCE",
  "EXEMPTION_WITH_VAT",
  "SPECIAL_BASE_CODE_REQUIRED",
  "SPECIAL_BASE_TOO_LARGE",
  "SPECIAL_BASE_DISCOUNT_TOO_LARGE",
  "SPECIAL_BASE_WITH_WITHHOLDING",
  "SPECIAL_BASE_WITH_TAX",
  "WITHHOLDING_CODE_REQUIRED",
  "WITHHOLDING_UNKNOWN",
  "WITHHOLDING_CODE_REJECTED",
  "WITHHOLDING_NOT_IN_FORCE",
  "WITHHOLDING_FRACTION_MISMATCH",
  "WITHHOLDING_WITHOUT_VAT",
  "OTV_CODE_REQUIRED",
  "OTV_CODE_UNKNOWN",
  "OTV_CODE_NOT_IN_FORCE",
  "STOPAJ_CODE_UNKNOWN",
  "STOPAJ_CODE_NOT_IN_FORCE",
  "LINE_DISCOUNT_TOO_LARGE",
  "DOCUMENT_DISCOUNT_TOO_LARGE",
  "OTV_EXCEEDS_AMOUNT",
  "OTHER_TAX_EXCEEDS_AMOUNT",
  "CURRENCY_UNKNOWN",
  "RATE_REQUIRED",
];

describe("TAX_TEXTS", () => {
  test("should hold a Turkish sentence for every issue, rule and code map problem", () => {
    expect(Object.keys(TAX_TEXTS.issues).sort()).toEqual(
      [...ISSUE_CODES].sort()
    );
    for (const group of Object.values(TAX_TEXTS)) {
      for (const sentence of Object.values(group)) {
        expect(sentence).toMatch(/^[A-ZÇĞİÖŞÜ].*\.$/u);
      }
    }
    expect(Object.keys(TAX_TEXTS.rules)).toHaveLength(15);
    expect(Object.keys(TAX_TEXTS.codeMap)).toHaveLength(5);
  });
});

describe("mergeTaxTexts", () => {
  test("should lay a program's words over the package's, group by group", () => {
    const merged = mergeTaxTexts({
      issues: { RATE_REQUIRED: "Kur?" },
      codeMap: { notFound: "Yok." },
    });
    expect(merged.issues.RATE_REQUIRED).toBe("Kur?");
    expect(merged.issues.CURRENCY_UNKNOWN).toBe(
      TAX_TEXTS.issues.CURRENCY_UNKNOWN
    );
    expect(merged.rules).toEqual(TAX_TEXTS.rules);
    expect(merged.codeMap.notFound).toBe("Yok.");
    expect(merged.codeMap.sourceCode).toBe(TAX_TEXTS.codeMap.sourceCode);
  });

  test("should give a copy of the package's words when there are none, never the same objects", () => {
    const merged = mergeTaxTexts();
    expect(merged).toEqual(TAX_TEXTS);
    expect(merged.issues).not.toBe(TAX_TEXTS.issues);
    merged.rules.name = "x";
    expect(TAX_TEXTS.rules.name).toBe("Kurala bir ad verin.");
  });
});
