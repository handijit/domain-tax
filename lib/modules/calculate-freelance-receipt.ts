import { asKurus, mulDiv, percentOf } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";

import { fraction, PCT_WHOLE, percentage } from "../helpers/checks.helper";
import {
  givenAmount,
  greatestDivisor,
  solveGross,
} from "../helpers/solve-gross.helper";
import type { FreelanceReceipt, FreelanceReceiptInput } from "../types";

/**
 * A freelance receipt (serbest meslek makbuzu, rule 10): `stopaj = brüt × stopaj oranı`,
 * `KDV = brüt × KDV oranı`, `tevkifat = KDV × pay ÷ payda`, `net tahsil = brüt − stopaj + KDV −
 * tevkifat`. From the net it finds the gross (`brüt = net ÷ (1 − s + k × (1 − t))`) and checks it
 * forward, so the receipt printed from the gross gives the net asked for; `difference` says by
 * how many kuruş it does not, when no gross does.
 */
const calculateFreelanceReceipt = (
  input: FreelanceReceiptInput
): FreelanceReceipt => {
  const caller = "calculateFreelanceReceipt";
  const given = givenAmount(caller, input);
  const stopajRate = percentage(caller, "stopajRate", input.stopajRate);
  const vatRate = percentage(caller, "vatRate", input.vatRate);
  const share =
    input.withholding === undefined || input.withholding === null
      ? { numerator: 0, denominator: 1 }
      : fraction(
          caller,
          "withholding",
          input.withholding.numerator,
          input.withholding.denominator
        );

  const parts = (gross: number) => {
    const stopaj = percentOf(asKurus(gross), stopajRate as Pct2);
    const vat = percentOf(asKurus(gross), vatRate as Pct2);
    const withholding = mulDiv(vat, share.numerator, share.denominator);
    return {
      stopaj,
      vat,
      withholding,
      net: gross - stopaj + vat - withholding,
    };
  };

  let gross = given.amount;
  let difference = 0;
  if (given.kind === "net") {
    // The share in lowest terms: a shorter period. Three rounded shares: stopaj, VAT, withheld.
    const common = BigInt(greatestDivisor(share.numerator, share.denominator));
    const numerator = BigInt(share.numerator) / common;
    const denominator = BigInt(share.denominator) / common;
    const whole = BigInt(PCT_WHOLE) * denominator;
    const per =
      whole -
      BigInt(stopajRate) * denominator +
      BigInt(vatRate) * (denominator - numerator);
    ({ gross, difference } = solveGross(
      caller,
      given.amount,
      whole,
      per,
      3,
      (candidate) => parts(candidate).net
    ));
  }
  const { stopaj, vat, withholding, net } = parts(gross);
  return {
    gross: asKurus(gross),
    stopaj: asKurus(stopaj),
    vat: asKurus(vat),
    withholding: asKurus(withholding),
    net: asKurus(net),
    difference: asKurus(difference),
  };
};

export default calculateFreelanceReceipt;
