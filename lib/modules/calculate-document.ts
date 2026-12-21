import { asKurus, percentOf, sum, toBase } from "@handijitcom/decimal";
import type { Kurus, Pct2 } from "@handijitcom/decimal";
import { getCurrency, isCurrencyCode } from "@handijitcom/tr-codes";
import type { Currency } from "@handijitcom/tr-codes";

import { integer, percentage } from "../helpers/checks.helper";
import { CALLER, prepareLine } from "../helpers/document-line.helper";
import type { ReportIssue } from "../helpers/document-line.helper";
import { breakdown, finish } from "../helpers/document-result.helper";
import { spread, split } from "../helpers/document-split.helper";
import { adjustPerRate } from "../helpers/rate-total.helper";
import type {
  BaseTotals,
  DocumentInput,
  DocumentLineResult,
  DocumentResult,
  TaxIssue,
  VatRounding,
} from "../types";
import isDay from "./is-day";
import mergeTaxTexts from "./merge-tax-texts";
import type { TaxTextOverrides } from "./tax-texts";

const BASE_CURRENCY = "TRY";

/** Options of `calculateDocument`. */
type CalculateOptions = {
  /** The program's words over the issue sentences. */
  readonly texts?: TaxTextOverrides;
};

/** The minor-unit digits of the document's currency, or the lira's with an issue. */
const digitsOf = (currency: string, issue: ReportIssue): number => {
  if (!isCurrencyCode(currency)) {
    issue("CURRENCY_UNKNOWN", null, "currency");
    return 2;
  }
  // A unit ISO marks "N.A." (a fund, a metal) has no minor unit: whole units.
  return (getCurrency(currency) as Currency).minorUnit ?? 0;
};

/**
 * Calculates a document (`belge_hesapla`, the engine specification's rules 1 to 12): each line's
 * gross, its sequential discounts, its share of the document discount (the kuruş difference to
 * the largest line, never past its net), its base, ÖTV, VAT, withheld VAT and stopaj, then the
 * per-rate breakdown, the totals and, for a foreign currency with a rate, the lira totals. Every
 * step rounds once, half away from zero, in `@handijitcom/decimal`.
 *
 * It never throws for what a user types: an unknown code, a missing exemption, a discount that
 * is too large come back as `issues` (a document with issues is not to be issued). It throws a
 * TypeError or RangeError for a value of the wrong kind (a date that is no calendar day, a
 * fraction, below zero, a rate above 100 % but an ÖTV rate, which list (II) puts up to 220 %) and
 * for an other tax under a built-in or a withholding code (the program's own setup).
 */
