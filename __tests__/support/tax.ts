// An in-memory company file with the data contract's tables and this module's, and the service
// over it, on a clock that moves a second per write so every instant is known.
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import type { DataContext } from "@handijitcom/data/sqlite";

import { createTaxService, migrateTaxSchema } from "../../lib/sqlite";
import type { TaxService, TaxServiceOptions } from "../../lib/sqlite";

const START = Date.UTC(2026, 10, 12, 9, 0, 0);

const open = (
  options?: TaxServiceOptions
): { db: DatabaseSync; context: DataContext; tax: TaxService } => {
  const db = new DatabaseSync(":memory:");
  migrateDataTables(db);
  migrateTaxSchema(db);
  let clock = START;
  const context = createDataContext(db, { now: () => (clock += 1000) });
  return { db, context, tax: createTaxService(context, options) };
};

export { open };
