import { percentOf } from "@handijitcom/decimal";
import type { Kurus, Pct2, Price4 } from "@handijitcom/decimal";

import { integer, percentage } from "../helpers/checks.helper";

/**
 * A net amount or unit price with `rate` VAT added: `value + round(value × rate / 10⁴)`, in the
 * same scale (a shelf price from a card's net price; 9,99 TL at %18 is 11,79 TL). A result past
 * the safe integer range is a RangeError.
 */
const addVat = <T extends Kurus | Price4>(value: T, rate: Pct2): T => {
  integer("addVat", "value", value, Number.MIN_SAFE_INTEGER);
  percentage("addVat", "rate", rate);
  const result = value + percentOf(value, rate);
  // A value near the safe limit can pass it with its VAT; past it a double is no longer exact.
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(
      `addVat: the result ${String(result)} is outside the safe integer range`
    );
  }
  return result as T;
};

export default addVat;
