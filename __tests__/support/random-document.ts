// Random documents over every input the calculation had before the special VAT base: discounts,
// ÖTV, other taxes, withholding, stopaj, exemption codes (the special base codes among them,
// without a base), both VAT modes, both roundings, a foreign currency, right and wrong codes.
import {
  asKurus,
  asPct2,
  asPrice4,
  asQty4,
  asRate6,
} from "@handijitcom/decimal";

import type { DocumentInput, DocumentLineInput } from "../../lib/index";
import type { seeded } from "./units";

type Random = ReturnType<typeof seeded>;

const VAT = [0, 100, 1000, 2000];
const CODES = [null, "301", "351", "555", "701", "805", "808", "812", "999"];

const randomLine = ({ int, pick }: Random): DocumentLineInput => ({
  quantity: asQty4(pick([0, 10_000, 30_000, int(1, 100_000)])),
  unitPrice: asPrice4(int(0, 90_000_000)),
  discountRates: Array.from({ length: int(0, 2) }, () =>
    asPct2(int(0, 10_000))
  ),
  discountAmount: asKurus(pick([0, 0, int(0, 5_000)])),
  vatRate: asPct2(pick(VAT)),
  exemptionCode: pick(CODES),
  otv: pick([
    null,
    null,
    null,
    { kind: "percent", rate: asPct2(int(0, 22_000)), code: "0074" },
    { kind: "fixed", perUnit: asPrice4(int(0, 50_000)), code: "0071" },
  ]),
  withholding: pick([null, null, { code: "601" }, { code: "612" }]),
  stopajRate: pick([null, null, asPct2(2000)]),
  otherTaxes: pick([
    [],
    [],
    [{ kind: "percent", rate: asPct2(200), code: "8001", inVatBase: true }],
    [{ kind: "fixed", perUnit: asPrice4(int(0, 9_000)), code: "4080" }],
  ]),
});

const randomDocument = (random: Random): DocumentInput => {
  const { int, pick } = random;
  const foreign = pick([false, false, true]);
  return {
    date: "2026-12-22",
    currency: foreign ? "USD" : "TRY",
    rate: foreign ? asRate6(int(1_000_000, 50_000_000)) : null,
    pricesIncludeVat: pick([true, false]),
    vatRounding: pick(["line", "rateTotal"]),
    documentDiscount: pick([
      null,
      { rate: asPct2(int(0, 3_000)) },
      { amount: asKurus(int(0, 100_000)) },
    ]),
    lines: Array.from({ length: int(1, 6) }, () => randomLine(random)),
  };
};

export { randomDocument, randomLine };
