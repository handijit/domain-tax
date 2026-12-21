import { divideRounded, lineAmount } from "@handijitcom/decimal";
import type { Pct2, Price4 } from "@handijitcom/decimal";

import TAX_TYPE_CODES from "../modules/tax-type-codes";
import type { DocumentLineInput, OtvInput, TaxIssueCode } from "../types";
import {
  fraction,
  integer,
  PCT_WHOLE,
  percentage,
  taxRate,
} from "./checks.helper";
import {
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
} from "./codes.helper";

/** The name programmer errors of the document calculation start with. */
const CALLER = "calculateDocument";

/** Records an issue of the document: its code, its line (null for the document) and its field. */
type ReportIssue = (
  code: TaxIssueCode,
  line: number | null,
  field: string
) => void;

/** An other tax as checked: its rate or its amount per unit. */
type OtherTax = {
  readonly code: string;
  readonly rate: number | null;
  readonly perUnit: number | null;
  readonly inVatBase: boolean;
};

/** A line on its way through the rules: amounts as they are worked out. */
type Working = {
  readonly input: DocumentLineInput;
  readonly index: number;
  readonly quantity: number;
  readonly gross: number;
  readonly net: number;
  allocated: number;
  base: number;
  otv: number;
  /** The other taxes' amounts, in the order of `others`. */
  otherAmounts: number[];
  vat: number;
  adjustment: number;
  readonly others: readonly OtherTax[];
  readonly vatRate: number;
  readonly otvInput: OtvInput | null;
  /** The ÖTV's code as GİB spells it, or as given when GİB's list has no such ÖTV code. */
  readonly otvCode: string | null;
  readonly exemptionCode: string | null;
  /** The special VAT base as given, or null for a line without one. */
  readonly specialBase: number | null;
  /**
   * The part of the line's amount VAT is taken on when it has a special base, after its share of
   * the document discount: with its VAT when the prices include VAT, else without.
   */
  taxedPart: number;
  readonly withholdingCode: string | null;
  readonly share: { numerator: number; denominator: number } | null;
  readonly stopajRate: number | null;
  /** The stopaj's code: 0003 unless the line names another. */
  readonly stopajCode: string;
};

const BIG_WHOLE = BigInt(PCT_WHOLE);

/**
 * Rule 2: `brüt × (1 − i1) × (1 − i2) × …`, the product exact and rounded once (data contract
 * §4.2); the amount is taken off after it.
 */
const afterRates = (gross: number, rates: readonly number[]): number => {
  if (rates.length === 0) return gross;
  let numerator = BigInt(gross);
  let denominator = 1n;
  for (const rate of rates) {
    numerator *= BIG_WHOLE - BigInt(rate);
    denominator *= BIG_WHOLE;
  }
  return Number(divideRounded(numerator, denominator));
};

/** A list of the line's, every place of it read (a hole is `undefined`, a caller's error). */
const listOf = (value: unknown, field: string): unknown[] => {
  if (!Array.isArray(value)) {
    throw new TypeError(`${CALLER}: ${field} must be a list`);
  }
  return Array.from(value as unknown[]);
};

/**
 * Checks a line's other taxes (the extension point): a code that is no built-in kind and no
 * withholding (an other tax adds to the line, a withholding comes off what is paid), a number.
 */
const otherTaxesOf = (line: DocumentLineInput, at: string): OtherTax[] =>
  listOf(line.otherTaxes ?? [], `${at}.otherTaxes`).map((tax, n) => {
    const where = `${at}.otherTaxes[${String(n)}]`;
    if (typeof tax !== "object" || tax === null) {
      throw new TypeError(`${CALLER}: ${where} must be an object`);
    }
    const { code, kind, inVatBase, rate, perUnit } = tax as Record<
      string,
      unknown
    >;
    if (typeof code !== "string" || code.trim() === "") {
      throw new TypeError(
        `${CALLER}: ${where}.code must be a non-empty string`
      );
    }
    const key = code.trim();
    if (BUILT_IN_TAX_CODES.has(key)) {
      throw new RangeError(
        `${CALLER}: ${where}.code ${key} is a built-in tax: use the line's vatRate, otv or stopajRate`
      );
    }
    if (isWithholdingCode(key)) {
      throw new RangeError(
        `${CALLER}: ${where}.code ${key} is a withholding, which is taken off the amount paid, not added: use the line's withholding for VAT; this package withholds no other tax`
      );
    }
    if (inVatBase !== undefined && typeof inVatBase !== "boolean") {
      throw new TypeError(`${CALLER}: ${where}.inVatBase must be a boolean`);
    }
    if (kind === "percent") {
      return {
        code: key,
        rate: percentage(CALLER, `${where}.rate`, rate),
        perUnit: null,
        inVatBase: inVatBase === true,
      };
    }
    if (kind === "fixed") {
      return {
        code: key,
        rate: null,
        perUnit: integer(CALLER, `${where}.perUnit`, perUnit),
        inVatBase: inVatBase === true,
      };
    }
    throw new TypeError(
      `${CALLER}: ${where}.kind must be "percent" or "fixed"`
    );
  });

