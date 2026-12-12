import type { VatTier } from "../types";

/** The VAT tiers of the decision on VAT rates (2007/13033, article 1/1), in its order. */
const VAT_TIERS: readonly VatTier[] = Object.freeze([
  "general",
  "reduced_list_1",
  "reduced_list_2",
]);

export default VAT_TIERS;