const calculateDocument = (
  input: DocumentInput,
  { texts }: CalculateOptions = {}
): DocumentResult => {
  if (typeof input !== "object" || input === null) {
    throw new TypeError(`${CALLER}: expected a document`);
  }
  if (!Array.isArray(input.lines)) {
    throw new TypeError(`${CALLER}: lines must be a list`);
  }
  if (!isDay(input.date)) {
    throw new TypeError(
      `${CALLER}: date must be a calendar day "YYYY-MM-DD", received ${typeof input.date === "string" ? JSON.stringify(input.date) : typeof input.date}`
    );
  }
  const vatRounding: VatRounding = input.vatRounding ?? "line";
  if (vatRounding !== "line" && vatRounding !== "rateTotal") {
    throw new RangeError(
      `${CALLER}: vatRounding must be "line" or "rateTotal"`
    );
  }
  const words = mergeTaxTexts(texts).issues;
  const issues: TaxIssue[] = [];
  const issue: ReportIssue = (code, line, field) => {
    issues.push({ code, line, field, message: words[code] });
  };

  const currency = input.currency ?? BASE_CURRENCY;
  const minorDigits = digitsOf(currency, issue);
  const pricesIncludeVat = input.pricesIncludeVat === true;
  // Every place of the list is read: a hole is a line that is not there, a caller's error.
  const working = Array.from(input.lines, (line, index) =>
    prepareLine(line, index, minorDigits, input.date, issue)
  );

  // Rule 3: the document discount over the lines' nets, the kuruş difference to the largest
  // line as far as its net goes (`spread`).
  const netTotal = sum(working.map((line) => line.net));
  const discountInput = input.documentDiscount ?? null;
  let documentDiscount = 0;
  if (discountInput !== null) {
    documentDiscount =
      "rate" in discountInput
        ? percentOf(
            asKurus(netTotal),
            percentage(
              CALLER,
              "documentDiscount.rate",
              discountInput.rate
            ) as Pct2
          )
        : integer(CALLER, "documentDiscount.amount", discountInput.amount);
    if (documentDiscount > netTotal) {
      issue("DOCUMENT_DISCOUNT_TOO_LARGE", null, "documentDiscount");
      documentDiscount = netTotal;
    }
    if (documentDiscount > 0) {
      const shares = spread(
        documentDiscount,
        working.map((line) => line.net)
      );
      working.forEach((line, n) => {
        line.allocated = shares[n] as number;
      });
    }
  }

  for (const line of working) split(line, pricesIncludeVat, minorDigits, issue);
  if (vatRounding === "rateTotal")
    adjustPerRate(working, pricesIncludeVat, issue);
  const lines = working.map((line) => finish(line, pricesIncludeVat));

  const total = (pick: (line: DocumentLineResult) => number): Kurus =>
    sum(lines.map(pick)) as Kurus;
  const lineTotal = total((line) => line.gross);
  const lineDiscountTotal = total((line) => line.lineDiscount);
  const base = total((line) => line.base);
  const otvTotal = total((line) => line.otv);
  const otherTaxTotal = total((line) => line.otherTax);
  const vatTotal = total((line) => line.vat);
  const withholdingTotal = total((line) => line.withholding);
  const stopajTotal = total((line) => line.stopaj);
  const grandTotal = asKurus(base + otvTotal + otherTaxTotal + vatTotal);
  const payable = asKurus(grandTotal - withholdingTotal - stopajTotal);

  // Rule 12: a foreign-currency document shows its totals in lira at its fixed rate: each
  // component converted once, the totals added up from them so the lira amounts balance.
  let inBase: BaseTotals | null = null;
  if (
    currency !== BASE_CURRENCY &&
    issues.every((x) => x.code !== "CURRENCY_UNKNOWN")
  ) {
    const rate = input.rate ?? null;
    if (rate === null) {
      issue("RATE_REQUIRED", null, "rate");
    } else {
      integer(CALLER, "rate", rate, 1);
      const lira = (amount: Kurus): Kurus =>
        toBase(amount, rate, { minorDigits });
      const parts = {
        base: lira(base),
        otvTotal: lira(otvTotal),
        otherTaxTotal: lira(otherTaxTotal),
        vatTotal: lira(vatTotal),
        withholdingTotal: lira(withholdingTotal),
        stopajTotal: lira(stopajTotal),
      };
      const liraGrand =
        parts.base + parts.otvTotal + parts.otherTaxTotal + parts.vatTotal;
      inBase = {
        rate,
        ...parts,
        grandTotal: asKurus(liraGrand),
        payable: asKurus(
          liraGrand - parts.withholdingTotal - parts.stopajTotal
        ),
      };
    }
  }

  return {
    currency,
    minorDigits,
    pricesIncludeVat,
    vatRounding,
    lines,
    taxes: breakdown(lines, working),
    lineTotal,
    lineDiscountTotal,
    documentDiscount: asKurus(documentDiscount),
    discountTotal: asKurus(lineDiscountTotal + documentDiscount),
    base,
    otvTotal,
    otherTaxTotal,
    vatTotal,
    withholdingTotal,
    stopajTotal,
    grandTotal,
    payable,
    inBase,
    issues,
  };
};

export type { CalculateOptions };
export default calculateDocument;
