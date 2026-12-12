import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentLineInput } from "../lib/index";
import { p, pct, q, rate, seeded, tl } from "./support/units";

// Rule 12: a foreign-currency document's lira totals. Each component (base, ÖTV, the other
// taxes, VAT, withholding, stopaj) is converted at the document's rate and rounded once; the
// grand total and the payable are added up from the converted components, so a voucher built
// from the lira amounts balances to the kuruş (ön muhasebe PLAN §116).

const DAY = "2026-11-12";

describe("lira totals: the totals are the sums of the converted components", () => {
  test("a Kuwaiti dinar document: three digits converted, the grand total added up", () => {
    // 12,345 KWD + %20 VAT 2,469 KWD at 110,5: 1.364,1225 → 1.364,12 and 272,8245 → 272,82.
    // Their sum is 1.636,94; converting the total (14,814 × 110,5 = 1.636,947) would say 1.636,95.
    const result = calculateDocument({
      date: DAY,
      currency: "KWD",
      rate: rate(110.5),
      lines: [{ quantity: q(1), unitPrice: p(12.345), vatRate: pct(20) }],
    });
    expect(result).toMatchObject({
      minorDigits: 3,
      base: 12_345,
      vatTotal: 2469,
    });
    expect(result.inBase).toMatchObject({
      base: tl(1364.12),
      vatTotal: tl(272.82),
      grandTotal: tl(1636.94),
      payable: tl(1636.94),
    });
  });

  test("a yen document: whole yen converted as yen, not as hundredths", () => {
    const result = calculateDocument({
      date: DAY,
      currency: "JPY",
      rate: rate(0.22),
      lines: [
        {
          quantity: q(3),
          unitPrice: p(1250),
          vatRate: pct(20),
          stopajRate: pct(10),
        },
      ],
    });
    expect(result).toMatchObject({ minorDigits: 0, base: 3750, vatTotal: 750 });
    expect(result.inBase).toMatchObject({
      base: tl(825),
      vatTotal: tl(165),
      stopajTotal: tl(82.5),
      grandTotal: tl(990),
      payable: tl(907.5),
    });
  });

  test("2.000 random dollar documents: every lira total adds up", () => {
    const random = seeded(116);
    for (let n = 0; n < 2000; n += 1) {
      const lines: DocumentLineInput[] = Array.from(
        { length: random.int(1, 6) },
        () => ({
          quantity: q(random.int(1, 40) / random.pick([1, 4, 8])),
          unitPrice: p(random.int(1, 9_999_999) / 10_000),
          vatRate: random.pick([pct(1), pct(10), pct(20)]),
          ...(random.int(0, 2) === 0
            ? {
                otv: { kind: "percent" as const, rate: pct(random.int(1, 50)) },
              }
            : {}),
          ...(random.int(0, 3) === 0
            ? { withholding: { code: random.pick(["602", "603", "625"]) } }
            : {}),
          ...(random.int(0, 3) === 0 ? { stopajRate: pct(20) } : {}),
          ...(random.int(0, 3) === 0
            ? {
                otherTaxes: [
                  {
                    kind: "percent" as const,
                    code: "4080",
                    rate: pct(random.int(1, 10)),
                    inVatBase: random.int(0, 1) === 1,
                  },
                ],
              }
            : {}),
        })
      );
      const result = calculateDocument({
        date: DAY,
        currency: "USD",
        rate: rate(random.int(30_000_000, 45_000_000) / 1_000_000),
        lines,
      });
      const lira = result.inBase;
      expect(lira).not.toBeNull();
      if (lira === null) continue;
      expect(lira.grandTotal).toBe(
        lira.base + lira.otvTotal + lira.otherTaxTotal + lira.vatTotal
      );
      expect(lira.payable).toBe(
        lira.grandTotal - lira.withholdingTotal - lira.stopajTotal
      );
    }
  });
});
