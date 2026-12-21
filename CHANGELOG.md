# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-22

### Added

- **Special VAT base (özel matrah, KDV Kanunu madde 23):** `DocumentLineInput.specialVatBase`, the
  VAT base of a line whose VAT is not taken on its whole amount (jewellery less its bullion, a
  second-hand vehicle less its purchase price), with GİB's special base code (801–812) in
  `exemptionCode`. The caller gives it without VAT, after the line's own discounts; a document
  discount comes off it whole. It works in both VAT modes and with `rateTotal`.
- `outsideVatBase` on such a line's result and on its VAT row in the breakdown: the part of the
  price VAT is not taken on. The row is apart from the rate's other rows and carries the code in
  `exemptionCode`.
- Issues `SPECIAL_BASE_CODE_REQUIRED`, `SPECIAL_BASE_TOO_LARGE`, `SPECIAL_BASE_DISCOUNT_TOO_LARGE`,
  `SPECIAL_BASE_WITH_WITHHOLDING` and `SPECIAL_BASE_WITH_TAX`, with their sentences in `TAX_TEXTS`.

A document without a `specialVatBase` answers bit for bit as in 1.1.0; no field is added to it.

## [1.1.0] - 2026-12-13

### Added

- `TAX_MODULE` from `/sqlite`: the module (`tax`) for `@handijitcom/engine-kit`'s migration
  chain, so an engine declares it without an adapter.

## [1.0.0] - 2026-12-12

