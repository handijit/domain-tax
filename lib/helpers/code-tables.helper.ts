import {
  COUNTRIES,
  CURRENCIES,
  INCOTERMS,
  PACKAGING_TYPES,
  PAYMENT_MEANS_CODES,
  TAX_EXEMPTION_REASONS,
  TAX_TYPES,
  TRANSPORT_MODES,
  UNIT_CODES,
  WITHHOLDINGS,
} from "@handijitcom/tr-codes";
import type { ReferenceRow } from "@handijitcom/tr-codes";

import type { CodeType } from "../types";

/** The code tables a code map can point into, by its code type. */
const CODE_TABLES: Readonly<Record<CodeType, readonly ReferenceRow[]>> =
  Object.freeze({
    unit: UNIT_CODES,
    tax_type: TAX_TYPES,
    exemption: TAX_EXEMPTION_REASONS,
    withholding: WITHHOLDINGS,
    payment_means: PAYMENT_MEANS_CODES,
    country: COUNTRIES,
    currency: CURRENCIES,
    transport_mode: TRANSPORT_MODES,
    packaging: PACKAGING_TYPES,
    incoterm: INCOTERMS,
  });

export { CODE_TABLES };