/** A line's ÖTV with its number checked (a negative zero made zero), or null for none. */
const otvOf = (otv: OtvInput | null, at: string): OtvInput | null => {
  if (otv === null) return null;
  if (otv.kind === "percent") {
    return {
      kind: "percent",
      rate: taxRate(CALLER, `${at}.otv.rate`, otv.rate) as Pct2,
      code: otv.code,
    };
  }
  if (otv.kind === "fixed") {
    return {
      kind: "fixed",
      perUnit: integer(CALLER, `${at}.otv.perUnit`, otv.perUnit) as Price4,
      code: otv.code,
    };
  }
  throw new TypeError(`${CALLER}: ${at}.otv.kind must be "percent" or "fixed"`);
};

/** A kind of tax type code a line names: GİB's codes of the kind, and the issues of another. */
type TaxTypeKind = {
  readonly codes: ReadonlySet<string>;
  readonly unknown: TaxIssueCode;
  readonly notInForce: TaxIssueCode;
};

const OTV_CODES: TaxTypeKind = {
  codes: OTV_TAX_TYPE_CODES,
  unknown: "OTV_CODE_UNKNOWN",
  notInForce: "OTV_CODE_NOT_IN_FORCE",
};

const STOPAJ_CODES: TaxTypeKind = {
  codes: STOPAJ_TAX_TYPE_CODES,
  unknown: "STOPAJ_CODE_UNKNOWN",
  notInForce: "STOPAJ_CODE_NOT_IN_FORCE",
};

/**
 * A tax type code checked against GİB's list on the document's day (`findTaxType`): GİB's
 * spelling of it, or the code as given after reporting it as no code of the kind, or out of force.
 */
const taxTypeCode = (
  code: string,
  kind: TaxTypeKind,
  date: string,
  report: (issue: TaxIssueCode) => void
): string => {
  const found = findTaxType(code, kind.codes, date);
  if (found === null) {
    report(kind.unknown);
    return code;
  }
  if (!found.inForce) report(kind.notInForce);
  return found.row.code;
};

/** A code as given, trimmed; null for none or blank. */
const blankToNull = (value: string | null | undefined): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError(`${CALLER}: a code must be a string or null`);
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

/**
 * The withholding code and share of a line (rule 8). The code must be in the code list (GİB's
 * schematron checks it against `WithholdingTaxType`, which is the code list's 601–627 and
 * 801–825): 650, which only the schematron's share list names, is rejected whatever its share. A
 * share given must be one the schematron accepts with the code (`acceptedShares`); left out, it
 * is the code list's. Neither list dates a share, so the check holds on any day.
 */
const resolveWithholding = (
  line: DocumentLineInput,
  at: string,
  index: number,
  vatRate: number,
  date: string,
  issue: ReportIssue
): {
  withholdingCode: string | null;
  share: { numerator: number; denominator: number } | null;
} => {
  const input = line.withholding ?? null;
  if (input === null) return { withholdingCode: null, share: null };
  const code = blankToNull(input.code);
  const given =
    input.numerator === undefined && input.denominator === undefined
      ? null
      : fraction(
          CALLER,
          `${at}.withholding`,
          input.numerator,
          input.denominator
        );
  if (vatRate === 0)
    issue("WITHHOLDING_WITHOUT_VAT", index, `${at}.withholding`);
  if (code === null) {
    issue("WITHHOLDING_CODE_REQUIRED", index, `${at}.withholding.code`);
    return { withholdingCode: null, share: given };
  }
  const found = findWithholding(code, date);
  if (found === null) {
    issue(
      isRejectedWithholding(code)
        ? "WITHHOLDING_CODE_REJECTED"
        : "WITHHOLDING_UNKNOWN",
      index,
      `${at}.withholding.code`
    );
    return { withholdingCode: code, share: given };
  }
  if (!found.inForce) {
    issue("WITHHOLDING_NOT_IN_FORCE", index, `${at}.withholding.code`);
  }
  const withholdingCode = found.row.code;
  if (given !== null) {
    if (!isAcceptedShare(code, given))
      issue("WITHHOLDING_FRACTION_MISMATCH", index, `${at}.withholding`);
    return { withholdingCode, share: given };
  }
  return {
    withholdingCode,
    share: {
      numerator: found.row.numerator,
      denominator: found.row.denominator,
    },
  };
};

