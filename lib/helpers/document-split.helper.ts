import {
  allocate,
  asKurus,
  lineAmount,
  mulDiv,
  percentOf,
  sum,
} from "@handijitcom/decimal";
import type { Pct2, Price4, Qty4 } from "@handijitcom/decimal";

import vatOfGross from "../modules/vat-of-gross";
import type { OtvInput } from "../types";
import { PCT_WHOLE } from "./checks.helper";
import type { OtherTax, ReportIssue, Working } from "./document-line.helper";

/**
 * Rule 3: the document discount over the lines' nets, each share rounded down and the kuruş
 * difference to the largest line (`allocate`'s `largestShare`), but never past a line's own net:
 * what the largest line cannot take goes to the other lines in turn, the largest first (the
 * first of equals), each as far as its net goes. The discount is at most the nets' total, so it
 * always fits and no line's base goes below zero.
 */
const spread = (total: number, nets: readonly number[]): number[] => {
  const shares = allocate(total, nets, "largestShare");
  let excess = 0;
  shares.forEach((share, n) => {
    const room = nets[n] as number;
    excess += Math.max(0, share - room);
    shares[n] = Math.min(share, room);
  });
  const order = nets
    .map((_, n) => n)
    .sort((a, b) => (nets[b] as number) - (nets[a] as number) || a - b);
  for (const n of order) {
    const take = Math.min((nets[n] as number) - (shares[n] as number), excess);
    shares[n] = (shares[n] as number) + take;
    excess -= take;
  }
  return shares;
};

/** Rule 5, maktu: `miktar × değer`, rounded once. */
const fixedOtv = (
  line: Working,
  otv: Extract<OtvInput, { kind: "fixed" }>,
  minorDigits: number
): number =>
  lineAmount(line.quantity as Qty4, otv.perUnit, {
    minorDigits,
  });

/** An other tax's amount on a base: a share of it, or the quantity times the amount. */
const otherAmount = (
  line: Working,
  tax: OtherTax,
  base: number,
  minorDigits: number
): number =>
  tax.rate === null
    ? lineAmount(line.quantity as Qty4, tax.perUnit as Price4, {
        minorDigits,
      })
    : percentOf(asKurus(base), tax.rate as Pct2);

/** Σ of the other taxes in the VAT base. */
const inVatBaseTotal = (line: Working): number =>
  sum(
    line.others.map((tax, n) =>
      tax.inVatBase ? (line.otherAmounts[n] as number) : 0
    )
  );

/** The issue of a line whose base its ÖTV and other taxes in the VAT base put below zero. */
const exceeds = (line: Working, issue: ReportIssue): void => {
  const at = `lines[${String(line.index)}]`;
  if (line.others.some((tax) => tax.inVatBase))
    issue("OTHER_TAX_EXCEEDS_AMOUNT", line.index, `${at}.otherTaxes`);
  else issue("OTV_EXCEEDS_AMOUNT", line.index, `${at}.otv`);
};

/**
 * The part of a line's amount its VAT is taken on when it has a special base (KDV Kanunu madde
 * 23): the base as given (with its VAT when the prices include VAT) less the line's whole share
 * of the document discount. The matrah is the price less the bullion's value or the purchase
 * price, and a discount shown on the invoice lowers the price (madde 25/a) but not what is taken
 * out of it. A base above the line's amount is cut to it, one the discount passes to zero.
 */
const taxedPartOf = (
  line: Working,
  specialBase: number,
  pricesIncludeVat: boolean,
  issue: ReportIssue
): number => {
  const field = `lines[${String(line.index)}].specialVatBase`;
  const base = Math.min(specialBase, line.net);
  const part = pricesIncludeVat
    ? base + percentOf(asKurus(base), line.vatRate as Pct2)
    : base;
  if (specialBase > line.net || part > line.net)
    issue("SPECIAL_BASE_TOO_LARGE", line.index, field);
  const left = Math.min(part, line.net) - line.allocated;
  if (left < 0) issue("SPECIAL_BASE_DISCOUNT_TOO_LARGE", line.index, field);
  return Math.max(left, 0);
};

