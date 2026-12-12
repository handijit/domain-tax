import { TAX_EXEMPTION_REASONS } from "@handijitcom/tr-codes";
import { describe, expect, test } from "vitest";

import { calculateDocument, TAX_TEXTS } from "../lib/index";
import type { DocumentLineInput } from "../lib/index";
import { p, pct, q } from "./support/units";

// The owner's decision (12 December 2026): an exemption code that exempts the line's own VAT
// goes only with a 0 % rate. GİB's list (tr-codes' TAX_EXEMPTION_REASONS) groups the codes: the
// full (3xx) and partial (2xx) VAT exemptions mean a 0 % line; the others go with VAT.

const DAY = "2026-11-12";

const line = (exemptionCode: string, vatRate = pct(20)): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(100),
  vatRate,
  exemptionCode,
});

const issuesOf = (input: DocumentLineInput) =>
  calculateDocument({ date: DAY, lines: [input] }).issues.map((x) => [
    x.code,
    x.field,
    x.message,
  ]);

const WITH_VAT = [
  "555",
  "701",
  "702",
  "703",
  "704",
  ...Array.from({ length: 12 }, (_, n) => String(801 + n)),
  "101",
  "102",
  "103",
  "104",
  "105",
  "106",
  "107",
  "108",
  "151",
  "001",
];

describe("an exemption code with VAT above 0 %", () => {
  test("a full or partial VAT exemption is an issue that blocks the document", () => {
    const blocked = TAX_EXEMPTION_REASONS.filter(
      (row) => row.group === "full" || row.group === "partial"
    );
    expect(blocked).toHaveLength(85);
    for (const row of blocked) {
      expect(issuesOf(line(row.code)), row.code).toEqual([
        [
          "EXEMPTION_WITH_VAT",
          "lines[0].exemptionCode",
          "İstisna kodu yalnız KDV'si %0 olan satırda kullanılır.",
        ],
      ]);
      expect(issuesOf(line(row.code, pct(0))), row.code).toEqual([]);
    }
    expect(issuesOf(line(" 351 ", pct(1)))[0]?.[0]).toBe("EXEMPTION_WITH_VAT");
  });

  test("555, registered export, special base, ÖTV and accommodation codes go with VAT", () => {
    const others = TAX_EXEMPTION_REASONS.filter(
      (row) => row.group !== "full" && row.group !== "partial"
    ).map((row) => row.code);
    expect([...others].sort()).toEqual([...WITH_VAT].sort());
    for (const code of WITH_VAT) {
      expect(issuesOf(line(code)), code).toEqual([]);
      expect(issuesOf(line(code, pct(0))), code).toEqual([]);
    }
  });

  test("the amounts are calculated either way, and a program may word it", () => {
    const result = calculateDocument(
      { date: DAY, lines: [line("301")] },
      {
        texts: {
          issues: { EXEMPTION_WITH_VAT: "KDV'li satırda istisna olmaz." },
        },
      }
    );
    expect(result.vatTotal).toBe(2000);
    expect(result.issues[0]?.message).toBe("KDV'li satırda istisna olmaz.");
    expect(TAX_TEXTS.issues.EXEMPTION_WITH_VAT).toBe(
      "İstisna kodu yalnız KDV'si %0 olan satırda kullanılır."
    );
  });
});
