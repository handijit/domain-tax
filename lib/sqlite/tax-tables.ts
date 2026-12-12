import { defineTable, schemaTable } from "@handijitcom/data";

const PREFIX = "tax_";

// The module's tables as `@handijitcom/data`'s table registry knows them (data contract §1, §14):
// the class of each, its columns with their types and scales, and the fields folded into
// `search`. The store, the sync and the export archive read these declarations, and the tests
// check them against the tables `TAX_SCHEMA_V1_SQL` makes. GİB's code
// tables are not here: they are `@handijitcom/tr-codes`' reference tables, which no file stores.

const rule = defineTable({
  name: "tax_rule",
  prefix: PREFIX,
  class: "main",
  columns: {
    scope: { type: "text", specName: "kapsam" },
    condition: { type: "text", specName: "kosul" },
    condition_key: { type: "text" },
    name: { type: "text", specName: "ad" },
    vat_rate: {
      type: "integer",
      nullable: true,
      scale: "pct2",
      specName: "kdv_orani",
    },
    stopaj_rate: {
      type: "integer",
      nullable: true,
      scale: "pct2",
      specName: "stopaj_orani",
    },
    withholding_code: {
      type: "text",
      nullable: true,
      specName: "tevkifat_kodu",
    },
    withholding_numerator: {
      type: "integer",
      nullable: true,
      specName: "tevkifat_pay",
    },
    withholding_denominator: {
      type: "integer",
      nullable: true,
      specName: "tevkifat_payda",
    },
    // `[{ code, name, rate }]`, each rate a `Pct2` (%0,2 is 20): the deductions besides the stopaj.
    deductions_json: { type: "json", specName: "kesintiler" },
    valid_from: { type: "date", specName: "gecerlilik_baslangic" },
    valid_to: { type: "date", nullable: true, specName: "gecerlilik_bitis" },
    note: { type: "text", nullable: true, specName: "aciklama" },
  },
  search: ["name", "condition", "withholding_code"],
  description:
    "A dated tax rule: the VAT rate, stopaj rate, withholding code and share, and other deductions a kind of document takes under a condition; two live rules of one scope and condition never share a day.",
});

const codeMap = defineTable({
  name: "tax_code_map",
  prefix: PREFIX,
  class: "main",
  columns: {
    source_system: { type: "text", specName: "kaynak_sistem" },
    code_type: { type: "text", specName: "kod_turu" },
    source_code: { type: "text", specName: "kaynak_kod" },
    // The unique business key (§8.4, §11.5): the folded system, the type and the folded code.
    map_key: { type: "text", businessKey: true },
    target_code: { type: "text", specName: "hedef_kod" },
    note: { type: "text", nullable: true, specName: "aciklama" },
  },
  search: ["source_system", "source_code", "target_code"],
  description:
    "The user's code map (kod_esleme): an outside system's code of a kind tied to GİB's code in @handijitcom/tr-codes; one live map per system, kind and code.",
});

/**
 * The module's tables (data contract §1): register them with `@handijitcom/data`'s
 * `createTableRegistry` after `DATA_TABLES`. `schema` is the version table `migrateTaxSchema`
 * keeps.
 */
const TAX_TABLES = Object.freeze({
  rule,
  codeMap,
  schema: schemaTable(PREFIX),
});

export default TAX_TABLES;
