import type { Pct2 } from "@handijitcom/decimal";
import { isInForce } from "@handijitcom/tr-codes";
import type { CalendarDate } from "@handijitcom/tr-codes";

import type { VatTier } from "../types";
import VAT_RATES from "./vat-rates";
import VAT_TIERS from "./vat-tiers";

/**
 * A tier's VAT rate on a day, or null before the first rate the table holds (31.12.2007). A day
 * after `RATES_CHECKED_ON` gets the rate in force then: a later change comes with a new version.
 */
const vatRateOn = (tier: VatTier, date: CalendarDate): Pct2 | null => {
  if (!VAT_TIERS.includes(tier)) {
    throw new RangeError(`vatRateOn: unknown VAT tier ${JSON.stringify(tier)}`);
  }
  return (
    VAT_RATES.find((row) => row.code === tier && isInForce(row, date))?.rate ??
    null
  );
};

export default vatRateOn;
