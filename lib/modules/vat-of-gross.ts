import { mulDiv } from "@handijitcom/decimal";
import type { Kurus, Pct2, Price4 } from "@handijitcom/decimal";

import { integer, PCT_WHOLE, percentage } from "../helpers/checks.helper";

/**
 * The VAT inside an amount that includes it: `round(gross × rate / (10⁴ + rate))`. A document's
 * VAT-inclusive line splits this way (rule 7): the VAT is rounded and the base is what is left,
 * so the half kuruş of a tie goes to the VAT (30,00 TL at %20 holds 5,00 TL VAT).
 */
const vatOfGross = <T extends Kurus | Price4>(gross: T, rate: Pct2): T => {
  integer("vatOfGross", "gross", gross, Number.MIN_SAFE_INTEGER);
  percentage("vatOfGross", "rate", rate);
  return mulDiv(gross, rate, PCT_WHOLE + rate) as T;
};

export default vatOfGross;
