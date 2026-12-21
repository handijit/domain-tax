import { asKurus, mulDiv, percentOf, sum } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";

import TAX_TYPE_CODES from "../modules/tax-type-codes";
import type { DocumentLineResult, TaxBreakdownRow } from "../types";
import type { Working } from "./document-line.helper";
import { vatBaseOf } from "./document-split.helper";

/** The withheld VAT and the stopaj of a line, and its result. */
const finish = (
  line: Working,
  pricesIncludeVat: boolean
): DocumentLineResult => {
  const withholding =
    line.share === null
      ? 0
      : mulDiv(line.vat, line.share.numerator, line.share.denominator);
  const stopaj =
    line.stopajRate === null
      ? 0
      : percentOf(asKurus(line.base), line.stopajRate as Pct2);
  const otherTax = sum(line.otherAmounts);
  const total = line.base + line.otv + otherTax + line.vat;
  return {
    index: line.index,
    gross: asKurus(line.gross),
    lineDiscount: asKurus(line.gross - line.net),
    net: asKurus(line.net),
    allocatedDiscount: asKurus(line.allocated),
    base: asKurus(line.base),
    otv: asKurus(line.otv),
    otherTaxes: line.others.map((tax, n) => ({
      code: tax.code,
      rate: tax.rate as Pct2 | null,
      inVatBase: tax.inVatBase,
      base: asKurus(line.base),
      amount: asKurus(line.otherAmounts[n] as number),
    })),
    otherTax: asKurus(otherTax),
    vatBase: asKurus(vatBaseOf(line, pricesIncludeVat)),
    ...(line.specialBase === null
      ? {}
      : {
          outsideVatBase: asKurus(line.net - line.allocated - line.taxedPart),
        }),
    vatRate: line.vatRate as Pct2,
    vat: asKurus(line.vat),
    vatAdjustment: asKurus(line.adjustment),
    exemptionCode: line.exemptionCode,
    withholdingCode: line.withholdingCode,
    withholdingNumerator: line.share?.numerator ?? null,
    withholdingDenominator: line.share?.denominator ?? null,
    withholding: asKurus(withholding),
    stopajRate: line.stopajRate as Pct2 | null,
    stopaj: asKurus(stopaj),
    total: asKurus(total),
    payable: asKurus(total - withholding - stopaj),
  };
};

/** Adds a line's share to the breakdown row with the same key. */
const addTo = (
  rows: Map<string, TaxBreakdownRow>,
  key: string,
  row: TaxBreakdownRow
): void => {
  const found = rows.get(key);
  rows.set(
    key,
    found === undefined
      ? row
      : {
          ...found,
          base: asKurus(found.base + row.base),
          amount: asKurus(found.amount + row.amount),
          adjustment: asKurus(found.adjustment + row.adjustment),
          ...(found.outsideVatBase === undefined
            ? {}
            : {
                outsideVatBase: asKurus(
                  found.outsideVatBase + (row.outsideVatBase as number)
                ),
              }),
        }
  );
};

/** A number as fixed-width text, so breakdown keys sort by their numbers. */
const pad = (value: number): string => String(value).padStart(16, "0");

/**
 * The tax breakdown (`belge_vergisi`): VAT by rate and exemption code (a special base's lines in
 * a row of their own by rate and special base code), ÖTV by code and rate,
 * other taxes by code and rate, withholding by code and share, stopaj by code and rate. In that
 * order of kinds, each kind by its key (code, then the numbers).
 */
const breakdown = (
  lines: readonly DocumentLineResult[],
  inputs: readonly Working[]
): TaxBreakdownRow[] => {
  const rows = new Map<string, TaxBreakdownRow>();
  const empty = {
    rate: null,
    numerator: null,
    denominator: null,
    exemptionCode: null,
    adjustment: asKurus(0),
  };
  lines.forEach((line, n) => {
    const working = inputs[n] as Working;
    const outside = line.outsideVatBase;
    const exemption =
      line.vatRate === 0 || outside !== undefined ? line.exemptionCode : null;
    const special = outside === undefined ? "" : "|ozel_matrah";
    addTo(rows, `1|${pad(line.vatRate)}|${exemption ?? ""}${special}`, {
      ...empty,
      type: "kdv",
      code: TAX_TYPE_CODES.vat,
      rate: line.vatRate,
      exemptionCode: exemption,
      base: line.vatBase,
      amount: line.vat,
      adjustment: line.vatAdjustment,
      ...(outside === undefined ? {} : { outsideVatBase: outside }),
    });
    const otv = working.otvInput;
    if (otv !== null) {
      const code = working.otvCode;
      const rate = otv.kind === "percent" ? otv.rate : null;
      addTo(rows, `2|${code ?? ""}|${rate === null ? "maktu" : pad(rate)}`, {
        ...empty,
        type: "otv",
        code,
        rate,
        base: line.base,
        amount: line.otv,
      });
    }
    for (const tax of line.otherTaxes) {
      addTo(
        rows,
        `3|${tax.code}|${tax.rate === null ? "maktu" : pad(tax.rate)}`,
        {
          ...empty,
          type: "diger",
          code: tax.code,
          rate: tax.rate,
          base: tax.base,
          amount: tax.amount,
        }
      );
    }
    const numerator = line.withholdingNumerator;
    if (numerator !== null) {
      const denominator = line.withholdingDenominator as number;
      addTo(
        rows,
        `4|${line.withholdingCode ?? ""}|${pad(numerator)}/${pad(denominator)}`,
        {
          ...empty,
          type: "tevkifat",
          code: line.withholdingCode,
          numerator,
          denominator,
          base: line.vat,
          amount: line.withholding,
        }
      );
    }
    if (line.stopajRate !== null) {
      const code = working.stopajCode;
      addTo(rows, `5|${code}|${pad(line.stopajRate)}`, {
        ...empty,
        type: "stopaj",
        code,
        rate: line.stopajRate,
        base: line.base,
        amount: line.stopaj,
      });
    }
  });
  return [...rows.keys()].sort().map((key) => rows.get(key) as TaxBreakdownRow);
};

export { breakdown, finish };
