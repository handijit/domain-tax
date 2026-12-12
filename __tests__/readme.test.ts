// The README's quick start, as written there: a README example that does not run is a bug.
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { asKurus, asPct2, asPrice4, asQty4 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import {
  calculateDocument,
  calculateFreelanceReceipt,
  vatRateOn,
} from "../lib/index";
import { createTaxService, migrateTaxSchema } from "../lib/sqlite";

describe("README", () => {
  test("quick start", () => {
    const invoice = calculateDocument({
      date: "2026-11-12",
      lines: [
        {
          quantity: asQty4(100_000),
          unitPrice: asPrice4(1_255_000),
          discountRates: [asPct2(1000)],
          vatRate: asPct2(2000),
        },
        {
          quantity: asQty4(30_000),
          unitPrice: asPrice4(800_000),
          vatRate: asPct2(1000),
        },
      ],
    });
    expect(invoice.base).toBe(136_950);
    expect(invoice.vatTotal).toBe(24_990);
    expect(invoice.grandTotal).toBe(161_940);
    expect(invoice.taxes.map((row) => row.rate)).toEqual([1000, 2000]);
    expect(invoice.issues).toEqual([]);

    const receipt = calculateFreelanceReceipt({
      net: asKurus(1_000_000),
      stopajRate: asPct2(2000),
      vatRate: vatRateOn("general", "2026-11-12") ?? asPct2(0),
    });
    expect(receipt.gross).toBe(1_000_000);

    const db = new DatabaseSync(":memory:");
    migrateDataTables(db);
    migrateTaxSchema(db);
    const tax = createTaxService(
      createDataContext(db, { actor: () => "ayse" })
    );
    tax.createRule({
      scope: "fatura",
      condition: "temizlik",
      name: "Temizlik hizmeti",
      vatRate: asPct2(2000),
      stopajRate: null,
      withholdingCode: "612",
      validFrom: "2026-01-01",
      validTo: null,
    });
    expect(
      tax.ruleFor({
        scope: "fatura",
        condition: "Temizlik",
        date: "2026-11-12",
      })?.withholdingCode
    ).toBe("612");
  });
});
