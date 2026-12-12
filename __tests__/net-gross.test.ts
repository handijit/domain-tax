import { describe, expect, test } from "vitest";

import {
  calculateExpenseVoucher,
  calculateFreelanceReceipt,
} from "../lib/index";
import { pct, tl } from "./support/units";

describe("calculateFreelanceReceipt", () => {
  test("from the gross: stopaj and VAT on the gross, the withheld share of the VAT", () => {
    // 10.000 TL at 20 % stopaj and 20 % VAT, 5/10 of it withheld.
    expect(
      calculateFreelanceReceipt({
        gross: tl(10_000),
        stopajRate: pct(20),
        vatRate: pct(20),
        withholding: { numerator: 5, denominator: 10 },
      })
    ).toEqual({
      gross: tl(10_000),
      stopaj: tl(2000),
      vat: tl(2000),
      withholding: tl(1000),
      net: tl(9000),
      difference: 0,
    });
    expect(
      calculateFreelanceReceipt({
        gross: tl(1000),
        stopajRate: pct(20),
        vatRate: pct(20),
        withholding: null,
      })
    ).toMatchObject({ withholding: 0, net: tl(1000) });
  });

  test("from the net: the gross whose receipt pays it", () => {
    const receipt = calculateFreelanceReceipt({
      net: tl(9000),
      stopajRate: pct(20),
      vatRate: pct(20),
      withholding: { numerator: 5, denominator: 10 },
    });
    expect(receipt).toMatchObject({
      gross: tl(10_000),
      net: tl(9000),
      difference: 0,
    });
    expect(
      calculateFreelanceReceipt({
        net: 0 as never,
        stopajRate: pct(20),
        vatRate: pct(20),
      })
    ).toMatchObject({
      gross: 0,
      net: 0,
    });
  });

  test("should want either the gross or the net", () => {
    expect(() =>
      calculateFreelanceReceipt({
        gross: tl(1),
        net: tl(1),
        stopajRate: pct(20),
        vatRate: pct(20),
      } as never)
    ).toThrow(
      new TypeError(
        "calculateFreelanceReceipt: give either gross or net, not both or neither"
      )
    );
    expect(() =>
      calculateFreelanceReceipt({
        stopajRate: pct(20),
        vatRate: pct(20),
      } as never)
    ).toThrow(TypeError);
    expect(() =>
      calculateFreelanceReceipt({
        gross: undefined,
        net: tl(1),
        stopajRate: pct(20),
        vatRate: pct(20),
      } as never)
    ).not.toThrow();
  });

  test("should throw when no gross gives a net: the stopaj takes it all and nothing is added", () => {
    expect(() =>
      calculateFreelanceReceipt({
        net: tl(1),
        stopajRate: pct(100),
        vatRate: pct(0),
      })
    ).toThrow(
      new RangeError(
        "calculateFreelanceReceipt: the deductions take the whole gross; no gross gives a net"
      )
    );
    expect(() =>
      calculateFreelanceReceipt({
        net: tl(1),
        stopajRate: pct(100),
        vatRate: pct(20),
        withholding: { numerator: 1, denominator: 1 },
      })
    ).toThrow(RangeError);
    // From the gross it is just arithmetic.
    expect(
      calculateFreelanceReceipt({
        gross: tl(1),
        stopajRate: pct(100),
        vatRate: pct(0),
      }).net
    ).toBe(0);
  });

  test("should check its numbers", () => {
    expect(() =>
      calculateFreelanceReceipt({
        gross: -1 as never,
        stopajRate: pct(20),
        vatRate: pct(20),
      })
    ).toThrow(
      new RangeError(
        "calculateFreelanceReceipt: gross must be at least 0, received -1"
      )
    );
    expect(() =>
      calculateFreelanceReceipt({
        gross: tl(1),
        stopajRate: pct(20),
        vatRate: pct(20),
        withholding: { numerator: 1, denominator: 0 },
      })
    ).toThrow(
      new RangeError(
        "calculateFreelanceReceipt: withholding.denominator must be at least 1, received 0"
      )
    );
  });
});

describe("calculateExpenseVoucher", () => {
  test("from the gross: the stopaj and each deduction on the gross", () => {
    expect(
      calculateExpenseVoucher({
        gross: tl(1000),
        stopajRate: pct(2),
        deductions: [
          { code: "8001", rate: pct(0.2) },
          { code: null, rate: pct(1) },
        ],
      })
    ).toEqual({
      gross: tl(1000),
      stopaj: tl(20),
      deductions: [
        { code: "8001", rate: pct(0.2), amount: tl(2) },
        { code: null, rate: pct(1), amount: tl(10) },
      ],
      net: tl(968),
      difference: 0,
    });
    expect(
      calculateExpenseVoucher({ gross: tl(100), stopajRate: pct(20) })
    ).toMatchObject({
      deductions: [],
      net: tl(80),
    });
    expect(
      calculateExpenseVoucher({
        gross: tl(1),
        stopajRate: pct(1),
        deductions: [{ code: undefined as never, rate: 1 as never }],
      }).deductions[0]?.code
    ).toBeNull();
  });

  test("from the net: the gross whose voucher pays it", () => {
    expect(
      calculateExpenseVoucher({ net: tl(80), stopajRate: pct(20) })
    ).toMatchObject({
      gross: tl(100),
      net: tl(80),
      difference: 0,
    });
  });

  test("should throw past 100 % in all, and from the net at exactly 100 %", () => {
    expect(() =>
      calculateExpenseVoucher({
        gross: tl(1000),
        stopajRate: pct(20),
        deductions: [{ code: null, rate: pct(90) }],
      })
    ).toThrow(
      new RangeError(
        "calculateExpenseVoucher: the stopaj and the deductions add up to more than the whole gross (11000 of 10000)"
      )
    );
    expect(
      calculateExpenseVoucher({
        gross: tl(1000),
        stopajRate: pct(20),
        deductions: [{ code: null, rate: pct(80) }],
      }).net
    ).toBe(0);
    expect(() =>
      calculateExpenseVoucher({
        net: tl(1),
        stopajRate: pct(20),
        deductions: [{ code: null, rate: pct(80) }],
      })
    ).toThrow(
      new RangeError(
        "calculateExpenseVoucher: the deductions take the whole gross; no gross gives a net"
      )
    );
  });

  test("should check its numbers", () => {
    expect(() =>
      calculateExpenseVoucher({
        gross: tl(1),
        stopajRate: pct(1),
        deductions: [{ code: null, rate: 10_001 as never }],
      })
    ).toThrow(
      new RangeError(
        "calculateExpenseVoucher: deductions[0].rate must be at most 10000 (100 %), received 10001"
      )
    );
    expect(() =>
      calculateExpenseVoucher({ net: 1.5 as never, stopajRate: pct(1) })
    ).toThrow(
      new TypeError(
        "calculateExpenseVoucher: net must be a safe integer, received 1.5"
      )
    );
  });
});
