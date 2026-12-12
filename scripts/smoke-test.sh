#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers from npm, and loads both
# entries by their published names as ES modules and as CommonJS, then runs real work through
# each: a document with VAT inside and a withholding, a receipt from its net, a migrated file
# with a rule and a code map. Run it after `npm run build`. Network access is needed for the peers.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" "@handijitcom/data@^2.0.0" "@handijitcom/decimal@^1.0.0" \
  "@handijitcom/tr-codes@^1.0.0" "@handijitcom/tr@^1.1.0" "@handijitcom/date@^1.0.0"

cat > esm.mjs <<'JS'
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { calculateDocument, calculateFreelanceReceipt } from "@handijitcom/domain-tax";
import { createTaxService, migrateTaxSchema, TaxError } from "@handijitcom/domain-tax/sqlite";

const document = calculateDocument({
  date: "2026-11-12",
  pricesIncludeVat: true,
  lines: [{ quantity: 10000, unitPrice: 1200000, vatRate: 2000, withholding: { code: "601" } }],
});
if (document.vatTotal !== 2000 || document.withholdingTotal !== 800 || document.issues.length !== 0)
  throw new Error("ESM: the document calculation is broken");
if (calculateFreelanceReceipt({ net: 900000, stopajRate: 2000, vatRate: 2000, withholding: { numerator: 5, denominator: 10 } }).gross !== 1000000)
  throw new Error("ESM: net to gross is broken");

const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migrateTaxSchema(db);
const tax = createTaxService(createDataContext(db));
tax.createRule({ scope: "smm", name: "SMM", vatRate: 2000, stopajRate: 2000, withholdingCode: null, validFrom: "2026-01-01", validTo: null });
let refused;
try {
  tax.createRule({ scope: "smm", name: "SMM 2", vatRate: 2000, stopajRate: null, withholdingCode: null, validFrom: "2026-06-01", validTo: null });
} catch (error) {
  refused = error;
}
if (!(refused instanceof TaxError) || refused.code !== "OVERLAP" || tax.ruleFor({ scope: "smm", date: "2026-11-12" })?.name !== "SMM")
  throw new Error("ESM: the SQLite entry is broken");
console.log("@handijitcom/domain-tax and its /sqlite entry: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { DatabaseSync } = require("node:sqlite");
const { createDataContext, migrateDataTables } = require("@handijitcom/data/sqlite");
const { calculateExpenseVoucher, vatRateOn } = require("@handijitcom/domain-tax");
const { createTaxService, migrateTaxSchema } = require("@handijitcom/domain-tax/sqlite");

if (vatRateOn("general", "2023-07-09") !== 1800 || calculateExpenseVoucher({ net: 8000, stopajRate: 2000 }).gross !== 10000)
  throw new Error("CJS: the pure entry is broken");
const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migrateTaxSchema(db);
const tax = createTaxService(createDataContext(db));
tax.mapCode({ sourceSystem: "Logo", codeType: "unit", sourceCode: "ADET", targetCode: "c62" });
if (tax.resolveCode({ sourceSystem: "logo", codeType: "unit", sourceCode: "adet" }) !== "C62")
  throw new Error("CJS: the SQLite entry is broken");
console.log("@handijitcom/domain-tax and its /sqlite entry: CJS OK");
JS

node esm.mjs
node cjs.cjs