First release under the `@handijitcom` scope: previously `@handijit/domain-tax` 0.4.0,
unpublished (and before that `@handijit/domain-vergi`). The signatures of both entries,
`@handijitcom/domain-tax` and `@handijitcom/domain-tax/sqlite`, are 0.4.0's under English names,
and the document arithmetic (rounding to the kuruş, `rateTotal`, the ÖTV bound, withholding,
stopaj, the breakdown and the lira totals) is unchanged. With the archive's names mapped to the
new ones, the archive build and this one answer 480,010 random calls of the pure entry and 80,000
steps of random service scripts on SQLite alike, apart from the renames, the one-step schema, the
owner's exemption rule and the fixes below. [The README's migration
table](./README.md#migrating-from-handijitdomain-tax) lists every difference.

### Changed

- **Renamed** to `@handijitcom/domain-tax`; the SQLite entry imports the pure one by the new name.
- **English names** (the house rule, and ORTAK §2: an old Turkish prefix in code yields to the
  engine documents' name). Tables `vergi_rule`, `vergi_code_map`, `vergi_schema` are `tax_rule`,
  `tax_code_map`, `tax_schema` (prefix `tax_`, module `tax`); the JSON column `deductions` is
  `deductions_json`. Exports: `VERGI_TEXTS` → `TAX_TEXTS`, `mergeVergiTexts` → `mergeTaxTexts`,
  `VergiTexts` → `TaxTexts`, `VergiTextOverrides` → `TaxTextOverrides`, `createVergiService` →
  `createTaxService`, `VergiService` → `TaxService`, `VergiServiceOptions` →
  `TaxServiceOptions`, `VergiError` → `TaxError` (its `name` too), `VergiErrorCode` →
  `TaxErrorCode`, `VERGI_TABLES` → `TAX_TABLES`, `migrateVergiSchema` → `migrateTaxSchema`,
  `MigrateVergiOptions` → `MigrateTaxOptions`, `vergiSchemaVersion` → `taxSchemaVersion`. The
  sentences a user reads stay Turkish. Nobody used the archive package, so no alias is kept.
- **One schema step.** The tables are made by `TAX_SCHEMA_V1_SQL` in one step
  (`TAX_SCHEMA_VERSION` 1): 0.4.0's two steps (`VERGI_SCHEMA_V1_SQL`, then
  `VERGI_SCHEMA_V2_SQL` rebuilding `vergi_rule`) are folded into the second's tables, as no file
  holds them. Same columns, checks and indexes.
- **A VAT exemption code needs a 0 % rate** (the owner's decision, 12 December 2026): a full
  (301–351) or partial (201–250) VAT exemption code of GİB's list on a line whose VAT rate is above
  0 % is the new issue `EXEMPTION_WITH_VAT`, "İstisna kodu yalnız KDV'si %0 olan satırda
  kullanılır." (`TAX_TEXTS.issues`), which blocks the document. The other groups of
  `@handijitcom/tr-codes`' `TAX_EXEMPTION_REASONS` go with a line that has VAT and pass: 555 (a
  sale outside the activity code's rate check, at its own rate), the registered export sales
  701–704 (VAT calculated and deferred), the special bases 801–812 (VAT on a special base), and the
  ÖTV (101–108, 151) and accommodation tax (001) codes, which exempt another tax. The amounts are
  calculated either way.
- **Peers:** `@handijitcom/data` ^2.0.0 (was `@handijit/data` ^0.9, still optional, only for
  `/sqlite`), `@handijitcom/decimal` ^1.0.0 (was `@handijit/decimal` ^0.1.1) and
  `@handijitcom/tr-codes` ^1.0.0 (was `@handijit/tr-codes` ^0.4.1). `@handijitcom/data` 2.0
  dropped field encryption (`sensitive`, `digestOf`, the field cipher); this package never
  declared a sensitive column, so every value it stores is plain as before. `tr-codes` 1.0
  matches codes by `@handijitcom/data`'s `uniqueKey` rule; every code of the tables finds what it
  found before.
- An other tax's rate stays at most 100 % (the owner's decision); an ÖTV rate may go above it.
- A document's `date` that is no calendar day is a `TypeError` naming `calculateDocument`, checked
  before the lines, whether or not a line has a code to check on it (see "Fixed"); so a document
  with a wrong date and a wrong line reports the date.
- A hole in `lines`, `discountRates` or `otherTaxes`, and a list field that is not a list, is a
  `TypeError` naming its place (`lines[1] must be an object`) instead of the engine's.
- The source follows the house layout: one public unit per module (`lib/modules/`), internal
  helpers apart (`lib/helpers/`), the types in `lib/types/`, the SQLite entry in `lib/sqlite/`.
  The source's pure barrel was older than 0.4.0's build (it lacked `canonicalCode`, `isTaxScope`
  and four types) and there was no SQLite barrel; both are written again from 0.4.0's
  declarations.
- The tooling comes from `@handijitcom/config`; `verify` adds a build check (each entry imports
  only its peers, ESM and CommonJS export the same names) and the tarball smoke test installs the
  peers from npm.
- Tests: the archive's suites that still described 0.3.x behaviour (650 accepted, other taxes
  above 100 %, a 0 % ÖTV taking a kuruş, the old discount remainder, an ÖTV without its code, a
  `000.5` literal that did not parse) are brought to 0.4.0's rules; the lost suites (rules, rates,
  codes, texts, net to gross, the service, the migration) are written again. 194 tests, 100 % in
  all four metrics.

### Fixed

- `validateTaxRule` threw `isInForce`'s `TypeError` for a rule with a withholding code and a
  start that is no day (`""`, `"26-1-1"`, `"2026-02-30"`), so `createRule` and `updateRule`
  threw instead of refusing with the start's `validFrom` problem (`INVALID`). The code's shares do
  not depend on the day and are checked without it.
- `isDay` took the year 0 (`"0000-06-01"`), which `@handijitcom/tr-codes` does not: such a rule was
  saved, and every `ruleFor` of its scope then threw. Days start at the year 1.
- `updateRule` read a patch field set to `undefined` as a value: `{ validTo: undefined }` opened a
  rule's end, `{ condition: undefined }` moved it to the general rule, and the withholding code and
  note were cleared. A field left `undefined` keeps its value; `null` still clears one.
- `addVat` returned an inexact number for a result past `Number.MAX_SAFE_INTEGER`; it is a
  `RangeError`.
- A document whose `date` was no calendar day was calculated when no line had a code to check on
  it, and threw `isInForce`'s error when one had; it is always a `TypeError`.
- An ÖTV `rate` of `-0` came back as `-0` in the breakdown row; it is `0`.

### Removed

- The `contract` step (`@handijit/program-tools`), its script and `vendor/`; the package's own
  unit tests check the tables against their declarations.

