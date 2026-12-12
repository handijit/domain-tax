import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { calculateDocument, vatRateOn } from "../lib/index";
import type { DocumentLineInput } from "../lib/index";
import { p, pct, q, seeded, tl } from "./support/units";

// Claims of the money logic each pinned by a case a plausible slip would change: every test here
// fails on the slip its title names (the review's mutation run, round 2).

const DAY = "2026-11-12";

const line = (
  quantity: number,
  price: number,
  extra: Partial<DocumentLineInput> = {}
): DocumentLineInput => ({
  quantity: q(quantity),
  unitPrice: p(price),
  vatRate: pct(20),
  ...extra,
});

describe("guards of the document calculation", () => {
  test("sequential discounts round once: 10,05 × 0,5 × 0,5 is 2,5125 → 2,51, not 5,03 × 0,5 → 2,52", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [line(1, 10.05, { discountRates: [pct(50), pct(50)] })],
    });
    expect(result.lines[0]).toMatchObject({
      net: tl(2.51),
      lineDiscount: tl(7.54),
    });
  });

  test("stopaj is taken on the base without the ÖTV", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 1000, {
          otv: { kind: "percent", rate: pct(10) },
          stopajRate: pct(20),
        }),
      ],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(1000),
      otv: tl(100),
      stopaj: tl(200),
    });
  });

  test("the ÖTV row's base is the lines' base: not their net before the document discount, not the VAT base", () => {
    const result = calculateDocument({
      date: DAY,
      documentDiscount: { amount: tl(100) },
      lines: [
        line(1, 600, { otv: { kind: "percent", rate: pct(10), code: "0074" } }),
        line(1, 400, { otv: { kind: "percent", rate: pct(10), code: "0074" } }),
      ],
    });
    expect(result.base).toBe(tl(900));
    expect(result.taxes.find((x) => x.type === "otv")).toMatchObject({
      base: tl(900),
      amount: tl(90),
    });
  });

  test("an exemption code on a line with VAT does not split the rate's row", () => {
    // 701 (registered export) goes with VAT; the VAT row is still the rate's.
    const result = calculateDocument({
      date: DAY,
      lines: [line(1, 100), line(1, 50, { exemptionCode: "701" })],
    });
    expect(result.issues).toEqual([]);
    expect(result.taxes).toEqual([
      expect.objectContaining({
        type: "kdv",
        rate: pct(20),
        exemptionCode: null,
        base: tl(150),
        amount: tl(30),
      }),
    ]);
  });

  test("a document discount equal to the lines' total is allowed; a kuruş more is capped with an issue", () => {
    const lines = [line(1, 60), line(1, 40)];
    const equal = calculateDocument({
      date: DAY,
      documentDiscount: { amount: tl(100) },
      lines,
    });
    expect(equal).toMatchObject({
      documentDiscount: tl(100),
      base: 0,
      issues: [],
    });
    const above = calculateDocument({
      date: DAY,
      documentDiscount: { amount: tl(100.01) },
      lines,
    });
    expect(above).toMatchObject({ documentDiscount: tl(100), base: 0 });
    expect(above.issues.map((x) => x.code)).toEqual([
      "DOCUMENT_DISCOUNT_TOO_LARGE",
    ]);
  });

  test("list (II)'s %8 starts on 31.12.2007 with the decision, and ends on 9.7.2023", () => {
    expect(vatRateOn("reduced_list_2", "2007-12-30")).toBeNull();
    expect(vatRateOn("reduced_list_2", "2007-12-31")).toBe(pct(8));
    expect(vatRateOn("reduced_list_2", "2023-07-09")).toBe(pct(8));
    expect(vatRateOn("reduced_list_2", "2023-07-10")).toBe(pct(10));
    expect(vatRateOn("reduced_list_1", "2007-12-30")).toBeNull();
  });
});

describe("the document discount loses no kuruş (PLAN §133's property)", () => {
  test("over random documents the shares add up to the discount, none below zero or above its line", () => {
    const random = seeded(133);
    for (let n = 0; n < 3000; n += 1) {
      const lines = Array.from({ length: random.int(1, 15) }, () =>
        line(
          random.int(0, 50) / random.pick([1, 3, 7]),
          random.int(0, 99_999) / 100,
          {
            ...(random.int(0, 2) === 0
              ? { discountRates: [random.int(0, 10_000) as Pct2] }
              : {}),
          }
        )
      );
      const nets = calculateDocument({ date: DAY, lines }).lines.map(
        (x) => x.net
      );
      const netTotal = nets.reduce((total, net) => total + net, 0);
      const documentDiscount =
        random.int(0, 1) === 0
          ? { amount: tl(random.int(0, Math.max(netTotal, 1)) / 100) }
          : { rate: random.int(0, 10_000) as Pct2 };
      const result = calculateDocument({ date: DAY, documentDiscount, lines });
      const shares = result.lines.map((x) => x.allocatedDiscount);
      expect(shares.reduce((total, share) => total + share, 0)).toBe(
        result.documentDiscount
      );
      result.lines.forEach((x, index) => {
        expect(x.allocatedDiscount).toBeGreaterThanOrEqual(0);
        expect(x.allocatedDiscount).toBeLessThanOrEqual(nets[index] as number);
        expect(x.base).toBe(x.net - x.allocatedDiscount);
      });
      expect(result.discountTotal).toBe(
        result.lineDiscountTotal + result.documentDiscount
      );
    }
  });
});
