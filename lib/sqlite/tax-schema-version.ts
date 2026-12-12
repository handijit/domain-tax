import { moduleSchemaVersion } from "@handijitcom/data/sqlite";
import type { SqlConnection } from "@handijitcom/data/sqlite";

/** The version of the module's tables in `db` (0: none). Reads only. */
const taxSchemaVersion = (db: SqlConnection): number =>
  moduleSchemaVersion(db, "tax");

export default taxSchemaVersion;