## [0.4.0] - 2026-11-12

The checker's round 8. A minor version: a document or a voucher that was calculated without a
word can now come back with an issue or be thrown (see "Changed").

### Fixed

- With VAT-inclusive prices and `rateTotal`, the kuruş moved between a line's VAT and the rest
  no longer goes to a percent ÖTV whatever its rate (0.3.4's rule). At 0 % it wrote tax on a
  0 % rate: three 2,13 TL lines at %20 with ÖTV 0 % gave the last line base 1,77 TL and ÖTV
  0,01 TL, and an ÖTV row of 5,31 TL at 0 % with 0,01 TL; now base 1,78 TL and no ÖTV. Below
  100 % it left the ÖTV row further from its own arithmetic than moving the base does: three
  0,34 TL lines with ÖTV 20 % gave base 23 and ÖTV 6 against `round(23 × 0,2)` = 5; now base 24
  and ÖTV 5, exact. The ÖTV takes the kuruş only when that leaves `|ÖTV − round(matrah × oran)|`
  strictly smaller than moving the base would (in practice from about 100 % on, where a kuruş of
  base moves it by the rate), or when the base has no kuruş to give and the ÖTV has; a 0 % ÖTV
  never takes one. So `rateTotal` keeps the bound a line has without it, `⌊(2 + R + k) ÷ 2⌋`
  kuruş (2 at 220 %, where 0.3.4 documented 3). Fixed cases (both reported ones, 100 % where
  the ÖTV is nearer and where the two are as near) and the seeded property test over 2.000
  random documents with ÖTV up to 500 % now checks, line by line, which of the two took the
  kuruş and that a 0 % ÖTV is always 0.
- With VAT-inclusive prices a 0 % percent ÖTV takes no remainder of the price either, with or
  without `rateTotal`: 0,31 TL at %20 with ÖTV 0 % and two 1 % taxes in the VAT base left a
  kuruş that became ÖTV; it is the base's (0,26 TL).
- An ÖTV's and a stopaj's tax type code are checked against GİB's list (UBL-TR Kod Listeleri
  V 1.43, section 1.9, `@handijit/tr-codes`' `TAX_TYPES`) on the document's day, as the README
  said they were. An ÖTV under VAT's `0015`, under `XYZ` or with no code, and a stopaj under
  `0015` or `0071`, passed with no issue, and an e-document's subtotal under such a code fails
  at GİB. New issues: `OTV_CODE_REQUIRED`, `OTV_CODE_UNKNOWN` (not one of `0071`, `0073`…`0077`,
  `9077`), `OTV_CODE_NOT_IN_FORCE`, `STOPAJ_CODE_UNKNOWN` (neither `0003` nor `0011`),
  `STOPAJ_CODE_NOT_IN_FORCE`, each with its Turkish sentence (`VERGI_TEXTS.issues`). The amounts
  are calculated either way; the breakdown writes the code as GİB does (trimmed) or as given.
  The package's own tests no longer put the 220 % cars of 87.03 under `0073` (list (III)): list
  (II) is `9077` ([docs/SOURCES.md](docs/SOURCES.md), "The ÖTV's and the stopaj's codes").
- An expense voucher's stopaj and deductions are bounded to 100 % of the gross in all.
  `calculateExpenseVoucher({ gross: 1.000,00 TL, stopajRate: 20 %, deductions: [90 %] })`
  returned a net of −100,00 TL with no error, while the same terms from the net were thrown.
  More than 100 % in all is a `RangeError` from the gross as from the net, and
  `validateTaxRule` (so `createRule` and `updateRule`) refuses such a rule with a `deductions`
  problem (`VERGI_TEXTS.rules.deductionsTotal`). Within 100 % the roundings of a gross of a few
  kuruş could still add up to more than it (0,01 TL under a 50 % stopaj and a 50 % deduction: a
  kuruş each, net −0,01 TL): a deduction now takes at most what the gross has left, so the net
  is never below zero. A seeded property test over 3.000 random vouchers of up to ten
  deductions, most at or around 100 % in all: the gross is split to the kuruş, each deduction is
  its rounded share or what was left, past 100 % is thrown both ways, and a gross found from a
  net never needs the cap.
- The README's and `OtherTaxResult.base`'s note on a percent other tax in the VAT base with VAT
  inside said it "can differ from `round(matrah × oran)` by a kuruş". That only holds for a
  single tax of at most 50 % that is the only percent rate in the VAT base. The bound is given
  with its formula, `⌈(⌊(1 + R + k) ÷ 2⌋ + t) × oran⌉` kuruş (`t` 1 with `rateTotal`): 2 kuruş
  for one tax of 92,12 % with `rateTotal`, more for several. A fixed case (the reported one)
  and a seeded property test over 1.500 random documents of one to three such taxes with
  percent and fixed ÖTV, in both roundings.

### Added

- Tests that pin the net-to-gross search where no gross reaches the net: five fixed receipts
  whose smallest closest gross lies at the edge of the search's reach (shares 2/9, 1/7, 1/11,
  1/13, 3/8 with high stopaj or VAT), and a seeded test of more than 400 skipped nets against a
  brute force. A search with two rounded shares for the receipt's three, without the extra
  kuruş of its reach, or starting half its reach below the estimate now fails them; 0.3.4's
  tests passed all three, so its claim that every such change is caught was not true.
