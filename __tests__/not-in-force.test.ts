import type * as trCodes from "@handijitcom/tr-codes";
import { describe, expect, test, vi } from "vitest";

import { calculateDocument } from "../lib/index";
import { p, pct, q } from "./support/units";

// GİB's lists date no code today, so no code is out of force on any day. The tables are dated
// rows all the same, and a later list may end a code: this file dates four codes from 2027 on
// (findCode of tr-codes answers them with a `validFrom`), and a document of 2026 names each.

const DATED = new Set(["301", "601", "0074", "0011"]);

vi.mock("@handijitcom/tr-codes", async (importOriginal) => {
  const original = await importOriginal<typeof trCodes>();
  return {
    ...original,
    findCode: ((table, code) => {
      const row = original.findCode(table, code);
      return row !== null && DATED.has(row.code)
        ? { ...row, validFrom: "2027-01-01" }
        : row;
    }) as typeof original.findCode,
  };
});

describe("calculateDocument: a code out of force on the document's day", () => {
  test("is an issue of its own, and the amounts are still taken", () => {
    const result = calculateDocument({
      date: "2026-11-12",
      lines: [
        {
          quantity: q(1),
          unitPrice: p(100),
          vatRate: pct(0),
          exemptionCode: "301",
        },
        {
          quantity: q(1),
          unitPrice: p(100),
          vatRate: pct(20),
          withholding: { code: "601" },
          otv: { kind: "percent", rate: pct(10), code: "0074" },
          stopajRate: pct(20),
          stopajCode: "0011",
        },
      ],
    });
    expect(result.issues.map((x) => [x.code, x.line, x.field])).toEqual([
      ["EXEMPTION_NOT_IN_FORCE", 0, "lines[0].exemptionCode"],
      ["WITHHOLDING_NOT_IN_FORCE", 1, "lines[1].withholding.code"],
      ["OTV_CODE_NOT_IN_FORCE", 1, "lines[1].otv.code"],
      ["STOPAJ_CODE_NOT_IN_FORCE", 1, "lines[1].stopajCode"],
    ]);
    expect(result.lines[1]).toMatchObject({
      otv: 1000,
      vat: 2200,
      withholdingCode: "601",
      withholding: 880,
      stopaj: 2000,
    });
    const inForce = calculateDocument({
      date: "2027-01-01",
      lines: [
        {
          quantity: q(1),
          unitPrice: p(1),
          vatRate: pct(0),
          exemptionCode: "301",
        },
      ],
    });
    expect(inForce.issues).toEqual([]);
  });
});
