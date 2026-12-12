import { asPct2 } from "@handijitcom/decimal";
import type { CalendarDate } from "@handijitcom/tr-codes";

import type { DatedRate, VatTier } from "../types";

const rate = (
  code: VatTier,
  value: number,
  validFrom: CalendarDate,
  validTo: CalendarDate | null,
  source: string
): DatedRate<VatTier> =>
  Object.freeze({ code, rate: asPct2(value), validFrom, validTo, source });

/**
 * The three VAT rates of the decision on VAT rates (2007/13033, article 1/1): (a) the general
 * rate, (b) the goods and services of list (I), (c) those of list (II). In force from the day
 * after its publication (article 4: 31.12.2007); decision 7346 raised (a) from %18 to %20 and (c)
 * from %8 to %10 from the third day after its publication (article 3: 10.07.2023). Which list a
 * good is on is not here: that is the product's VAT rate, which the user keeps.
 */
const VAT_RATES: readonly DatedRate<VatTier>[] = Object.freeze([
  rate("general", 1800, "2007-12-31", "2023-07-09", "bkk-2007-13033"),
  rate("general", 2000, "2023-07-10", null, "cbk-7346"),
  rate("reduced_list_1", 100, "2007-12-31", null, "bkk-2007-13033"),
  rate("reduced_list_2", 800, "2007-12-31", "2023-07-09", "bkk-2007-13033"),
  rate("reduced_list_2", 1000, "2023-07-10", null, "cbk-7346"),
]);

export default VAT_RATES;