/** What a line's VAT is taken on, without VAT: its special base, or rule 5's base. */
const vatBaseOf = (line: Working, pricesIncludeVat: boolean): number =>
  line.specialBase === null
    ? line.base + line.otv + inVatBaseTotal(line)
    : line.taxedPart - (pricesIncludeVat ? line.vat : 0);

/**
 * Rules 4 to 7 in their fixed order: a line's base, ÖTV, other taxes and VAT from what is left
 * after the discounts. ÖTV and the other taxes are taken on the base; VAT on the base, the ÖTV and
 * the other taxes in the VAT base, or on the special base alone.
 */
const split = (
  line: Working,
  pricesIncludeVat: boolean,
  minorDigits: number,
  issue: ReportIssue
): void => {
  const amount = line.net - line.allocated;
  const otv = line.otvInput;
  if (line.specialBase !== null)
    line.taxedPart = taxedPartOf(
      line,
      line.specialBase,
      pricesIncludeVat,
      issue
    );
  if (!pricesIncludeVat) {
    line.base = amount;
    line.otv =
      otv === null
        ? 0
        : otv.kind === "percent"
          ? percentOf(asKurus(amount), otv.rate)
          : fixedOtv(line, otv, minorDigits);
    line.otherAmounts = line.others.map((tax) =>
      otherAmount(line, tax, amount, minorDigits)
    );
    line.vat = percentOf(
      asKurus(vatBaseOf(line, pricesIncludeVat)),
      line.vatRate as Pct2
    );
    return;
  }
  // Rule 7: the VAT inside the amount is rounded; the rest is the base with its ÖTV and the
  // other taxes in the VAT base. The shares of the base are worked out on the base found by
  // dividing out their rates; a percent ÖTV above 0 % takes the rounding's remainder, else the
  // base does.
  line.vat = vatOfGross(
    asKurus(line.specialBase === null ? amount : line.taxedPart),
    line.vatRate as Pct2
  );
  const inside = amount - line.vat;
  const shared = line.others.filter((tax) => tax.inVatBase);
  const fixedInside =
    (otv?.kind === "fixed" ? fixedOtv(line, otv, minorDigits) : 0) +
    sum(
      shared.map((tax) =>
        tax.rate === null ? otherAmount(line, tax, 0, minorDigits) : 0
      )
    );
  const rateInside =
    (otv?.kind === "percent" ? otv.rate : 0) +
    sum(shared.map((tax) => tax.rate ?? 0));
  const provisional = mulDiv(
    inside - fixedInside,
    PCT_WHOLE,
    PCT_WHOLE + rateInside
  );
  const inVat = line.others.map((tax) =>
    tax.inVatBase ? otherAmount(line, tax, provisional, minorDigits) : 0
  );
  const inVatTotal = sum(inVat);
  // A percent ÖTV takes the remainder, but never below zero: the other taxes in the VAT base, each
  // rounded up, can leave less than nothing for a small ÖTV (0,60 TL at %20 with ÖTV 0 % and a
  // 1 % tax in the VAT base: 1 kuruş of tax on 50 of base leaves −1 of ÖTV); the base gives it.
  // A 0 % ÖTV is no tax, so a remainder above zero (0,31 TL at %20 with two 1 % taxes in the VAT
  // base, each round(0,25) = 0, leaves 1) is the base's too.
  line.otv =
    otv === null
      ? 0
      : otv.kind === "fixed"
        ? fixedOtv(line, otv, minorDigits)
        : otv.rate === 0
          ? 0
          : Math.max(inside - provisional - inVatTotal, 0);
  line.base = inside - line.otv - inVatTotal;
  line.otherAmounts = line.others.map((tax, n) =>
    tax.inVatBase
      ? (inVat[n] as number)
      : otherAmount(line, tax, line.base, minorDigits)
  );
  if (line.base < 0) exceeds(line, issue);
};

export { exceeds, spread, split, vatBaseOf };
