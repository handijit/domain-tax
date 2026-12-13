// The SQLite entry: the module's tables (`tax_rule`, `tax_code_map`), their migration and the
// service over `@handijitcom/data`'s store. It runs where the company file is open (the data
// process, or Node in a test) and reaches the pure entry by its published name. This list IS the
// entry's public contract.
import createTaxService from "./sqlite/create-tax-service";
import type {
  CodeMapInput,
  CodeMapRecord,
  TaxRuleInput,
  TaxRuleRecord,
  TaxService,
  TaxServiceOptions,
} from "./sqlite/create-tax-service";
import migrateTaxSchema from "./sqlite/migrate-tax-schema";
import type { MigrateTaxOptions } from "./sqlite/migrate-tax-schema";
import TaxError from "./sqlite/tax-error";
import type { TaxErrorCode } from "./sqlite/tax-error";
import {
  TAX_MODULE,
  TAX_SCHEMA_V1_SQL,
  TAX_SCHEMA_VERSION,
} from "./sqlite/tax-schema";
import taxSchemaVersion from "./sqlite/tax-schema-version";
import TAX_TABLES from "./sqlite/tax-tables";

export {
  TAX_MODULE,
  createTaxService,
  migrateTaxSchema,
  TAX_SCHEMA_V1_SQL,
  TAX_SCHEMA_VERSION,
  TAX_TABLES,
  TaxError,
  taxSchemaVersion,
};
export type {
  CodeMapInput,
  CodeMapRecord,
  MigrateTaxOptions,
  TaxRuleInput,
  TaxRuleRecord,
  TaxErrorCode,
  TaxService,
  TaxServiceOptions,
};
