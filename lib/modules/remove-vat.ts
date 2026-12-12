import { mulDiv } from "@handijitcom/decimal";
import type { Kurus, Pct2, Price4 } from "@handijitcom/decimal";

import { integer, PCT_WHOLE, percentage } from "../helpers/checks.helper";

/**
 * A unit price (or amount) without the VAT it includes: `round(gross × 10⁴ / (10⁴ + rate))`.
 * The net is rounded, as a card's net unit price is written back from a VAT-inclusive receipt
 * (120,00 TL at %20 is 100,00 TL). A document's totals split with `vatOfGross` instead.
 */
const removeVat = <T extends Kurus | Price4>(gross: T, rate: Pct2): T => {
  integer("removeVat", "gross", gross, Number.MIN_SAFE_INTEGER);
  percentage("removeVat", "rate", rate);
  return mulDiv(gross, PCT_WHOLE, PCT_WHOLE + rate) as T;
};

export default removeVat;
