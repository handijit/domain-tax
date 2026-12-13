import {
  COMMON_COLUMNS_SQL,
  liveUniqueIndexSql,
  SEARCH_COLUMN_SQL,
} from "@handijitcom/data/sqlite";

import TAX_TABLES from "./tax-tables";

const PCT = (column: string): string =>
  `${column} INTEGER CHECK (${column} IS NULL OR ${column} BETWEEN 0 AND 10000)`;

/**
 * Version 1 of the module's tables (data contract §1, declared in `TAX_TABLES`). Both are main
 * tables with the common columns: a UUIDv7 `id`, `version`, ISO 8601 `created_at` and
 * `updated_at`, and `deleted_at`.
 *
 * - `tax_rule` (`vergi_kurali`): rates are `Pct2` (%20 is 2000). `scope` is a key, a lower-case
 *   letter then letters, digits or `_`, at most 40 characters: the package's scopes and a sector
 *   package's own. A withholding code is GİB's (`601`…) with the share the rule's documents carry
 *   in `withholding_numerator` and `withholding_denominator`, both or neither (the code list's
 *   share). `deductions_json` is a JSON array of `{ code, name, rate }` (rate `Pct2`), the
 *   deductions besides the stopaj. The span is two calendar days, the end open while in force;
 *   overlaps are refused by the service.
 * - `tax_code_map` (`kod_esleme`): unique among live maps by its folded key (`map_key`), never
 *   `COLLATE NOCASE`.
 */
const TAX_SCHEMA_V1_SQL = `
CREATE TABLE tax_rule (
  ${COMMON_COLUMNS_SQL},
  scope TEXT NOT NULL CHECK (length(scope) BETWEEN 1 AND 40 AND scope GLOB '[a-z]*' AND scope NOT GLOB '*[^a-z0-9_]*'),
  condition TEXT NOT NULL DEFAULT '',
  condition_key TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  ${PCT("vat_rate")},
  ${PCT("stopaj_rate")},
  withholding_code TEXT,
  withholding_numerator INTEGER CHECK (withholding_numerator IS NULL OR withholding_numerator >= 0),
  withholding_denominator INTEGER CHECK (withholding_denominator IS NULL OR withholding_denominator >= 1),
  deductions_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(deductions_json) AND json_type(deductions_json) = 'array'),
  valid_from TEXT NOT NULL CHECK (length(valid_from) = 10),
  valid_to TEXT CHECK (valid_to IS NULL OR (length(valid_to) = 10 AND valid_to >= valid_from)),
  note TEXT,
  ${SEARCH_COLUMN_SQL},
  CHECK ((withholding_numerator IS NULL) = (withholding_denominator IS NULL)),
  CHECK (withholding_numerator IS NULL OR withholding_numerator <= withholding_denominator)
);
CREATE INDEX tax_rule_scope_idx ON tax_rule (scope, condition_key, valid_from)
  WHERE deleted_at IS NULL;

CREATE TABLE tax_code_map (
  ${COMMON_COLUMNS_SQL},
  source_system TEXT NOT NULL,
  code_type TEXT NOT NULL,
  source_code TEXT NOT NULL,
  map_key TEXT NOT NULL,
  target_code TEXT NOT NULL,
  note TEXT,
  ${SEARCH_COLUMN_SQL}
);
${liveUniqueIndexSql("tax_code_map_key_idx", "tax_code_map", ["map_key"])};
`;

/** The steps, in order: step `n` takes the tables from version `n - 1` to `n`. */
const TAX_SCHEMA_STEPS: readonly string[] = [TAX_SCHEMA_V1_SQL];

/** The version this package's service expects. */
const TAX_SCHEMA_VERSION = TAX_SCHEMA_STEPS.length;

/**
 * The module as an engine's migration chain takes it (`@handijitcom/engine-kit`'s
 * `defineEngineModule`, ORTAK §8): every engine declares it from here, so its name, layer, tables
 * and steps never drift between engines. It references no other module's tables (`after` is
 * empty).
 */
const TAX_MODULE = Object.freeze({
  name: "tax",
  layer: "domain",
  tables: Object.freeze(Object.values(TAX_TABLES)),
  steps: TAX_SCHEMA_STEPS,
  after: Object.freeze([]),
} as const);

export { TAX_MODULE, TAX_SCHEMA_STEPS, TAX_SCHEMA_V1_SQL, TAX_SCHEMA_VERSION };
