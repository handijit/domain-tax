import type { TaxScope } from "../types";

/**
 * The package's own scopes of a tax rule (`vergi_kurali.kapsam`): the invoice, the freelance
 * receipt, the expense voucher and the producer receipt (müstahsil makbuzu). A sector package
 * may use a key of its own (`isTaxScope`).
 */
const TAX_SCOPES: readonly TaxScope[] = Object.freeze([
  "fatura",
  "smm",
  "gider_pusulasi",
  "mustahsil",
]);

export default TAX_SCOPES;
