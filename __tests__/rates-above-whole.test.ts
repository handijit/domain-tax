import { asKurus, mulDiv, percentOf } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { calculateDocument, vatOfGross } from "../lib/index";
import type { DocumentInput, DocumentLineInput } from "../lib/index";
import { p, pct, q, seeded, tl } from "./support/units";

// An ÖTV rate is a share of the base that the law sets per good, and it can be above 100 %: the
// (II) sayılı liste of ÖTV Kanunu 4760 (mevzuat.gov.tr 1.5.4760, read 12.11.2026) puts 150 %,
// 170 % and 220 % on passenger cars of 87.03, which are list (II), code 9077. VAT, the
// discounts, the stopaj and an other tax's rate stay at most 100 %: no law needing more was read.

const DAY = "2026-11-12";

const car = (extra: Partial<DocumentLineInput> = {}): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(100_000),
  vatRate: pct(20),
  otv: { kind: "percent", rate: pct(220), code: "9077" },
  ...extra,
});

describe("rates above 100 %: an ÖTV of list (II) and an other tax", () => {
  test("a 220 % ÖTV with VAT added: 100.000 TL, ÖTV 220.000 TL, VAT on both", () => {
    const result = calculateDocument({ date: DAY, lines: [car()] });
    expect(result.lines[0]).toMatchObject({
      base: tl(100_000),
      otv: tl(220_000),
      vatBase: tl(320_000),
      vat: tl(64_000),
      total: tl(384_000),
    });
    expect(result.issues).toEqual([]);
    expect(result.taxes.find((x) => x.type === "otv")).toMatchObject({
      code: "9077",
      rate: pct(220),
      base: tl(100_000),
      amount: tl(220_000),
    });
  });

  test("a 220 % ÖTV with VAT inside: 384.000 TL splits back into the same amounts", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [car({ unitPrice: p(384_000) })],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(100_000),
      otv: tl(220_000),
      vat: tl(64_000),
      total: tl(384_000),
    });
    expect(result.issues).toEqual([]);
  });

  test("the reported car: 1.000 TL at 220 % ÖTV is calculated, not refused", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        {
          quantity: 10_000,
          unitPrice: 10_000_000,
          vatRate: 2000,
          otv: { kind: "percent", rate: 22_000, code: "9077" },
        },
      ],
    } as unknown as DocumentInput);
    expect(result.lines[0]).toMatchObject({
      base: tl(1000),
      otv: tl(2200),
      vat: tl(640),
    });
  });

  test("an other tax at 100 % in the VAT base, VAT inside; above 100 % it is refused", () => {
    // 100 TL of base, 100 TL of the tax, VAT on 200 TL: 40 TL; the price 240 TL splits back.
    const line = (rate: Pct2): DocumentLineInput => ({
      quantity: q(1),
      unitPrice: p(240),
      vatRate: pct(20),
      otherTaxes: [{ kind: "percent", code: "8001", rate, inVatBase: true }],
    });
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [line(pct(100))],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(100),
      otherTax: tl(100),
      vat: tl(40),
      total: tl(240),
    });
    expect(() =>
      calculateDocument({ date: DAY, lines: [line(pct(150))] })
    ).toThrow(
      new RangeError(
        "calculateDocument: lines[0].otherTaxes[0].rate must be at most 10000 (100 %), received 15000"
      )
    );
  });

  test("VAT, a discount, the stopaj and the document discount still stop at 100 %", () => {
    const run =
      (input: Partial<DocumentInput>, line: Partial<DocumentLineInput> = {}) =>
      () =>
        calculateDocument({
          date: DAY,
          lines: [car(line)],
          ...input,
        });
    expect(run({}, { vatRate: 10_001 as Pct2 })).toThrow(
      /lines\[0\]\.vatRate must be at most 10000/
    );
    expect(run({}, { discountRates: [10_001 as Pct2] })).toThrow(
      /discountRates\[0\] must be at most 10000/
    );
    expect(run({}, { stopajRate: 10_001 as Pct2 })).toThrow(
      /stopajRate must be at most 10000/
    );
    expect(run({ documentDiscount: { rate: 10_001 as Pct2 } })).toThrow(
      /documentDiscount\.rate must be at most 10000/
    );
    expect(
      run({}, { otv: { kind: "percent", rate: -1 as Pct2, code: "9077" } })
    ).toThrow(/otv\.rate must be at least 0/);
    expect(
      run({}, { otv: { kind: "percent", rate: 1.5 as Pct2, code: "9077" } })
    ).toThrow(/otv\.rate must be a safe integer/);
  });

  test("random documents with ÖTV up to 300 % and other taxes up to 100 %: the rules hold with VAT added and inside", () => {
    const random = seeded(20_261_115);
    const vatRates = [pct(1), pct(10), pct(20)];
    const high = (): Pct2 => random.int(0, 30_000) as Pct2;
    const whole = (): Pct2 => random.int(0, 10_000) as Pct2;
    for (let n = 0; n < 1000; n += 1) {
      const lines = Array.from({ length: random.int(1, 6) }, () => ({
        quantity: q(random.int(1, 5)),
        unitPrice: p(random.int(0, 2_000_000) / 100),
        vatRate: random.pick(vatRates),
        otv: { kind: "percent" as const, rate: high(), code: "9077" },
        otherTaxes: [
          {
            kind: "percent" as const,
            code: "8001",
            rate: whole(),
            inVatBase: true,
          },
          { kind: "percent" as const, code: "4080", rate: whole() },
        ],
      }));
      const added = calculateDocument({ date: DAY, lines });
      added.lines.forEach((x, i) => {
        const input = lines[i] as (typeof lines)[number];
        const [inside, outside] = input.otherTaxes;
        expect(x.otv).toBe(percentOf(asKurus(x.base), input.otv.rate));
        expect(x.otherTaxes[0]?.amount).toBe(
          percentOf(asKurus(x.base), inside!.rate)
        );
        expect(x.otherTaxes[1]?.amount).toBe(
          percentOf(asKurus(x.base), outside!.rate)
        );
        expect(x.vat).toBe(
          percentOf(
            asKurus(x.base + x.otv + (x.otherTaxes[0]?.amount ?? 0)),
            x.vatRate
          )
        );
        expect(x.total).toBe(x.base + x.otv + x.otherTax + x.vat);
      });
      const included = calculateDocument({
        date: DAY,
        pricesIncludeVat: true,
        lines,
      });
      included.lines.forEach((x, i) => {
        const input = lines[i] as (typeof lines)[number];
        const [inside, outside] = input.otherTaxes;
        const amount = x.net;
        // The price holds the VAT, the ÖTV and the tax in the VAT base, to the kuruş.
        expect(x.vat).toBe(vatOfGross(asKurus(amount), x.vatRate));
        expect(x.base + x.otv + (x.otherTaxes[0]?.amount ?? 0) + x.vat).toBe(
          amount
        );
        expect(x.base).toBe(
          mulDiv(amount - x.vat, 10_000, 10_000 + input.otv.rate + inside!.rate)
        );
        expect(x.base).toBeGreaterThanOrEqual(0);
        expect(x.otv).toBeGreaterThanOrEqual(0);
        expect(x.otherTaxes[1]?.amount).toBe(
          percentOf(asKurus(x.base), outside!.rate)
        );
      });
      expect(included.issues).toEqual([]);
      expect(added.issues).toEqual([]);
    }
  });
});