/** Checks a line's numbers and works out its gross and its net after its own discounts. */
const prepareLine = (
  line: DocumentLineInput,
  index: number,
  minorDigits: number,
  date: string,
  issue: ReportIssue
): Working => {
  const at = `lines[${String(index)}]`;
  if (typeof line !== "object" || line === null) {
    throw new TypeError(`${CALLER}: ${at} must be an object`);
  }
  const quantity = integer(CALLER, `${at}.quantity`, line.quantity);
  const unitPrice = integer(CALLER, `${at}.unitPrice`, line.unitPrice);
  const vatRate = percentage(CALLER, `${at}.vatRate`, line.vatRate);
  const rates = listOf(line.discountRates ?? [], `${at}.discountRates`).map(
    (rate, n) => percentage(CALLER, `${at}.discountRates[${String(n)}]`, rate)
  );
  const discountAmount = integer(
    CALLER,
    `${at}.discountAmount`,
    line.discountAmount ?? 0
  );
  const stopajRate =
    line.stopajRate === undefined || line.stopajRate === null
      ? null
      : percentage(CALLER, `${at}.stopajRate`, line.stopajRate);
  const specialBase =
    line.specialVatBase === undefined || line.specialVatBase === null
      ? null
      : integer(CALLER, `${at}.specialVatBase`, line.specialVatBase);
  const others = otherTaxesOf(line, at);
  const otvInput = otvOf(line.otv ?? null, at);

  const gross = lineAmount(
    quantity as Parameters<typeof lineAmount>[0],
    unitPrice as Parameters<typeof lineAmount>[1],
    { minorDigits }
  );
  const discounted = afterRates(gross, rates);
  let net = discounted - discountAmount;
  if (net < 0) {
    issue("LINE_DISCOUNT_TOO_LARGE", index, `${at}.discountAmount`);
    net = 0;
  }

  // Rule 9 and the codes: checked against GİB's lists on the document's day. A code that exempts
  // the line's own VAT goes only with a 0 % rate.
  const exemptionCode = blankToNull(line.exemptionCode);
  if (exemptionCode !== null) {
    const field = `${at}.exemptionCode`;
    const found = findExemption(exemptionCode, date);
    if (found === null) issue("EXEMPTION_UNKNOWN", index, field);
    else {
      if (!found.inForce) issue("EXEMPTION_NOT_IN_FORCE", index, field);
      if (vatRate > 0 && VAT_EXEMPTION_GROUPS.has(found.row.group))
        issue("EXEMPTION_WITH_VAT", index, field);
      if (specialBase !== null && found.row.group !== SPECIAL_BASE_GROUP)
        issue("SPECIAL_BASE_CODE_REQUIRED", index, field);
    }
  } else if (specialBase !== null) {
    issue("SPECIAL_BASE_CODE_REQUIRED", index, `${at}.exemptionCode`);
  } else if (vatRate === 0) {
    issue("EXEMPTION_REQUIRED", index, `${at}.exemptionCode`);
  }

  const { withholdingCode, share } = resolveWithholding(
    line,
    at,
    index,
    vatRate,
    date,
    issue
  );

  // GİB's e-invoice check takes a special base code only on an invoice of type OZELMATRAH (or a
  // return's or SGK's), which may hold no WithholdingTaxTotal; and the law and tebliğ do not
  // say how ÖTV or another tax of the VAT base enters a special base. Both are refused, not guessed.
  if (specialBase !== null) {
    if ((line.withholding ?? null) !== null)
      issue("SPECIAL_BASE_WITH_WITHHOLDING", index, `${at}.withholding`);
    if (otvInput !== null || others.some((tax) => tax.inVatBase))
      issue("SPECIAL_BASE_WITH_TAX", index, `${at}.specialVatBase`);
  }

  // The ÖTV's and the stopaj's tax type codes, which an e-document's subtotals carry.
  let otvCode: string | null = null;
  if (otvInput !== null) {
    const field = `${at}.otv.code`;
    const given = blankToNull(otvInput.code);
    if (given === null) issue("OTV_CODE_REQUIRED", index, field);
    else
      otvCode = taxTypeCode(given, OTV_CODES, date, (code) => {
        issue(code, index, field);
      });
  }
  const stopajGiven = blankToNull(line.stopajCode);
  const stopajCode =
    stopajGiven === null
      ? TAX_TYPE_CODES.incomeStopaj
      : taxTypeCode(stopajGiven, STOPAJ_CODES, date, (code) => {
          issue(code, index, `${at}.stopajCode`);
        });

  return {
    input: line,
    index,
    quantity,
    gross,
    net,
    allocated: 0,
    base: 0,
    otv: 0,
    otherAmounts: [],
    vat: 0,
    adjustment: 0,
    others,
    vatRate,
    otvInput,
    otvCode,
    exemptionCode,
    specialBase,
    taxedPart: 0,
    withholdingCode,
    share,
    stopajRate,
    stopajCode,
  };
};

export { CALLER, prepareLine };
export type { OtherTax, ReportIssue, Working };
