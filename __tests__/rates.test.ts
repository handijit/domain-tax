import { describe, expect, test } from "vitest";

import {
  RATES_CHECKED_ON,
  TAX_SOURCES,
  VAT_RATES,
  VAT_TIERS,
  vatRateOn,
} from "../lib/index";
import type { VatTier } from "../lib/index";
import { pct } from "./support/units";

describe("VAT_RATES and their sources", () => {
  test("should hold the decision's three tiers with the 2023 change", () => {
    expect(VAT_TIERS).toEqual(["general", "reduced_list_1", "reduced_list_2"]);
    expect(
      VAT_RATES.map((row) => [row.code, row.rate, row.validFrom, row.validTo])
    ).toEqual([
      ["general", pct(18), "2007-12-31", "2023-07-09"],
      ["general", pct(20), "2023-07-10", null],
      ["reduced_list_1", pct(1), "2007-12-31", null],
      ["reduced_list_2", pct(8), "2007-12-31", "2023-07-09"],
      ["reduced_list_2", pct(10), "2023-07-10", null],
    ]);
  });

  test("should cite a listed source for every rate, read on RATES_CHECKED_ON", () => {
    const ids = TAX_SOURCES.map((source) => source.id);
    expect(ids).toEqual(["bkk-2007-13033", "cbk-7346"]);
    for (const row of VAT_RATES) expect(ids).toContain(row.source);
    for (const source of TAX_SOURCES) {
      expect(source.retrieved).toBe(RATES_CHECKED_ON);
      expect(source.url).toMatch(/^https:\/\/www\.resmigazete\.gov\.tr\//);
    }
    expect(RATES_CHECKED_ON).toBe("2026-11-12");
  });

  test("should be frozen, so no program changes the law for another", () => {
    expect(Object.isFrozen(VAT_RATES)).toBe(true);
    expect(Object.isFrozen(VAT_RATES[0])).toBe(true);
    expect(Object.isFrozen(VAT_TIERS)).toBe(true);
    expect(Object.isFrozen(TAX_SOURCES)).toBe(true);
    expect(Object.isFrozen(TAX_SOURCES[1])).toBe(true);
  });
});

describe("vatRateOn", () => {
  test("should give the rate in force on the day, at both ends of a span", () => {
    expect(vatRateOn("general", "2007-12-30")).toBeNull();
    expect(vatRateOn("general", "2007-12-31")).toBe(pct(18));
    expect(vatRateOn("general", "2023-07-09")).toBe(pct(18));
    expect(vatRateOn("general", "2023-07-10")).toBe(pct(20));
    expect(vatRateOn("reduced_list_1", "2026-11-12")).toBe(pct(1));
    expect(vatRateOn("reduced_list_2", "2020-01-01")).toBe(pct(8));
    expect(vatRateOn("reduced_list_2", "2099-01-01")).toBe(pct(10));
  });

  test("should refuse an unknown tier and a day that is not one", () => {
    expect(() => vatRateOn("standard" as VatTier, "2026-11-12")).toThrow(
      new RangeError('vatRateOn: unknown VAT tier "standard"')
    );
    expect(() => vatRateOn("general", "2026-02-30")).toThrow(TypeError);
  });
});
