import { describe, expect, test } from "vitest";

import { addVat, removeVat, vatOfGross } from "../lib/index";
import { p, pct, tl } from "./support/units";

describe("addVat", () => {
  test("should add the rounded VAT in the value's own scale", () => {
    expect(addVat(tl(9.99), pct(18))).toBe(tl(11.79));
    expect(addVat(p(9.99), pct(18))).toBe(p(11.7882));
    expect(addVat(tl(100), pct(20))).toBe(tl(120));
    expect(addVat(tl(100), pct(0))).toBe(tl(100));
  });

  test("should round a half kuruş away from zero, a negative value too", () => {
    expect(addVat(tl(0.05), pct(10))).toBe(6);
    expect(addVat(-tl(0.05) as never, pct(10))).toBe(-6);
    expect(Object.is(addVat(-0 as never, pct(20)), 0)).toBe(true);
  });

  test("should refuse a value or rate of the wrong kind", () => {
    expect(() => addVat(1.5 as never, pct(20))).toThrow(
      new TypeError("addVat: value must be a safe integer, received 1.5")
    );
    expect(() => addVat("1" as never, pct(20))).toThrow(
      new TypeError("addVat: value must be a safe integer, received string")
    );
    expect(() => addVat(tl(1), 10_001 as never)).toThrow(
      new RangeError(
        "addVat: rate must be at most 10000 (100 %), received 10001"
      )
    );
    expect(() => addVat(tl(1), -1 as never)).toThrow(
      new RangeError("addVat: rate must be at least 0, received -1")
    );
  });

  test("should refuse a result past the safe integer range", () => {
    expect(() => addVat(Number.MAX_SAFE_INTEGER as never, pct(20))).toThrow(
      new RangeError(
        "addVat: the result 10808639105689188 is outside the safe integer range"
      )
    );
    expect(addVat(7_505_999_378_950_826 as never, pct(20))).toBe(
      Number.MAX_SAFE_INTEGER
    );
  });
});

describe("vatOfGross", () => {
  test("should give the VAT inside an amount, the half kuruş to the VAT", () => {
    expect(vatOfGross(tl(30), pct(20))).toBe(tl(5));
    expect(vatOfGross(tl(120), pct(20))).toBe(tl(20));
    // 0,07 TL at %20 holds 1,1666… kuruş of VAT: 1.
    expect(vatOfGross(7 as never, pct(20))).toBe(1);
    // 0,21 TL at %10 holds exactly 1,909…: 2; 0,11 at %10 holds 1: half up is 1.
    expect(vatOfGross(21 as never, pct(10))).toBe(2);
    expect(vatOfGross(tl(1), pct(0))).toBe(0);
    expect(vatOfGross(-tl(30) as never, pct(20))).toBe(-tl(5));
  });

  test("should refuse a gross or rate of the wrong kind", () => {
    expect(() => vatOfGross(NaN as never, pct(20))).toThrow(
      new TypeError("vatOfGross: gross must be a safe integer, received NaN")
    );
    expect(() => vatOfGross(tl(1), 20_000 as never)).toThrow(RangeError);
  });
});

describe("removeVat", () => {
  test("should give the net, rounded, as a card's net price is written back", () => {
    expect(removeVat(tl(120), pct(20))).toBe(tl(100));
    expect(removeVat(p(11.79), pct(18))).toBe(p(9.9915));
    expect(removeVat(tl(11.79), pct(18))).toBe(tl(9.99));
    expect(removeVat(-tl(120) as never, pct(20))).toBe(-tl(100));
  });

  test("should refuse a gross or rate of the wrong kind", () => {
    expect(() => removeVat(Infinity as never, pct(20))).toThrow(
      new TypeError(
        "removeVat: gross must be a safe integer, received Infinity"
      )
    );
    expect(() => removeVat(tl(1), 0.5 as never)).toThrow(TypeError);
  });
});