- `docs/BACKLOG.md`: the open points that block nothing (not carried into the archive).

### Changed

- **A line with an ÖTV needs the ÖTV list's code** (`otv.code`): without it the line has the
  `OTV_CODE_REQUIRED` issue. A caller that left it out must pass the code of the list the good
  is on.
- **`calculateExpenseVoucher` throws** `RangeError` when the stopaj and the deductions add up to
  more than 100 %, also from the gross, and a deduction's `amount` can be less than
  `round(brüt × oran)` when the gross has less left (only with nearly 100 % in all, on a gross
  of a few kuruş).
- `TaxIssueCode` has five more members, and `VergiTexts` their sentences and
  `rules.deductionsTotal`.
- The pure entry's size budget rises to 18.0 kB gzip (17.5 kB measured, 17 454 B, after the
  checks and the fixes above; it was 15.7 kB of a 16.0 kB budget). The entry is measured
  unminified with its comments, which are 6.5 kB of it; the code went from 10.2 kB to 10.9 kB.

## [0.3.4] - 2026-11-12

The checker's round 7.

### Fixed

- Net to gross finds the gross whatever the number of deductions. `calculateExpenseVoucher`
  and `calculateFreelanceReceipt` looked for it only 3 kuruş around `net ÷ (1 − Σ oran)`, but
  each rounded share moves the net by up to half a kuruş and that is divided by what the
  deductions leave, so with many deductions the gross was missed and `difference` reported a
  net no gross gives when one does: a 2 % stopaj with ten deductions of 7 % in all asked for
  9.305,11 TL and got 10.005,49 TL with a difference of 1, where 10.005,53 TL pays it exactly;
  some found grosses were not the smallest either. The search now reaches as far as the shares
  can move the net (`1 + shares × whole ÷ per` kuruş), or, when that is further, goes over one
  period of the gross (`whole` more gross is exactly `per` more net), so the answer is the
  smallest exact gross, else the closest, over every gross from zero. A withholding share is
  taken in lowest terms for a shorter period. A receipt whose deductions leave so little of the
  gross that both searches would take more than 200.000 tries (a 100 % stopaj with the VAT
  withheld at 20/21) throws `RangeError` instead of answering approximately. Fixed cases (the
  reported one, nets under deductions of 99,98 % and 99,99 %, a 27/30 share, receipts whose
  smallest gross is three roundings from the estimate, nets no gross reaches) and seeded
  property tests against an independent brute force over four times the needed window: 400
  random vouchers of up to ten deductions, 300 random receipts, 3.000 and 2.000 grosses found
  back from their nets.
