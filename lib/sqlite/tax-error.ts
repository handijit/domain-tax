import { ServiceError } from "@handijitcom/data";
import type { FieldIssue } from "@handijitcom/data";

/** Why the service refused a write. */
type TaxErrorCode = "INVALID" | "OVERLAP" | "NOT_FOUND";

/**
 * A refusal of the service, with a sentence for the user (Turkish) and the fields it is about.
 * Plain data across a bridge (`@handijitcom/data`'s `ServiceError`); the store's own refusals
 * (`VERSION_CONFLICT`, `DELETED`) come through as data's `DataError`.
 */
class TaxError extends ServiceError<TaxErrorCode> {
  constructor(
    message: string,
    code: TaxErrorCode,
    fields: readonly FieldIssue[] = []
  ) {
    super(message, code, { fields });
    this.name = "TaxError";
  }
}

export type { TaxErrorCode };
export default TaxError;
