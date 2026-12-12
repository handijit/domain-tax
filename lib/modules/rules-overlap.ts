import type { TaxRule } from "../types";

/** Whether two rules (of the same scope and condition) share a day. */
const rulesOverlap = (
  a: Pick<TaxRule, "validFrom" | "validTo">,
  b: Pick<TaxRule, "validFrom" | "validTo">
): boolean =>
  (a.validTo === null || b.validFrom <= a.validTo) &&
  (b.validTo === null || a.validFrom <= b.validTo);

export default rulesOverlap;