- With VAT-inclusive prices and `rateTotal`, the kuruş moved between a line's VAT and the rest
  goes to the ÖTV of a percent-ÖTV line, while the ÖTV has it to give, instead of its base. A
  kuruş of base moved its `round(matrah × oran)` by the ÖTV rate, so the ÖTV row's amount could
  miss it by 4 kuruş at 220 % (1,41 TL at %20 with ÖTV 220 % next to two plain lines: base 38,
  ÖTV 80, where `round(38 × 2,2)` is 84; now base 37, ÖTV 81). The bound is documented (README,
  `OtvInput.rate`): with VAT inside a percent ÖTV misses `round(matrah × oran)` by at most
  `⌊(2 + R + k) ÷ 2⌋` kuruş, one more with `rateTotal` (2 and 3 at 220 %); README rule 5 no
  longer says `round(matrah × oran)` without it. Fixed cases (the reported one, a 1 kuruş car
  whose base cannot give the kuruş but whose ÖTV can, ÖTV 0 %) and a seeded property test
  over 2.000 random documents with ÖTV up to 500 % in both roundings (the bound holds and is
  reached at 220 %, the price holds, each rate's VAT is on its total, a percent-ÖTV line with
  ÖTV to give keeps its base), which also covers ÖTV rates past 400 %.

### Changed

- The pure entry's size budget rises to 16.0 kB gzip (15.7 kB measured, 15 731 B, after the
  fixes above; it was 15.0 kB of a 15.5 kB budget).

## [0.3.3] - 2026-11-12

The checker's round 6.

### Fixed

- A percent ÖTV rate may be above 100 %. ÖTV Kanunu 4760's (II) sayılı liste
  (<https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4760.pdf>, read 12.11.2026) puts 150 %, 170 %
  and 220 % on passenger cars of 87.03, but `lines[i].otv.rate` was checked as a percentage of
  at most 10000, so a car invoice threw `RangeError` and could not be calculated. VAT, the line
  discounts, the stopaj, the document discount and an other tax's rate stay at most 100 % (no
  law needing more for an other tax was read, and above it the VAT-inclusive split could leave a
  line of a few kuruş below zero). Fixed cases at 220 % with VAT added and inside, and a seeded
  property test over 1.500 random documents with ÖTV up to 300 % in both VAT modes.
- With VAT-inclusive prices, a percent ÖTV no longer goes below zero. It takes the rounding's
  remainder, and other taxes in the VAT base, each rounded up, could leave less than nothing:
  0,60 TL at %20 with ÖTV 0 % and a 1 % tax in the VAT base came out with −1 kuruş of ÖTV. The
  base now gives what the ÖTV cannot (base 49, ÖTV 0, the price still 0,60 TL).
- With VAT-inclusive prices and `rateTotal`, a percent other tax outside the VAT base is taken
  again on the base the kuruş moved. It stayed on the old base while its row reported the new
  one, so base, rate and amount disagreed (34,04 TL at %10 with a %10 tax outside: base 3.094,
  tax 310 where `round(309,4)` is 309). The tax is not in the price, so the line's total moves
  with it by a kuruş at most; the price as entered does not. A fixed case and a seeded property
  test over 2.000 random documents (each such tax `round(base × rate)`, the price as entered,
  each rate's VAT on its total, the totals the lines').
- Tests pin what the round 5 fix chose and the suite let change: a line with one kuruş of base
  gives it before a larger line with none (1,04 TL with a 0,86 TL fixed ÖTV next to 1,10 TL
  with 0,92 TL), with VAT added a line of no base but a fixed ÖTV still takes the kuruş, and a
  fixed ÖTV past the price next to an other tax outside the VAT base reports
  `OTV_EXCEEDS_AMOUNT` (with and without `rateTotal`). The 2.000-document property test also
  checks that no base goes below zero while a line of its rate with base to give was passed over.

### Changed

- The pure entry's size budget rises to 15.5 kB gzip (15.0 kB measured, 14 995 B, after the
  fixes above; it was 14.6 kB of a 15 kB budget), so the next change is not held up by a few
  bytes.

## [0.3.2] - 2026-11-12

The checker's round 5.

### Fixed

