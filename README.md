# @handijitcom/domain-tax

> Formerly `@handijit/domain-tax` 0.4.0 (unpublished; before that `@handijit/domain-vergi`).
> [Migrating](#migrating-from-handijitdomain-tax) lists what changed.

[![npm version](https://img.shields.io/npm/v/@handijitcom/domain-tax.svg)](https://www.npmjs.com/package/@handijitcom/domain-tax)
[![npm downloads](https://img.shields.io/npm/dm/@handijitcom/domain-tax.svg)](https://www.npmjs.com/package/@handijitcom/domain-tax)
[![license](https://img.shields.io/npm/l/@handijitcom/domain-tax.svg)](./LICENSE)

The tax arithmetic (tax) of Han Dijit's desktop programs: one document calculation
(`belge_hesapla`) for every invoice, receipt, order and quote of every engine — sequential line
discounts, a document discount spread over the lines without losing a kuruş, percent and fixed
ÖTV, VAT-inclusive prices, VAT withholding (tevkifat), income tax withholding (stopaj), the
per-rate tax breakdown and the e-document's VAT difference — plus net-to-gross for the freelance
receipt (serbest meslek makbuzu) and the expense voucher (gider pusulası), the dated VAT rates
with their official sources, and the user's dated tax rules and code map as tables.

- **Exact.** Every amount is a scaled integer of the data contract (`Kurus`, `Qty4`, `Price4`,
  `Pct2`, `Rate6`) and every step goes through [`@handijitcom/decimal`][decimal]: BigInt products,
  one rounding (half away from zero) per result, the document discount spread with
  `largestShare`. No floating point anywhere.
- **Codes from their owner.** The ÖTV's and the stopaj's tax type codes, withholding and
  exemption codes, the withholding shares GİB's schematron accepts, currencies and their minor
  units come from [`@handijitcom/tr-codes`][tr-codes] and are checked to be in force on the
  document's day: an ÖTV under a code of no ÖTV list or a stopaj under neither 0003 nor 0011 is an
  issue. An other tax's code is GİB's or the sector package's own key and is not checked. The
  package copies no code table.
- **Open to a new kind of tax, closed to a new order.** A sector package passes a line's other
  taxes (`otherTaxes`, the breakdown's `diger`); they are taken in their fixed place, after the
  ÖTV and before the VAT (engine specification §4.8, item 7).
- **Rates are dated data.** `VAT_RATES` holds each VAT rate with the day it came into force, the
  day it left it and the Official Gazette it is read from (`TAX_SOURCES`, [docs/SOURCES.md]).
  A rate that could not be read from a primary source (stopaj, ÖTV) is not shipped: it is the
  line's input or the user's dated rule.
- **A special VAT base (özel matrah).** A line can carry its own VAT base with GİB's special base
  code: gold and silver jewellery less its bullion, a second-hand vehicle less its purchase
  price. See [Special VAT base](#special-vat-base-özel-matrah).
- **Never throws for what a user types.** A missing exemption code, an unknown withholding code,
  a discount that is too large come back as `issues` with a Turkish sentence; the document
  editor recalculates on every key. A number of the wrong kind (a fraction, below zero) is a bug
  and is thrown.
- **Stok Takip parity.** Stok Takip Programı 1.0's document totals are reproduced to the kuruş
  for its own test cases and for 2.000 random documents in both VAT modes (parity tests).
- **Two entries by environment**: `@handijitcom/domain-tax` (pure: the calculation, the rates and
  rules, the texts; main, the data process, a renderer, a worker) and `/sqlite` (the
  `tax_rule` and `tax_code_map` tables and their service, over the host's
  [`@handijitcom/data`][data] context).
- **Offline.** No outside service, no provider, no server.
- **215 tests, 100 % coverage** of statements, branches, functions and lines.

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [The calculation](#the-calculation)
- [Tables](#tables)
- [API reference](#api-reference)
- [Semantics](#semantics)
- [Bundle size](#bundle-size)
- [Migrating from @handijit/domain-tax](#migrating-from-handijitdomain-tax)
- [Contributing](#contributing)
- [Releasing](#releasing)
- [License](#license)

## Requirements

- Node.js 24 or later (`node:sqlite` for the `/sqlite` entry, in the program's data process).
- Peers: [`@handijitcom/decimal`][decimal] ^1.0.0 and [`@handijitcom/tr-codes`][tr-codes] ^1.0.0
  (with its own peers `@handijitcom/tr` and `@handijitcom/date`); the `/sqlite` entry also
  [`@handijitcom/data`][data] ^2.0.0 (optional for a program that only calculates).

## Installation

```sh
npm install @handijitcom/domain-tax @handijitcom/decimal @handijitcom/tr-codes @handijitcom/tr @handijitcom/date
# the tables as well:
npm install @handijitcom/data
```

## Quick start

```ts
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { asKurus, asPct2, asPrice4, asQty4 } from "@handijitcom/decimal";
import {
  calculateDocument,
  calculateFreelanceReceipt,
  vatRateOn,
} from "@handijitcom/domain-tax";
import {
  createTaxService,
  migrateTaxSchema,
} from "@handijitcom/domain-tax/sqlite";

// An invoice: 10 × 125,50 TL with %10 discount at %20, 3 × 80,00 TL at %10.
const invoice = calculateDocument({
  date: "2026-11-12",
  lines: [
    {
      quantity: asQty4(100_000), // 10 adet
      unitPrice: asPrice4(1_255_000), // 125,50 TL
      discountRates: [asPct2(1000)], // %10
      vatRate: asPct2(2000), // %20
    },
    {
      quantity: asQty4(30_000),
      unitPrice: asPrice4(800_000),
      vatRate: asPct2(1000),
    },
  ],
});
invoice.base; // 136_950 → 1.369,50 TL
invoice.vatTotal; // 24_990 → 249,90 TL
invoice.grandTotal; // 161_940 → 1.619,40 TL
invoice.taxes; // the VAT rows by rate, as belge_vergisi
invoice.issues; // [] — nothing stops this document

// A freelance receipt from the net to collect: the gross that gives it to the kuruş.
const receipt = calculateFreelanceReceipt({
  net: asKurus(1_000_000), // 10.000,00 TL
  stopajRate: asPct2(2000), // the user's rule, see below
  vatRate: vatRateOn("general", "2026-11-12") ?? asPct2(0), // %20
});
receipt.gross; // 1_000_000

// The user's dated rules, in the data process.
const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migrateTaxSchema(db);
const tax = createTaxService(createDataContext(db, { actor: () => "ayse" }));
tax.createRule({
  scope: "fatura",
  condition: "temizlik",
  name: "Temizlik hizmeti",
  vatRate: asPct2(2000),
  stopajRate: null,
  withholdingCode: "612", // 9/10, from tr-codes
  validFrom: "2026-01-01",
  validTo: null,
});
tax.ruleFor({ scope: "fatura", condition: "Temizlik", date: "2026-11-12" })
  ?.withholdingCode; // "612"
```

For an engine's migration chain, `TAX_MODULE` (same entry) declares the module as
`@handijitcom/engine-kit`'s `defineEngineModule` takes it: `tax`, layer `domain`, its tables and
steps, nothing before it but `data` and `enginekit`.

## The calculation

`calculateDocument` applies the engine specification's rules (ön muhasebe ve finans §4.4, rules 1
to 12) in this order, each line on its own and the document discount across them:

| Rule | Step                 | Formula and rounding                                                                                                                                                                                                    |
| ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Gross                | `round(miktar × birim_fiyat)` in the currency's minor unit                                                                                                                                                              |
| 2    | Line discounts       | `round(brüt × (1 − i1) × (1 − i2) × …) − iskonto_tutari`: the product exact, rounded once                                                                                                                               |
| 3    | Document discount    | an amount or a rate of the lines' total; spread by the lines' nets with `allocate(…, "largestShare")`: the kuruş difference to the largest line, never past a line's net (the rest to the next largest)                 |
| 4    | Base (`matrah`)      | net − allocated discount                                                                                                                                                                                                |
| 5    | ÖTV                  | percent: `round(matrah × oran)`, the rate above 100 % where list (II) says so (220 %), within a few kuruş with VAT inside (rule 7); fixed (maktu): `round(miktar × değer)`; part of the VAT base; under its list's code |
| —    | Other taxes          | `otherTaxes`: percent `round(matrah × oran)` or fixed `round(miktar × değer)`, each in the VAT base only when `inVatBase`                                                                                               |
| 6    | VAT                  | `round((matrah + ÖTV + other taxes in the VAT base) × kdv_orani)` per line; `vatRounding: "rateTotal"`: see below                                                                                                       |
| 7    | VAT-inclusive prices | `KDV = round(tutar × r / (1 + r))`, the base (and ÖTV) the rest; a percent ÖTV takes the rounding's remainder, never below zero (the base gives it then); its bound below                                               |
| 8    | Withholding          | `round(KDV × pay / payda)`; `odenecek = matrah + ÖTV + KDV − tevkifat − stopaj`                                                                                                                                         |
| 9    | Zero rate            | needs an exemption code (an issue otherwise); a full or partial VAT exemption code needs a zero rate                                                                                                                    |
| —    | Stopaj               | `round(matrah × stopaj_orani)`, under `0003` (or `0011`)                                                                                                                                                                |
| 10   | Freelance receipt    | `calculateFreelanceReceipt`: from the gross, or from the net (`brüt = net ÷ (1 − s + k × (1 − t))`, the smallest gross giving it, else the closest)                                                                     |
| 11   | Expense voucher      | `calculateExpenseVoucher`: stopaj and other deductions off the gross; from the net (`brüt = net ÷ (1 − Σ oran)`, searched as rule 10)                                                                                   |
| 12   | Foreign currency     | amounts in the currency's minor unit; the lira totals (`inBase`): each component converted once, the grand total and payable added up from them                                                                         |

Rules 13 to 16 (exchange difference on closing, due dates, numbering, the document chain) belong
to `domain-commercial-document`, `domain-party` and `data`.
The Form Ba and Form Bs reporting threshold (BA ve BS eşiği) is not shipped either: it is a
report's limit over a counterparty's monthly totals, not a document calculation, and its
tebliğler were not all read. It belongs to the engine's "BA ve BS ön hazırlık" report (engine
plan F2) as the user's dated setting ([docs/SOURCES.md], "Not shipped").

Issues (`TaxIssueCode`): `EXEMPTION_REQUIRED`, `EXEMPTION_UNKNOWN`, `EXEMPTION_NOT_IN_FORCE`, `EXEMPTION_WITH_VAT` (a full or partial VAT exemption on a line with VAT),
`SPECIAL_BASE_CODE_REQUIRED`, `SPECIAL_BASE_TOO_LARGE`, `SPECIAL_BASE_DISCOUNT_TOO_LARGE`,
`SPECIAL_BASE_WITH_WITHHOLDING`, `SPECIAL_BASE_WITH_TAX`,
`WITHHOLDING_CODE_REQUIRED`, `WITHHOLDING_UNKNOWN`, `WITHHOLDING_CODE_REJECTED` (650),
`WITHHOLDING_NOT_IN_FORCE`, `WITHHOLDING_FRACTION_MISMATCH`, `WITHHOLDING_WITHOUT_VAT`,
`OTV_CODE_REQUIRED`, `OTV_CODE_UNKNOWN`, `OTV_CODE_NOT_IN_FORCE`, `STOPAJ_CODE_UNKNOWN`,
`STOPAJ_CODE_NOT_IN_FORCE`, `LINE_DISCOUNT_TOO_LARGE`, `DOCUMENT_DISCOUNT_TOO_LARGE`,
`OTV_EXCEEDS_AMOUNT`, `OTHER_TAX_EXCEEDS_AMOUNT`, `CURRENCY_UNKNOWN`, `RATE_REQUIRED`.

### Special VAT base (özel matrah)

KDV Kanunu madde 23 takes VAT on a part of the price: what is left after the bullion's value for
jewellery and coins of gold (23/e, code 805) and silver (808), after the purchase price for a
second-hand vehicle or real estate a dealer bought without VAT (23/f, code 812). The caller works
the base out and gives it; the package knows no gold price, no purchase price and no rule of who
may use it.

```ts
// A bracelet sold for 50.000,00 TL before VAT, 42.000,00 TL of it bullion.
const sale = calculateDocument({
  date: "2026-12-22",
  lines: [
    {
      quantity: asQty4(10_000),
      unitPrice: asPrice4(500_000_000),
      vatRate: asPct2(2000), // the caller's rate
      exemptionCode: "805",
      specialVatBase: asKurus(800_000), // 8.000,00 TL
    },
  ],
});
sale.vatTotal; // 160_000 → 1.600,00 TL
sale.grandTotal; // 5_160_000 → 51.600,00 TL
sale.taxes[0]; // { type: "kdv", exemptionCode: "805", base: 800_000, outsideVatBase: 4_200_000, … }
```

- `specialVatBase` is **without VAT**, in both VAT modes, and **after the line's own discounts**:
  the line's net less the bullion's value or purchase price.
- A **document discount**'s share of the line comes off the base whole, so what is outside the
  base (`outsideVatBase`) stays: a discount on the invoice lowers the price (madde 25/a), not the
  value taken out of it.
- The line's `vatBase` is the base VAT was taken on, `outsideVatBase` the rest of its `base`. In
  the breakdown such lines have a VAT row of their own per rate and code; `rateTotal` rounds that
  row on its own.
- Zero is a base (no VAT). Below zero or a fraction is thrown.
- Issues: no special base code (801–812) `SPECIAL_BASE_CODE_REQUIRED`; above the line's amount
  `SPECIAL_BASE_TOO_LARGE`; a document discount passing it `SPECIAL_BASE_DISCOUNT_TOO_LARGE`; with
  withholding `SPECIAL_BASE_WITH_WITHHOLDING` (GİB's `OZELMATRAH` invoice may not hold one); with
  ÖTV or an other tax in the VAT base `SPECIAL_BASE_WITH_TAX`.
- A line without `specialVatBase` is calculated as before, also under a special base code, and its
  result has no `outsideVatBase` field.

## Tables

Declared in `TAX_TABLES` (data contract §1), migrated by `migrateTaxSchema` after
`migrateDataTables`. Both are main tables with the common columns (`id` UUIDv7, `version`,
`created_at`, `updated_at`, `deleted_at`) and are synced.

| Table          | Class     | Specification name | What it holds                                                                    |
| -------------- | --------- | ------------------ | -------------------------------------------------------------------------------- |
| `tax_rule`     | main      | `vergi_kurali`     | A dated tax rule; two live rules of one scope and condition never share a day    |
| `tax_code_map` | main      | `kod_esleme`       | An outside system's code tied to GİB's code; unique among live maps by `map_key` |
| `tax_schema`   | auxiliary | —                  | The module's schema version                                                      |

Column names against the specification:

| Specification                                                                                                                                            | Code                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `vergi_kurali.kapsam`                                                                                                                                    | `tax_rule.scope` (`fatura`, `smm`, `gider_pusulasi`, `mustahsil`, or a sector package's key)                                            |
| `kosul`                                                                                                                                                  | `condition` (and its folded `condition_key`)                                                                                            |
| `ad`                                                                                                                                                     | `name`                                                                                                                                  |
| `kdv_orani`, `stopaj_orani`                                                                                                                              | `vat_rate`, `stopaj_rate` (`Pct2`)                                                                                                      |
| `tevkifat_kodu`                                                                                                                                          | `withholding_code` (GİB's code, as `@handijitcom/tr-codes` spells it)                                                                   |
| `tevkifat_pay`, `tevkifat_payda`                                                                                                                         | `withholding_numerator`, `withholding_denominator` (both or neither; neither: the code list's share)                                    |
| `kesintiler`                                                                                                                                             | `deductions_json` (JSON `[{ code, name, rate }]`, rate `Pct2`): deductions besides the stopaj, a producer receipt's                     |
| `gecerlilik_baslangic`, `gecerlilik_bitis`                                                                                                               | `valid_from`, `valid_to` (`YYYY-MM-DD`; the end open while in force)                                                                    |
| `kod_esleme.kaynak_sistem`, `kod_turu`, `kaynak_kod`, `hedef_kod`                                                                                        | `tax_code_map.source_system`, `code_type`, `source_code`, `target_code`                                                                 |
| `belge_satiri.iskonto1_orani`…                                                                                                                           | `DocumentLineInput.discountRates`                                                                                                       |
| `belge_satiri.dagitilan_iskonto`, `matrah`, `otv_tutari`, `kdv_tutari`, `tevkifat_tutari`, `stopaj_tutari`, `satir_toplami`                              | `DocumentLineResult.allocatedDiscount`, `base`, `otv`, `vat`, `withholding`, `stopaj`, `total`                                          |
| `belge_vergisi.vergi_turu` `diger`                                                                                                                       | `TaxBreakdownRow.type` `"diger"`, from `DocumentLineInput.otherTaxes`                                                                   |
| `belge.satir_toplami`, `iskonto_toplami`, `matrah`, `otv_toplami`, `kdv_toplami`, `tevkifat_toplami`, `stopaj_toplami`, `genel_toplam`, `odenecek_tutar` | `DocumentResult.lineTotal`, `discountTotal`, `base`, `otvTotal`, `vatTotal`, `withholdingTotal`, `stopajTotal`, `grandTotal`, `payable` |
| `belge_vergisi`                                                                                                                                          | `DocumentResult.taxes` (`TaxBreakdownRow`)                                                                                              |

GİB's code tables are `@handijitcom/tr-codes`' reference tables and are stored by no file.

## API reference

### `@handijitcom/domain-tax` (pure)

| Name                                                                                                                                    | What it does                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `calculateDocument(input, { texts? })`                                                                                                  | The document calculation (`belge_hesapla`): lines, breakdown, totals, lira totals, issues |
| `calculateFreelanceReceipt({ gross } \| { net }, …)`                                                                                    | Serbest meslek makbuzu: stopaj, VAT, withholding, net; net to gross with `difference`     |
| `calculateExpenseVoucher({ gross } \| { net }, …)`                                                                                      | Gider pusulası: stopaj and other deductions; net to gross                                 |
| `addVat(value, rate)`, `vatOfGross(gross, rate)`, `removeVat(gross, rate)`                                                              | VAT on a price or an amount: added, the VAT inside, the net (rounded)                     |
| `VAT_RATES`, `VAT_TIERS`, `vatRateOn(tier, date)`, `TAX_SOURCES`, `RATES_CHECKED_ON`                                                    | The dated VAT rates and where they are read from                                          |
| `validateTaxRule(rule, texts?)`, `ruleInForce(rules, query)`, `rulesOverlap(a, b)`, `conditionKey`, `TAX_SCOPES`, `isTaxScope`, `isDay` | The user's dated rules, pure                                                              |
| `TAX_TYPE_CODES`, `CODE_TYPES`, `canonicalCode(codeType, code)`                                                                         | GİB codes the calculation writes; the code tables a map points into                       |
| `TAX_TEXTS`, `mergeTaxTexts(overrides)`                                                                                                 | Every Turkish sentence, overridable                                                       |

### `@handijitcom/domain-tax/sqlite` (data process)

| Name                                                                                                                      | What it does                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TAX_TABLES`, `TAX_SCHEMA_V1_SQL`, `TAX_SCHEMA_VERSION`, `migrateTaxSchema(db, { transaction? })`, `taxSchemaVersion(db)` | The tables and their migration (version 1)                                                                                                        |
| `createTaxService(context, { texts? })`                                                                                   | `createRule`, `updateRule`, `removeRule`, `getRule`, `listRules`, `ruleFor`, `mapCode`, `removeCodeMap`, `listCodeMaps`, `resolveCode`            |
| `TaxError`                                                                                                                | A refusal (`INVALID`, `OVERLAP`, `NOT_FOUND`) on `@handijitcom/data`'s `ServiceError`; the store's `VERSION_CONFLICT` comes as data's `DataError` |

## Semantics

- **Rounding.** Once per result, half away from zero (data contract §4.2). A VAT-inclusive line
  rounds its VAT and keeps the rest as the base, so at an exact half kuruş the VAT takes it
  (Stok Takip 1.0's rule); a unit price taken out of VAT (`removeVat`) rounds the net instead,
  as Stok Takip writes a card's net price.
- **Discounts with VAT-inclusive prices** apply to the inclusive amounts; the VAT is split out
  after them.
- **`rateTotal`** takes each rate's VAT on the rate's total (the e-document's subtotal) and
  spreads the kuruş difference over the rate's lines a kuruş at a time, to the lines whose own
  rounding was furthest from their exact VAT (below it for a kuruş more, above it for a kuruş
  less; of lines equally far, the larger line, then the later). No line moves more than a kuruş
  (`vatAdjustment` −1, 0 or 1), a line of no amount keeps no VAT, and none goes below zero. The
  specification puts the whole difference on the rate's last line; on equal lines this is the
  same, and it never writes VAT on a line without a base or negative VAT, which an e-document
  refuses. With VAT-inclusive prices the amounts stay as entered: the kuruş moves between a
  line's VAT and its base, so a kuruş more of VAT goes to a line with a kuruş of base to give
  before any line without one. Only when no such line is left (a fixed ÖTV or a fixed other tax
  in the VAT base takes the whole amount) does a base go below zero, and that line then has the
  `OTV_EXCEEDS_AMOUNT` or `OTHER_TAX_EXCEEDS_AMOUNT` issue: the price does not hold the tax with
  its VAT, and the document is not to be issued. A line with a percent ÖTV above 0 % gives or
  takes the kuruş from its ÖTV instead of its base only when that leaves the ÖTV row strictly
  nearer `round(matrah × oran)` than moving the base would, or when the base has no kuruş to give
  (and the ÖTV has): a kuruş of base moves `round(matrah × oran)` by about the ÖTV rate (2,2 kuruş
  at 220 %), a kuruş of ÖTV by one, so the ÖTV takes it from about 100 % on and the base below
  (three 0,34 TL lines with ÖTV 20 %: base 24 and ÖTV 5, exact, not base 23 and ÖTV 6). A 0 % ÖTV
  never takes one: no tax is written on a 0 % rate. A percent other tax outside the VAT base is
  not in the price: it is taken again on the moved base, so its row's base, rate and amount agree
  and the line's total moves with it by a kuruş at most (the price as entered does not).
- **A withholding code** must be the code list's (`WITHHOLDINGS`, 601–627 and 801–825), which
  is the list GİB's e-invoice schematron checks the code against (`WithholdingTaxType`). 650 is
  only in the schematron's share list, never in its code list, so a document with it fails GİB's
  check: the calculation reports `WITHHOLDING_CODE_REJECTED`, a rule and a code map refuse it.
- **A withholding share** given with a code must be one GİB's schematron accepts with it
  (`@handijitcom/tr-codes`' `withholdingSharesOf`): 601 takes 3/10 or 4/10, 603, 609 and 615 5/10 or
  7/10, 612 and 613 7/10 or 9/10, 627 4/10 or 5/10. Left out, it is the code list's share
  (`WITHHOLDINGS`), which is today's: neither GİB list dates a share, so a document of a past day
  states its share (a dated rule can keep it). A share without a code is calculated but reported
  (the e-document needs the code).
- **Other taxes** (`otherTaxes`) are a sector package's kinds of tax: taken on the base after the
  ÖTV, in the VAT base only when `inVatBase` says so (KDV Kanunu 24/b; a tax's own law may keep it
  out), never moved in the order. With VAT-inclusive prices the price holds the VAT, the ÖTV and
  the other taxes in the VAT base; those outside it come on top. A percent tax outside the VAT base
  is always `round(matrah × oran)` of the line's base. One in it, being part of the price, is taken
  on the base divided out of the price, which the line's final base can miss by
  `⌊(1 + R + k) ÷ 2⌋` kuruş, one more with `rateTotal` (`R` the rates in the VAT base: a percent
  ÖTV's and the percent other taxes'; `k` the number of those other taxes). So its amount misses
  `round(matrah × oran)` by at most `⌈(⌊(1 + R + k) ÷ 2⌋ + t) × oran⌉` kuruş, `t` 1 with
  `rateTotal` and 0 without: within a kuruş for a single tax of at most 50 % that is the only
  percent rate in the VAT base, 2 kuruş for one of 92,12 % with `rateTotal` (four 2.236,31 TL
  lines at %20: base 970,03 TL, the tax 893,57 TL against `round` 893,59 TL), and more for several
  such taxes. An other tax's rate is at most 100 %: no law needing more was read, and above it the
  VAT-inclusive split could leave a line of a few kuruş below zero.
- **A percent ÖTV with VAT inside** is the price's remainder after the VAT, the base divided out
  of it and the other taxes in the VAT base, so its row (base, rate, amount) can miss
  `round(matrah × oran)`. The miss is at most `⌊(2 + R + k) ÷ 2⌋` kuruş, where `R` is the ÖTV
  rate plus the percent rates in the VAT base (2,2 for 220 %) and `k` the number of those percent
  taxes: 2 kuruş at 220 %. `rateTotal` keeps the same bound on a line without an issue, since its
  kuruş goes to whichever of the base and the ÖTV leaves the row nearer (a kuruş that moves the
  ÖTV away by one is only taken when the base's kuruş would move it away by more). One kuruş of
  base moves the price by `1 + R` kuruş before VAT, which is why the base cannot follow the ÖTV
  exactly while the price holds. A 0 % ÖTV is always 0: the price's remainder is the base's. With
  VAT added the ÖTV is always `round(matrah × oran)`.
- **The ÖTV's and the stopaj's codes** are GİB's tax type codes (UBL-TR Kod Listeleri, section
  1.9, `@handijitcom/tr-codes`' `TAX_TYPES`), checked on the document's day. An ÖTV is under its
  list's code: `0071` (I, petroleum and natural gas), `9077` (II, motor vehicles subject to
  registration), `0073` (III, cola, alcoholic drinks and tobacco) or its parts `0075`, `0076`,
  `0077`, `0074` (IV, other goods); left out it is `OTV_CODE_REQUIRED`, any other code (VAT's
  `0015`, the ÖTV withholding `4171`) `OTV_CODE_UNKNOWN`, one out of force
  `OTV_CODE_NOT_IN_FORCE`. A stopaj is under `0003` (income tax, the default) or `0011`
  (corporate tax), any other code `STOPAJ_CODE_UNKNOWN`. The amounts are calculated either way,
  and the breakdown writes the code as GİB does (or as given, with its issue); an e-document's
  subtotal under a wrong code fails at GİB.
- **Net to gross** (`calculateFreelanceReceipt`, `calculateExpenseVoucher` given the net) finds
  the smallest gross whose own calculation gives the net to the kuruş, and when none does, the
  closest (the smaller of two as close) with `difference`, over every gross from zero, whatever
  the number of deductions. Each rounded share moves the net by up to half a kuruş, so the gross
  is searched around `net ÷ (1 − Σ oran)` as far as the shares can move it, or, when that is
  further, over one period of the gross (`10.000` kuruş, times a withholding share's
  denominator in lowest terms), since that much more gross gives exactly `(1 − Σ oran)` times it
  more net. A receipt whose deductions leave so little that both take more than 200.000 tries (a
  100 % stopaj with a VAT nearly all withheld at a share like 20/21) is thrown, not answered
  approximately.
- **An expense voucher's deductions** (the stopaj and the others) take at most 100 % of the gross
  in all: more is a `RangeError` from the gross as from the net, and `validateTaxRule` refuses
  such a rule. Each is `round(brüt × oran)` on its own, but none takes more than the gross has
  left after the stopaj and the deductions before it, so the net never goes below zero: with
  nearly 100 % in all the roundings of a gross of a few kuruş can add up to more than it (0,02 TL
  under three deductions of 33,33 % is 1 + 1 + 0 kuruş). A gross found from a net never comes to
  that.
- **ÖTV rates above 100 %** are taken: ÖTV Kanunu 4760's (II) sayılı liste puts 150 %, 170 %
  and 220 % on passenger cars of 87.03 ([docs/SOURCES.md]). VAT, the discounts, the stopaj and the
  document discount stay at most 100 %. GİB's codes of the built-in kinds
  (`0015`, `0003`, `0011`, the ÖTV lists) are refused there, and so is a withholding (`4171`, the
  ÖTV withholding on petroleum and gas; `9015`, VAT withholding; the 601… codes), which comes off
  the amount paid where an other tax adds to it.
- **An e-document** carries this calculation's amounts as they are: each line's base, VAT,
  withholding and `vatAdjustment`, the breakdown (`taxes`) and the totals. A writer that works
  the VAT out again from the quantity and price cannot follow the line discounts, the ÖTV, the
  document discount or `rateTotal`, and its totals drift. The archived `connect-e-document` UBL writer
  (`lineMath` in `lib/shared/ubl/invoice-writer.ts`) still recomputes a line's VAT and
  withholding with one discount and its own share tables (`EXTRA_TENTHS`, `CODE_650`); the open
  work there is to take the calculated amounts as its input and to refuse 650.
- **Lira totals** of a foreign-currency document convert each component once (base, ÖTV, other
  taxes, VAT, withholding, stopaj) and add the grand total and the payable up from them, so a
  voucher built from the lira amounts balances to the kuruş.
- **A rule's scope** is one of `TAX_SCOPES` or a sector package's own key (`isTaxScope`); a
  rule may carry deductions besides the stopaj (a producer receipt's borsa tescil, Bağ-Kur…), each
  a rate the user keeps, which `calculateExpenseVoucher` takes as its `deductions`. The stopaj and
  the deductions together are at most 100 % (a `deductions` problem past it).
- **The rule in force** for a scope and a condition is the condition's own rule, else the scope's
  general one (empty condition); conditions match trimmed and in Turkish lower case.
- **Dates** are the document's calendar day (`YYYY-MM-DD`); a code is checked to be in force on
  it.

## Bundle size

`npm run size` prints the gzip size of each entry against its budget: `build/index.mjs` 19.61 kB
(budget 20.0 kB) and `build/sqlite.mjs` 5.33 kB (budget 6.0 kB), unminified and with comments.

| Entry                            | ESM                | CommonJS           | Types                                     |
| -------------------------------- | ------------------ | ------------------ | ----------------------------------------- |
| `@handijitcom/domain-tax`        | `build/index.mjs`  | `build/index.cjs`  | `build/index.d.mts`, `build/index.d.ts`   |
| `@handijitcom/domain-tax/sqlite` | `build/sqlite.mjs` | `build/sqlite.cjs` | `build/sqlite.d.mts`, `build/sqlite.d.ts` |

## Migrating from @handijit/domain-tax

The signatures and the document arithmetic are 0.4.0's; the `vergi` names are English now, the
tables migrate in one step, and the rule on exemption codes is new. Over 480,010 random
calls of the pure entry and 80,000 steps of random scripts on SQLite (the archive's names mapped to
the new ones), the archive build and this one answer alike apart from the rows below.

| Before (0.4.0)                                                                                                                                  | Now (1.0.0)                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@handijit/domain-tax`, peers `@handijit/data` ^0.9, `@handijit/decimal` ^0.1, `@handijit/tr-codes` ^0.4                                        | `@handijitcom/domain-tax`, peers `@handijitcom/data` ^2.0, `@handijitcom/decimal` ^1.0, `@handijitcom/tr-codes` ^1.0                                    |
| `VERGI_TEXTS`, `mergeVergiTexts`, `VergiTexts`, `VergiTextOverrides`                                                                            | `TAX_TEXTS`, `mergeTaxTexts`, `TaxTexts`, `TaxTextOverrides`                                                                                            |
| `createVergiService`, `VergiService`, `VergiServiceOptions`, `VergiError`, `VergiErrorCode`                                                     | `createTaxService`, `TaxService`, `TaxServiceOptions`, `TaxError` (`name` `"TaxError"`), `TaxErrorCode`                                                 |
| `VERGI_TABLES`, `migrateVergiSchema`, `MigrateVergiOptions`, `vergiSchemaVersion`                                                               | `TAX_TABLES`, `migrateTaxSchema`, `MigrateTaxOptions`, `taxSchemaVersion`                                                                               |
| tables `vergi_rule`, `vergi_code_map`, `vergi_schema` (prefix `vergi_`, module `vergi`), column `vergi_rule.deductions`                         | `tax_rule`, `tax_code_map`, `tax_schema` (prefix `tax_`, module `tax`), `tax_rule.deductions_json`, as the engine documents name them                   |
| two schema steps: `VERGI_SCHEMA_V1_SQL`, `VERGI_SCHEMA_V2_SQL`, `VERGI_SCHEMA_VERSION` 2                                                        | one step: `TAX_SCHEMA_V1_SQL`, `TAX_SCHEMA_VERSION` 1 (the first release; no file holds the old tables)                                                 |
| a full (301–351) or partial (201–250) VAT exemption code on a line with VAT passed                                                              | the `EXEMPTION_WITH_VAT` issue, "İstisna kodu yalnız KDV'si %0 olan satırda kullanılır."; 555, 701–704, 801–812, 101–108, 151 and 001 still go with VAT |
| `validateTaxRule` (and `createRule`/`updateRule`) threw `isInForce`'s `TypeError` for a rule with a withholding code and a start that is no day | the start's `validFrom` problem (`INVALID`)                                                                                                             |
| `isDay("0000-…")` was `true`; such a rule was saved and every `ruleFor` of its scope threw                                                      | `false`: the year 1 on, the days `tr-codes` compares                                                                                                    |
| `updateRule(id, v, { validTo: undefined, condition: undefined, … })` opened the rule's end, cleared its condition, withholding code and note    | a field left `undefined` keeps its value; `null` still clears it                                                                                        |
| `addVat` returned an inexact number past `Number.MAX_SAFE_INTEGER`                                                                              | `RangeError`                                                                                                                                            |
| a document whose `date` is no day was calculated unless a line had a code to check on it                                                        | always `TypeError` (`date must be a calendar day`), checked before the lines                                                                            |
| an ÖTV `rate` of `-0` came back as `-0` in the breakdown                                                                                        | `0`                                                                                                                                                     |
| a hole in `lines`, `discountRates` or `otherTaxes`, or a list field that is not a list, threw an engine `TypeError`                             | a `TypeError` naming the place (`lines[1] must be an object`)                                                                                           |

The `contract` step (`@handijit/program-tools`) and `vendor/` are gone; field encryption left
`@handijitcom/data` 2.0, and this package never had a sensitive column, so nothing it stores
changes.

## Contributing

```sh
npm ci --ignore-scripts
npm run verify   # lint, architecture, types, tests (100 %), build, build check, size, publint + attw, smoke
```

194 tests in Vitest, 100 % of statements, branches, functions and lines. The smoke test installs
the packed tarball with its peers from npm and loads both entries as ES modules and as CommonJS.

## Releasing

Update `CHANGELOG.md` (a `## [<version>]` section), bump the version, and push to `master`:
`publish.yml` verifies, publishes with provenance using the repository's `NPM_ACCESS_TOKEN`
secret, tags `v<version>` and creates the GitHub Release. A push without a new version is a
no-op.

## License

MIT

[decimal]: https://github.com/handijit/decimal
[tr-codes]: https://github.com/handijit/tr-codes
[data]: https://github.com/handijit/data
[docs/SOURCES.md]: ./docs/SOURCES.md
