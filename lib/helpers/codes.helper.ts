import {
  findCode,
  isInForce,
  TAX_EXEMPTION_REASONS,
  TAX_TYPES,
  WITHHOLDINGS,
  withholdingSharesOf,
} from "@handijitcom/tr-codes";
import type {
  CalendarDate,
  ReferenceRow,
  TaxExemptionReason,
  TaxType,
  Withholding,
} from "@handijitcom/tr-codes";

import TAX_TYPE_CODES from "../modules/tax-type-codes";

/**
 * GİB's tax type codes of the ÖTV lists (UBL-TR Kod Listeleri, section 1.9, in
 * `@handijitcom/tr-codes`' `TAX_TYPES`): 0071 list (I), petroleum and natural gas; 9077 list (II),
 * motor vehicles subject to registration; 0073 list (III), cola, alcoholic drinks and tobacco,
 * with its parts 0075 (III-A), 0076 (III-B) and 0077 (III-C); 0074 list (IV), durable and other
 * goods. 4171, the ÖTV withholding on petroleum and gas, is a withholding, not a list.
 */
const OTV_TAX_TYPE_CODES: ReadonlySet<string> = new Set([
  "0071",
  "0073",
  "0074",
  "0075",
  "0076",
  "0077",
  "9077",
]);

/**
 * The groups of GİB's exemption reason codes (`TAX_EXEMPTION_REASONS`, UBL-TR Kod Listeleri
 * section 1.10) that exempt the VAT of the line itself, so the line's VAT rate is 0 %: the full
 * exemptions (`full`, 301–351: KDV Kanunu 11–15 and the others, and 351, "istisna olmayan ancak
 * 0 KDV'li") and the partial ones (`partial`, 201–250: KDV Kanunu 17 and the others, "kısmi
 * istisna" because the seller may not deduct the input VAT, not because some of the line's VAT is
 * taken). The other groups go with a line that has VAT: 555 (a sale outside the rate check of the
 * activity code, at its own rate), the registered export sales 701–704 (the VAT is calculated
 * and deferred), the special bases 801–812 (the VAT is taken on a special base), and the ÖTV
 * (101–108, 151) and accommodation tax (001) codes, which exempt another tax.
 */
const VAT_EXEMPTION_GROUPS: ReadonlySet<string> = new Set(["full", "partial"]);

/**
 * The group of GİB's special base codes (801–812, "Özel Matrah Kodları Listesi"): the codes a
 * line with a special VAT base carries.
 */
const SPECIAL_BASE_GROUP = "special_base";

/** GİB's tax type codes of the stopaj: income tax (0003) and corporate tax (0011). */
const STOPAJ_TAX_TYPE_CODES: ReadonlySet<string> = new Set([
  TAX_TYPE_CODES.incomeStopaj,
  TAX_TYPE_CODES.corporateStopaj,
]);

/** A code's row and whether it is in force on a day; `null` when GİB's list has no such code. */
type Lookup<Row> = { readonly row: Row; readonly inForce: boolean } | null;

const lookup = <Row extends ReferenceRow>(
  table: readonly Row[],
  code: string,
  date: CalendarDate
): Lookup<Row> => {
  const row = findCode(table, code);
  return row === null ? null : { row, inForce: isInForce(row, date) };
};

/** A VAT withholding code of GİB's list (`601`…) on a day. */
const findWithholding = (
  code: string,
  date: CalendarDate
): Lookup<Withholding> => lookup(WITHHOLDINGS, code, date);

/** A tax exemption reason code of GİB's list (`301`…) on a day. */
const findExemption = (
  code: string,
  date: CalendarDate
): Lookup<TaxExemptionReason> => lookup(TAX_EXEMPTION_REASONS, code, date);

/**
 * A tax type code of GİB's list (`TAX_TYPES`) on a day, when it is one of `kinds` (the ÖTV lists'
 * or the stopaj's); `null` for any other code, VAT's 0015 among them.
 */
const findTaxType = (
  code: string,
  kinds: ReadonlySet<string>,
  date: CalendarDate
): Lookup<TaxType> => {
  const row = findCode(TAX_TYPES, code);
  return row !== null && kinds.has(row.code)
    ? { row, inForce: isInForce(row, date) }
    : null;
};

/** GİB's codes of the built-in kinds, which a line's other taxes may not take. */
const BUILT_IN_TAX_CODES: ReadonlySet<string> = new Set([
  TAX_TYPE_CODES.vat,
  ...STOPAJ_TAX_TYPE_CODES,
  ...OTV_TAX_TYPE_CODES,
]);

/**
 * Codes that name a withholding, which is taken off the amount paid and so is never a line's
 * other tax (which adds to it): GİB's TaxType list's 9015 (KDV tevkifatı) and 4171 (Petrol ve
 * Doğalgaz Ürünlerine İlişkin ÖTV Tevkifatı); the VAT withholding codes are `isWithholdingCode`.
 */
const WITHHOLDING_TAX_TYPE_CODES: ReadonlySet<string> = new Set([
  "4171",
  "9015",
]);

/** Whether a code names a withholding: 9015, 4171, or a code of either withholding list. */
const isWithholdingCode = (code: string): boolean =>
  WITHHOLDING_TAX_TYPE_CODES.has(code) ||
  findCode(WITHHOLDINGS, code) !== null ||
  withholdingSharesOf(code).length > 0;

/** A share as two integers. */
type Share = { readonly numerator: number; readonly denominator: number };

const sameShare = (a: Share, b: Share): boolean =>
  a.numerator * b.denominator === b.numerator * a.denominator;

/**
 * The shares a document may carry with a withholding code. GİB's e-invoice schematron
 * (`WithholdingTaxTotalCheck`) asks first for the code in its `WithholdingTaxType` list, which is
 * the code list's (`WITHHOLDINGS`: 601–627, 801–825), then for the code and share in
 * `WithholdingTaxTypeWithPercent` (`@handijitcom/tr-codes`' `withholdingSharesOf`); the code
 * list's own share is among them. Empty for a code the code list does not hold, 650 included.
 * Neither list dates a share, so the answer holds on any day.
 */
const acceptedShares = (code: string): readonly Share[] => {
  const row = findCode(WITHHOLDINGS, code);
  return row === null ? [] : [...withholdingSharesOf(row.code), row];
};

/**
 * Whether a code is one GİB's schematron names with shares but refuses as a code: 650, which is
 * only in `WithholdingTaxTypeWithPercent`, never in `WithholdingTaxType`, so a document carrying
 * it fails GİB's check whatever its share.
 */
const isRejectedWithholding = (code: string): boolean =>
  findCode(WITHHOLDINGS, code) === null && withholdingSharesOf(code).length > 0;

/** Whether a share is one a document may carry with the code (`acceptedShares`). */
const isAcceptedShare = (code: string, share: Share): boolean =>
  acceptedShares(code).some((one) => sameShare(one, share));

export {
  acceptedShares,
  BUILT_IN_TAX_CODES,
  findExemption,
  findTaxType,
  findWithholding,
  isAcceptedShare,
  isRejectedWithholding,
  isWithholdingCode,
  OTV_TAX_TYPE_CODES,
  SPECIAL_BASE_GROUP,
  STOPAJ_TAX_TYPE_CODES,
  VAT_EXEMPTION_GROUPS,
};
export type { Share };
