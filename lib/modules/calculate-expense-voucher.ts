import { asKurus, percentOf } from "@handijitcom/decimal";
import type { Kurus, Pct2 } from "@handijitcom/decimal";

import { PCT_WHOLE, percentage } from "../helpers/checks.helper";
import { givenAmount, solveGross } from "../helpers/solve-gross.helper";
import type { ExpenseVoucher, ExpenseVoucherInput } from "../types";

/**
 * An expense voucher (gider pusulası, rule 11): `stopaj = brüt × oran`, each other deduction
 * `brüt × its rate`, `net ödenecek = brüt − stopaj − diğer kesintiler`. From the net it finds the
 * gross (`brüt = net ÷ (1 − toplam kesinti oranı)`) and checks it forward, as a freelance
 * receipt does. The stopaj and the deductions together take at most 100 % of the gross, from the
 * gross as from the net (a RangeError past it, as `validateTaxRule` refuses such a rule); each is
 * rounded on its own, and none takes more than the gross has left, so the net is never below zero.
 */
const calculateExpenseVoucher = (
  input: ExpenseVoucherInput
): ExpenseVoucher => {
  const caller = "calculateExpenseVoucher";
  const given = givenAmount(caller, input);
  const stopajRate = percentage(caller, "stopajRate", input.stopajRate);
  const deductions = (input.deductions ?? []).map((deduction, n) => ({
    code: deduction.code ?? null,
    rate: percentage(
      caller,
      `deductions[${String(n)}].rate`,
      deduction.rate
    ) as Pct2,
  }));
  const rates = deductions.reduce(
    (total, { rate }) => total + rate,
    stopajRate
  );
  if (rates > PCT_WHOLE) {
    throw new RangeError(
      `${caller}: the stopaj and the deductions add up to more than the whole gross (${String(rates)} of 10000)`
    );
  }

  // `brüt − stopaj − Σ kesinti`, each share rounded on its own: the line the search follows.
  const netOf = (gross: number): number =>
    deductions.reduce(
      (rest, deduction) => rest - percentOf(asKurus(gross), deduction.rate),
      gross - percentOf(asKurus(gross), stopajRate as Pct2)
    );

  // The voucher of a gross: as `netOf`, but a deduction takes at most what the gross has left.
  // At nearly 100 % in all the roundings of a gross of a few kuruş can add up to more than it;
  // a gross found from a net never comes to that, as gross 0 is closer to any net than a gross
  // whose net is below zero.
  const parts = (gross: number) => {
    const stopaj = percentOf(asKurus(gross), stopajRate as Pct2);
    let net = gross - stopaj;
    const amounts = deductions.map((deduction) => {
      const amount = Math.min(percentOf(asKurus(gross), deduction.rate), net);
      net -= amount;
      return amount;
    });
    return { stopaj, amounts, net };
  };

  let gross = given.amount;
  let difference = 0;
  if (given.kind === "net") {
    ({ gross, difference } = solveGross(
      caller,
      given.amount,
      BigInt(PCT_WHOLE),
      BigInt(PCT_WHOLE - rates),
      1 + deductions.length,
      netOf
    ));
  }
  const { stopaj, amounts, net } = parts(gross);
  return {
    gross: asKurus(gross),
    stopaj: asKurus(stopaj),
    deductions: deductions.map((deduction, n) => ({
      ...deduction,
      amount: amounts[n] as Kurus,
    })),
    net: asKurus(net),
    difference: asKurus(difference),
  };
};

export default calculateExpenseVoucher;