- `vatRounding: "rateTotal"` with VAT-inclusive prices no longer leaves a line's base at −1
  kuruş without an issue. A kuruş more of VAT is a kuruş less of base, and a line whose fixed
  ÖTV or fixed other tax in the VAT base took its whole amount (base 0) could be chosen for it:
  three 1,03 TL lines at %20 with a 0,86 TL fixed ÖTV came out as bases 0, 0 and −1, a document
  base of −1 and an ÖTV breakdown row on −1, with no issue. The kuruş now goes to a line with a
  kuruş of base to give before any line without one (so 1,03 TL without ÖTV next to two such
  lines takes it); only when none is left does a base go below zero, and that line then has the
  `OTV_EXCEEDS_AMOUNT` or `OTHER_TAX_EXCEEDS_AMOUNT` issue, once. Four fixed cases and a seeded
  property test over 2.000 random VAT-inclusive documents with fixed ÖTV and fixed other taxes,
  half the lines priced at the edge (no base below zero without its issue, at most one such issue
  a line, amounts as entered, each rate's VAT on its total, the totals the lines') now catch it.

### Changed

- The pure entry's size budget rises to 15 kB gzip (14.6 kB measured; it was 14.4 kB of a
  14.5 kB budget before the fix above).

## [0.3.1] - 2026-11-12

The checker's round 4: tests and documents only, the code is unchanged.

### Fixed

- A test pins the document discount rate to the lines' nets after their own discounts. The only
  test of the rate used lines without a line discount, where the net is the gross, so a
  calculation that took the rate of the gross passed the whole suite. A fixed case (nets 100 TL,
  gross 160 TL, %10: 10,00 TL, not 16,00 TL) and a seeded property test over 400 random
  documents with sequential rates and amounts on their lines (the rate is of the nets, the
  shares add up to it, no share past its line, the base is the nets less it) now catch it.
- The README states the suite's real test count (122, it said 110), and its test counts the
  suite's `test(` calls instead of only checking the sentence's shape.
