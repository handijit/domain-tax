import { DatabaseSync } from "node:sqlite";

import {
  migrateDataTables,
  migrateModule,
  moduleSchemaVersion,
} from "@handijitcom/data/sqlite";
import { describe, expect, test } from "vitest";

import { TAX_MODULE, TAX_SCHEMA_VERSION, TAX_TABLES } from "../../lib/sqlite";

describe("TAX_MODULE", () => {
  test("should declare the module an engine's migration chain takes, frozen", () => {
    expect(TAX_MODULE.name).toBe("tax");
    expect(TAX_MODULE.layer).toBe("domain");
    expect(TAX_MODULE.after).toEqual([]);
    expect(TAX_MODULE.tables).toEqual(Object.values(TAX_TABLES));
    expect(TAX_MODULE.steps).toHaveLength(TAX_SCHEMA_VERSION);
    expect(TAX_MODULE.tables.every((table) => table.prefix === "tax_")).toBe(
      true
    );
    for (const part of [TAX_MODULE, TAX_MODULE.tables, TAX_MODULE.after])
      expect(Object.isFrozen(part)).toBe(true);
  });

  test("should bring a new file to the package's version with its steps", () => {
    const db = new DatabaseSync(":memory:");
    migrateDataTables(db);
    expect(
      migrateModule(db, { name: TAX_MODULE.name, steps: TAX_MODULE.steps })
    ).toEqual({ from: 0, to: TAX_SCHEMA_VERSION });
    expect(moduleSchemaVersion(db, "tax")).toBe(TAX_SCHEMA_VERSION);
    db.close();
  });
});
