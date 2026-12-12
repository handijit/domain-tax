import { DatabaseSync } from "node:sqlite";

import {
  createTableRegistry,
  DATA_TABLES,
  SchemaTooNewError,
} from "@handijitcom/data";
import { migrateDataTables } from "@handijitcom/data/sqlite";
import { describe, expect, test } from "vitest";

import {
  migrateTaxSchema,
  TAX_SCHEMA_V1_SQL,
  TAX_SCHEMA_VERSION,
  TAX_TABLES,
  taxSchemaVersion,
} from "../../lib/sqlite";

const fresh = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  migrateDataTables(db);
  return db;
};

describe("migrateTaxSchema", () => {
  test("should make the tables once, then change nothing", () => {
    const db = fresh();
    expect(taxSchemaVersion(db)).toBe(0);
    expect(migrateTaxSchema(db)).toEqual({
      from: 0,
      to: TAX_SCHEMA_VERSION,
    });
    expect(TAX_SCHEMA_VERSION).toBe(1);
    expect(migrateTaxSchema(db)).toEqual({ from: 1, to: 1 });
    expect(taxSchemaVersion(db)).toBe(1);
    expect(TAX_SCHEMA_V1_SQL).toContain("CREATE TABLE tax_rule (");
    expect(
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type IN ('table', 'index') AND name LIKE 'tax%' ORDER BY name"
        )
        .all()
        .map((row) => row.name)
    ).toEqual([
      "tax_code_map",
      "tax_code_map_key_idx",
      "tax_rule",
      "tax_rule_scope_idx",
      "tax_schema",
    ]);
  });

  test("should take a sector package's scope key and refuse what is not one, a share or deductions that are wrong", () => {
    const db = fresh();
    migrateTaxSchema(db);
    let n = 0;
    const insert = (values: {
      scope?: string;
      deductions?: string;
      share?: [number | null, number | null];
    }) => {
      n += 1;
      const [numerator, denominator] = values.share ?? [null, null];
      db.prepare(
        `INSERT INTO tax_rule (id, created_at, updated_at, scope, name, valid_from, deductions_json, withholding_code, withholding_numerator, withholding_denominator)
         VALUES (?, 'x', 'x', ?, 'n', '2026-01-01', ?, '601', ?, ?)`
      ).run(
        `0193a3c4-7e21-7a3b-9c4d-${String(n).padStart(12, "0")}`,
        values.scope ?? "fatura",
        values.deductions ?? "[]",
        numerator,
        denominator
      );
    };
    insert({ scope: "kooperatif_mustahsil" });
    insert({ scope: "a".repeat(40) });
    insert({ share: [3, 10] });
    insert({ deductions: '[{"code":null,"name":"Bağ-Kur","rate":100}]' });
    for (const scope of ["Fatura", "9a", "a-b", "", "a".repeat(41)]) {
      expect(() => insert({ scope }), scope).toThrow(/CHECK/);
    }
    expect(() => insert({ deductions: "{}" })).toThrow(/CHECK/);
    expect(() => insert({ deductions: "[" })).toThrow();
    expect(() => insert({ share: [3, null] })).toThrow(/CHECK/);
    expect(() => insert({ share: [11, 10] })).toThrow(/CHECK/);
    expect(() => insert({ share: [3, 0] })).toThrow(/CHECK/);
    expect(() => insert({ share: [-1, 10] })).toThrow(/CHECK/);
  });

  test("should run inside the host's transaction helper when given one", () => {
    const db = fresh();
    let calls = 0;
    const result = migrateTaxSchema(db, {
      transaction: <T>(work: () => T): T => {
        calls += 1;
        db.exec("BEGIN");
        try {
          const value = work();
          db.exec("COMMIT");
          return value;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
    });
    expect(result).toEqual({ from: 0, to: 1 });
    expect(calls).toBe(1);
  });

  test("should refuse a file a newer package wrote", () => {
    const db = fresh();
    migrateTaxSchema(db);
    db.exec("UPDATE tax_schema SET version = 2");
    expect(() => migrateTaxSchema(db)).toThrow(SchemaTooNewError);
  });
});

describe("TAX_TABLES", () => {
  test("should declare the columns the SQL makes, and register after data's tables", () => {
    const db = fresh();
    migrateTaxSchema(db);
    const columns = (table: string): string[] =>
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[])
        .map((column) => column.name)
        .sort();
    for (const table of [TAX_TABLES.rule, TAX_TABLES.codeMap]) {
      const declared = [
        "id",
        "version",
        "created_at",
        "updated_at",
        "deleted_at",
        "search",
        ...Object.keys(table.columns),
      ].sort();
      expect(columns(table.name), table.name).toEqual(declared);
    }
    expect(TAX_TABLES.rule.search).toEqual([
      "name",
      "condition",
      "withholding_code",
    ]);
    expect(TAX_TABLES.schema.name).toBe("tax_schema");
    expect(Object.isFrozen(TAX_TABLES)).toBe(true);
    const registry = createTableRegistry(
      ...Object.values(DATA_TABLES),
      ...Object.values(TAX_TABLES)
    );
    expect(registry.get("tax_code_map").class).toBe("main");
    expect(registry.problems()).toEqual([]);
  });
});