- The Form Ba and Form Bs reporting threshold (BA ve BS eşiği), which the Ön Muhasebe engine plan
  listed under this package, is written down as not shipped (README and docs/SOURCES.md, "Not
  shipped"): a report's limit, not a document calculation, with its tebliğler not all read. Its
  owner is the engine's "BA ve BS ön hazırlık" report (plan F2), as the user's dated setting.

## [0.3.0] - 2026-11-12

The checker's round 3. `@handijit/tr-codes` 0.4.1 (peer `^0.4.1`), packed from its latest
commit (`f2fb7af`), whose notes no longer call every pair of `WITHHOLDING_SHARES` valid.

### Fixed

- A document discount never puts more on a line than the line's net. The kuruş difference still
  goes to the largest line, but what does not fit there goes to the other lines in turn, the
  largest first (the first of equals), each as far as its net goes. Before, a discount close to
  the lines' total could give the largest line more than its amount: 30 × 1.000 TL and 1.500 TL
  with the discount 1,00 TL short of the total left that line a base of −0,20 TL and VAT of
  −0,04 TL with no issue.
- Withholding code 650 is rejected (`WITHHOLDING_CODE_REJECTED`) with any share, in a document,
  a tax rule (`withholdingCode`, its own sentence) and a code map. GİB's schematron
  (`WithholdingTaxTotalCheck`) asks for the code in `WithholdingTaxType` (601–627, 801–825)
  before the share, and that list has no 650, so every document with 650 failed GİB's check.
- A withholding is no other tax: `otherTaxes` refuses `4171` (ÖTV withholding on petroleum and
  gas), `9015` (VAT withholding) and the VAT withholding codes, which were added to the line's
  total (100 TL with 4171 at %10 made 130,00 TL payable).
- The `rateTotal` notes say what the code does: of lines left equally far from their exact VAT,
  the larger line gives or takes the kuruş first, then the later. A test now pins the larger
  line's precedence.

### Removed

- `WITHHOLDING_SHARE_REQUIRED`: only 650 lacked a share of its own, and 650 is now rejected.

## [0.2.0] - 2026-11-12

The checker's round 2. `@handijit/tr-codes` 0.4.0 (peer `^0.4.0`), packed from its latest
commit (`056b1b0`).

### Added

- Other taxes (`DocumentLineInput.otherTaxes`, the breakdown's `diger`): the engine
  specification's extension point (§4.8 item 7). A sector package passes a tax's code, its rate
  or fixed amount and whether it enters the VAT base; the package takes it after the ÖTV and
  before the VAT, in an order no caller changes. `otherTax`, `otherTaxes` on a line,
  `otherTaxTotal` on the document and its lira totals; `OTHER_TAX_EXCEEDS_AMOUNT`. GİB's codes of
  the built-in kinds are refused there.
- A rule's scope is any lower-case key (`isTaxScope`): `TAX_SCOPES` adds `mustahsil`, and a
  sector package keeps its own. A rule carries deductions besides the stopaj (`deductions`, a
  producer receipt's borsa tescil, Bağ-Kur…) and the withholding share its documents carry
  (`withholdingNumerator`, `withholdingDenominator`). Version 2 of the tables rebuilds
  `vergi_rule` with the open scope CHECK and the `withholding_numerator`,
  `withholding_denominator` and `deductions` columns, keeping every rule of version 1
  (`VERGI_SCHEMA_V2_SQL`).
- `WITHHOLDING_SHARE_REQUIRED`: 650, which the code list does not name, needs its share.
- Tests that pin what a slip in the money logic would change (the review's surviving mutants:
  stepwise rounding of sequential discounts, the minor digits of a lira conversion, the stopaj
  base, the ÖTV row's base, an exemption code on a taxed line, the document discount's cap, the
  start of list (II)'s %8), and the property that a document discount loses no kuruş.

### Changed

- A withholding share is checked against every share GİB's schematron accepts with the code
  (`@handijit/tr-codes`' `withholdingSharesOf`), not the code list's one share: a 2020 document
  with 601 at 3/10 and any of 650's shares no longer come back as issues. A share left out is
  still the code list's.
- `vatRounding: "rateTotal"` spreads each rate's kuruş difference a kuruş at a time over the
  lines whose rounding was furthest from their exact VAT (the later of equals first) instead of
  putting all of it on the rate's last line, which could write VAT on a line of no amount or VAT
  below zero.
- The lira totals of a foreign-currency document add the grand total and the payable up from the
  converted components, so they balance to the kuruş (471 of 2.000 random dollar documents were
  a kuruş off).
- The size budgets rise to 14.5 kB gzip for the pure entry (13.6 kB measured) and 5.8 kB for
  the sqlite entry (5.3 kB, the version 2 migration).

## [0.1.0] - 2026-11-12

The first version, on the data contract 1.1.

### Added

- `calculateDocument` (`belge_hesapla`, the engine specification's rules 1 to 12): sequential
  line discounts rounded once, a document discount (amount or rate) spread over the lines with
  `largestShare`, percent and fixed ÖTV in the VAT base, VAT per line or per rate
  (`vatRounding: "rateTotal"`, the e-document's difference on the rate's last line),
  VAT-inclusive prices, VAT withholding with its share from `@handijit/tr-codes`' code, stopaj,
  the per-rate breakdown (`belge_vergisi`), lira totals of a foreign-currency document, and the
  issues a document must not be issued with.
- `calculateFreelanceReceipt` and `calculateExpenseVoucher`: from the gross, or from the net
  with the gross found and checked forward.
- `addVat`, `vatOfGross`, `removeVat`.
- `VAT_RATES` with `vatRateOn`, read from decisions 2007/13033 and 7346 in the Official Gazette
  (`TAX_SOURCES`, docs/SOURCES.md).
- The user's dated tax rules and code map: `validateTaxRule`, `ruleInForce`, `rulesOverlap`;
  the `vergi_rule` and `vergi_code_map` tables with `createVergiService` in `/sqlite`.
- Parity tests with Stok Takip Programı 1.0's document totals and price helpers.

[Unreleased]: https://github.com/handijit/domain-tax/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/handijit/domain-tax/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/handijit/domain-tax/releases/tag/v1.0.0
[0.4.0]: https://github.com/handijit/domain-tax/compare/v0.3.4...v0.4.0
[0.3.4]: https://github.com/handijit/domain-tax/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/handijit/domain-tax/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/handijit/domain-tax/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/handijit/domain-tax/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/handijit/domain-tax/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/handijit/domain-tax/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/handijit/domain-tax/releases/tag/v0.1.0
