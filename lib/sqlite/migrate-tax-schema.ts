import { migrateModule } from "@handijitcom/data/sqlite";
import type { SqlConnection, Transaction } from "@handijitcom/data/sqlite";

import { TAX_SCHEMA_STEPS } from "./tax-schema";

/** Options of `migrateTaxSchema`. */
type MigrateTaxOptions = {
  /** The host's transaction helper; default savepoints, which nest in the host's transaction. */
  transaction?: Transaction;
};

/**
 * Brings the module's tables to `TAX_SCHEMA_VERSION` with `@handijitcom/data`'s module migration
 * (`migrateModule`, version in `tax_schema`), inside one transaction. Idempotent. Call it from
 * a step of the host's migration chain after `migrateDataTables`, never on its own at start-up.
 * A database newer than this package throws data's `SchemaTooNewError` instead of being changed.
 */
const migrateTaxSchema = (
  db: SqlConnection,
  { transaction }: MigrateTaxOptions = {}
): { from: number; to: number } =>
  migrateModule(db, {
    name: "tax",
    steps: TAX_SCHEMA_STEPS,
    ...(transaction === undefined ? {} : { transaction }),
  });

export type { MigrateTaxOptions };
export default migrateTaxSchema;
