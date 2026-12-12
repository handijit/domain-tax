import { describe, expect, test } from "vitest";

import { canonicalCode, CODE_TYPES, TAX_TYPE_CODES } from "../lib/index";
import type { CodeType } from "../lib/index";

describe("CODE_TYPES", () => {
  test("should list the tr-codes tables a code map can point into, frozen", () => {
    expect(CODE_TYPES).toEqual([
      "unit",
      "tax_type",
      "exemption",
      "withholding",
      "payment_means",
      "country",
      "currency",
      "transport_mode",
      "packaging",
      "incoterm",
    ]);
    expect(Object.isFrozen(CODE_TYPES)).toBe(true);
  });
});

describe("TAX_TYPE_CODES", () => {
  test("should name GİB's codes of VAT and the two stopajes", () => {
    expect(TAX_TYPE_CODES).toEqual({
      vat: "0015",
      incomeStopaj: "0003",
      corporateStopaj: "0011",
    });
    expect(Object.isFrozen(TAX_TYPE_CODES)).toBe(true);
  });
});

describe("canonicalCode", () => {
  test("should give each table's own spelling of a code", () => {
    const cases: readonly [CodeType, string, string | null][] = [
      ["unit", " c62 ", "C62"],
      ["tax_type", "4080", "4080"],
      ["exemption", "351", "351"],
      ["withholding", " 612", "612"],
      ["payment_means", "48", "48"],
      ["country", "tr", "TR"],
      ["currency", "usd", "USD"],
      ["transport_mode", "3", "3"],
      ["packaging", "bx", "BX"],
      ["incoterm", "fob", "FOB"],
      ["unit", "XYZ", null],
      ["exemption", "999", null],
    ];
    for (const [type, code, expected] of cases) {
      expect(canonicalCode(type, code), `${type} ${code}`).toBe(expected);
    }
  });

  test("should not take 650 as a withholding code: GİB's code check refuses it", () => {
    expect(canonicalCode("withholding", "650")).toBeNull();
    expect(canonicalCode("withholding", "601")).toBe("601");
  });

  test("should throw for a code type that is not one, and a code that is not text", () => {
    expect(() => canonicalCode("nope" as CodeType, "x")).toThrow(TypeError);
    expect(() => canonicalCode("constructor" as CodeType, "x")).toThrow(
      TypeError
    );
    expect(() => canonicalCode("unit", 5 as never)).toThrow(TypeError);
  });
});
