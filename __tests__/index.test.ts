import { describe, expect, test } from "vitest";

import * as pure from "../lib/index";
import * as sqlite from "../lib/sqlite";

// The public surface of each entry, name for name (NPM_PACKAGE.md section 12): a name missing or
// added here is a breaking change or a new feature, never an accident. The lists are those of
// @handijit/domain-tax 0.4.0's declarations, which this package carries over unchanged.

const PURE_EXPORTS = [
  "addVat",
  "calculateDocument",
  "calculateExpenseVoucher",
  "calculateFreelanceReceipt",
  "canonicalCode",
  "CODE_TYPES",
  "conditionKey",
  "isDay",
  "isTaxScope",
  "mergeTaxTexts",
  "RATES_CHECKED_ON",
  "removeVat",
  "ruleInForce",
  "rulesOverlap",
  "TAX_SCOPES",
  "TAX_SOURCES",
  "TAX_TYPE_CODES",
  "validateTaxRule",
  "VAT_RATES",
  "VAT_TIERS",
  "vatOfGross",
  "vatRateOn",
  "TAX_TEXTS",
] as const;

const SQLITE_EXPORTS = [
  "createTaxService",
  "migrateTaxSchema",
  "TAX_MODULE",
  "TAX_SCHEMA_V1_SQL",
  "TAX_SCHEMA_VERSION",
  "TAX_TABLES",
  "TaxError",
  "taxSchemaVersion",
] as const;

describe("public entry points", () => {
  test("should expose exactly the documented surface of the pure entry", () => {
    expect(Object.keys(pure).sort()).toEqual([...PURE_EXPORTS].sort());
  });

  test("should expose exactly the documented surface of the SQLite entry", () => {
    expect(Object.keys(sqlite).sort()).toEqual([...SQLITE_EXPORTS].sort());
  });

  test("should work through the barrels", () => {
    expect(pure.vatRateOn("general", "2026-11-12")).toBe(2000);
    expect(sqlite.TAX_SCHEMA_VERSION).toBe(1);
  });
});
