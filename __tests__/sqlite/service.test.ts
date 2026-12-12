import { DataError, ServiceError } from "@handijitcom/data";
import { describe, expect, test } from "vitest";

import { TaxError } from "../../lib/sqlite";
import type { TaxRuleInput } from "../../lib/sqlite";
import { pct } from "../support/units";
import { open } from "../support/tax";

const smm = (extra: Partial<TaxRuleInput> = {}): TaxRuleInput => ({
  scope: "smm",
  name: "SMM",
  vatRate: pct(20),
  stopajRate: pct(20),
  withholdingCode: null,
  validFrom: "2026-01-01",
  validTo: null,
  ...extra,
});

const refusal = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("expected a refusal");
};

describe("TaxError", () => {
  test("should be a ServiceError with its code and fields, plain data across a bridge", () => {
    const error = new TaxError("Yok.", "NOT_FOUND");
    expect(error).toBeInstanceOf(ServiceError);
    expect(error).toMatchObject({
      name: "TaxError",
      code: "NOT_FOUND",
      message: "Yok.",
      fields: [],
    });
    expect(
      new TaxError("x", "INVALID", [{ field: "name", message: "x" }]).toJSON()
    ).toMatchObject({
      name: "TaxError",
      code: "INVALID",
      fields: [{ field: "name", message: "x" }],
    });
  });
});

describe("createTaxService: tax rules", () => {
  test("should save a rule as normalised, and read it back", () => {
    const { tax } = open();
    const saved = tax.createRule(
      smm({
        condition: "  Şirket ",
        name: " SMM şirket ",
        withholdingCode: " 612 ",
        note: "Not",
      })
    );
    expect(saved).toEqual({
      id: saved.id,
      version: 1,
      createdAt: "2026-11-12T09:00:02.000Z",
      updatedAt: "2026-11-12T09:00:02.000Z",
      scope: "smm",
      condition: "Şirket",
      name: "SMM şirket",
      vatRate: pct(20),
      stopajRate: pct(20),
      withholdingCode: "612",
      withholdingNumerator: null,
      withholdingDenominator: null,
      deductions: [],
      validFrom: "2026-01-01",
      validTo: null,
      note: "Not",
    });
    expect(tax.getRule(saved.id)).toEqual(saved);
    // A blank withholding code is none.
    expect(
      tax.createRule(smm({ scope: "fatura", withholdingCode: "  " }))
        .withholdingCode
    ).toBeNull();
    expect(
      (refusal(() => tax.createRule(smm({ name: 5 as never }))) as TaxError)
        .fields
    ).toEqual([{ field: "name", message: "Kurala bir ad verin." }]);
  });

  test("should refuse a wrong rule with every problem, the first as the message", () => {
    const { tax } = open();
    const error = refusal(() =>
      tax.createRule(
        smm({ name: " ", vatRate: 10_001 as never, validFrom: "2026-02-30" })
      )
    ) as TaxError;
    expect(error).toBeInstanceOf(TaxError);
    expect(error.code).toBe("INVALID");
    expect(error.message).toBe("Kurala bir ad verin.");
    expect(error.fields.map((x) => x.field)).toEqual([
      "name",
      "vatRate",
      "validFrom",
    ]);
  });

  test("should refuse a rule sharing a day with another of its scope and condition", () => {
    const { tax } = open();
    tax.createRule(smm({ condition: "Şirket", validTo: "2026-06-30" }));
    const error = refusal(() =>
      tax.createRule(smm({ condition: " ŞİRKET", validFrom: "2026-06-30" }))
    ) as TaxError;
    expect(error).toMatchObject({
      code: "OVERLAP",
      message:
        "Aynı kapsam ve koşulda bu tarihleri kapsayan başka bir kural var.",
      fields: [{ field: "validFrom" }],
    });
    // Another condition, another scope, or the next day is no clash.
    tax.createRule(smm({ condition: "Kamu", validFrom: "2026-06-30" }));
    tax.createRule(
      smm({ scope: "fatura", condition: "Şirket", validFrom: "2026-06-30" })
    );
    tax.createRule(smm({ condition: "Şirket", validFrom: "2026-07-01" }));
    expect(tax.listRules()).toHaveLength(4);
  });

  test("should change a rule under the lock, against the others but itself", () => {
    const { tax } = open();
    const first = tax.createRule(
      smm({ condition: "Şirket", validTo: "2026-06-30" })
    );
    const second = tax.createRule(
      smm({ condition: "Şirket", validFrom: "2026-07-01" })
    );
    const moved = tax.updateRule(first.id, 1, {
      validFrom: "2025-01-01",
      note: null,
    });
    expect(moved).toMatchObject({
      version: 2,
      validFrom: "2025-01-01",
      validTo: "2026-06-30",
      condition: "Şirket",
    });
    expect(
      (
        refusal(() =>
          tax.updateRule(first.id, 2, { validTo: "2026-07-01" })
        ) as TaxError
      ).code
    ).toBe("OVERLAP");
    const conflict = refusal(() => tax.updateRule(second.id, 5, { name: "x" }));
    expect(conflict).toBeInstanceOf(DataError);
    expect((conflict as DataError).code).toBe("VERSION_CONFLICT");
    expect(
      (refusal(() => tax.updateRule(second.id, 1, { name: "" })) as TaxError)
        .code
    ).toBe("INVALID");
  });

  test("should keep a field the patch leaves undefined, and clear one it sets to null", () => {
    const { tax } = open();
    const rule = tax.createRule(
      smm({
        condition: "Şirket",
        validTo: "2026-06-30",
        withholdingCode: "612",
        note: "n",
      })
    );
    const kept = tax.updateRule(rule.id, 1, {
      name: "SMM 2",
      condition: undefined,
      validTo: undefined,
      withholdingCode: undefined,
      note: undefined,
    });
    expect(kept).toMatchObject({
      name: "SMM 2",
      condition: "Şirket",
      validTo: "2026-06-30",
      withholdingCode: "612",
      note: "n",
    });
    expect(
      tax.updateRule(rule.id, 2, {
        validTo: null,
        withholdingCode: null,
        note: null,
      })
    ).toMatchObject({ validTo: null, withholdingCode: null, note: null });
  });

  test("should remove a rule under the lock; a removed or unknown rule is not found", () => {
    const { tax } = open();
    const rule = tax.createRule(smm());
    expect(tax.removeRule(rule.id, 1)).toMatchObject({
      id: rule.id,
      version: 2,
    });
    for (const run of [
      () => tax.getRule(rule.id),
      () => tax.removeRule(rule.id, 2),
      () => tax.updateRule(rule.id, 2, { name: "x" }),
      () => tax.getRule("0193a3c4-7e21-7a3b-9c4d-2f1e0b9a8c70"),
    ]) {
      expect(refusal(run)).toMatchObject({
        code: "NOT_FOUND",
        message: "Vergi kuralı bulunamadı.",
      });
    }
    expect(tax.listRules()).toEqual([]);
    // Its span is free again.
    tax.createRule(smm());
  });

  test("should list the live rules by scope, condition and start, of a scope and day when asked", () => {
    const { tax } = open();
    tax.createRule(smm({ condition: "b", validFrom: "2026-01-01" }));
    tax.createRule(
      smm({ condition: "a", validFrom: "2026-03-01", validTo: "2026-03-31" })
    );
    tax.createRule(smm({ scope: "fatura", validFrom: "2020-01-01" }));
    tax.createRule(
      smm({ condition: "a", validFrom: "2025-01-01", validTo: "2025-12-31" })
    );
    const names = (
      list: readonly { scope: string; condition: string; validFrom: string }[]
    ) => list.map((x) => `${x.scope} ${x.condition} ${x.validFrom}`);
    expect(names(tax.listRules())).toEqual([
      "fatura  2020-01-01",
      "smm a 2025-01-01",
      "smm a 2026-03-01",
      "smm b 2026-01-01",
    ]);
    expect(names(tax.listRules({ scope: "smm", date: "2026-03-31" }))).toEqual([
      "smm a 2026-03-01",
      "smm b 2026-01-01",
    ]);
    expect(names(tax.listRules({ date: "2026-04-01" }))).toEqual([
      "fatura  2020-01-01",
      "smm b 2026-01-01",
    ]);
  });

  test("should find the rule in force for a condition, else the general one", () => {
    const { tax } = open();
    tax.createRule(smm({ name: "Genel" }));
    tax.createRule(
      smm({ name: "Şirket", condition: "Şirket", stopajRate: pct(0) })
    );
    expect(
      tax.ruleFor({ scope: "smm", condition: "ŞİRKET", date: "2026-05-01" })
        ?.name
    ).toBe("Şirket");
    expect(
      tax.ruleFor({ scope: "smm", condition: "Kamu", date: "2026-05-01" })?.name
    ).toBe("Genel");
    expect(tax.ruleFor({ scope: "smm", date: "2025-05-01" })).toBeNull();
  });

  test("should speak the program's words", () => {
    const { tax } = open({ texts: { rules: { notFound: "Kural yok." } } });
    expect(refusal(() => tax.getRule("x"))).toMatchObject({
      message: "Kural yok.",
    });
  });
});

describe("createTaxService: the code map", () => {
  test("should map an outside code to GİB's spelling, one live map per folded key", () => {
    const { tax } = open();
    const map = tax.mapCode({
      sourceSystem: " Logo ",
      codeType: "unit",
      sourceCode: " adet ",
      targetCode: "c62",
    });
    expect(map).toEqual({
      id: map.id,
      version: 1,
      createdAt: map.createdAt,
      updatedAt: map.updatedAt,
      sourceSystem: "Logo",
      codeType: "unit",
      sourceCode: "adet",
      targetCode: "C62",
      note: null,
    });
    const again = tax.mapCode({
      sourceSystem: "LOGO",
      codeType: "unit",
      sourceCode: "ADET",
      targetCode: "KGM",
      note: "kilo",
    });
    expect(again).toMatchObject({
      id: map.id,
      version: 2,
      targetCode: "KGM",
      note: "kilo",
    });
    expect(
      tax.resolveCode({
        sourceSystem: " logo",
        codeType: "unit",
        sourceCode: "Adet ",
      })
    ).toBe("KGM");
    expect(
      tax.resolveCode({
        sourceSystem: "logo",
        codeType: "currency",
        sourceCode: "adet",
      })
    ).toBeNull();
  });

  test("should refuse a map with every problem", () => {
    const { tax } = open();
    const error = refusal(() =>
      tax.mapCode({
        sourceSystem: " ",
        codeType: "nope" as never,
        sourceCode: "",
        targetCode: "C62",
      })
    ) as TaxError;
    expect(error).toMatchObject({
      code: "INVALID",
      message: "Kaynak sistemi girin.",
    });
    expect(error.fields.map((x) => x.field)).toEqual([
      "sourceSystem",
      "codeType",
      "sourceCode",
    ]);
    const target = refusal(() =>
      tax.mapCode({
        sourceSystem: "Logo",
        codeType: "withholding",
        sourceCode: "T",
        targetCode: "650",
      })
    ) as TaxError;
    expect(target.fields).toEqual([
      { field: "targetCode", message: "Hedef kod seçilen GİB listesinde yok." },
    ]);
  });

  test("should list the live maps of a system and a type, and remove one under the lock", () => {
    const { tax } = open();
    const unit = tax.mapCode({
      sourceSystem: "Logo",
      codeType: "unit",
      sourceCode: "AD",
      targetCode: "C62",
    });
    tax.mapCode({
      sourceSystem: "Logo",
      codeType: "currency",
      sourceCode: "TL",
      targetCode: "TRY",
    });
    tax.mapCode({
      sourceSystem: "Mikro",
      codeType: "unit",
      sourceCode: "AD",
      targetCode: "C62",
    });
    expect(
      tax.listCodeMaps().map((x) => `${x.sourceSystem} ${x.codeType}`)
    ).toEqual(["Logo currency", "Logo unit", "Mikro unit"]);
    expect(tax.listCodeMaps({ sourceSystem: "LOGO" })).toHaveLength(2);
    expect(tax.listCodeMaps({ codeType: "unit" })).toHaveLength(2);
    expect(
      tax.listCodeMaps({ sourceSystem: "logo", codeType: "unit" })
    ).toEqual([unit]);
    expect(tax.removeCodeMap(unit.id, 1)).toMatchObject({ version: 2 });
    expect(
      tax.resolveCode({
        sourceSystem: "Logo",
        codeType: "unit",
        sourceCode: "ad",
      })
    ).toBeNull();
    expect(refusal(() => tax.removeCodeMap(unit.id, 2))).toMatchObject({
      code: "NOT_FOUND",
      message: "Kod eşlemesi bulunamadı.",
    });
    // The key is free again: a new map, not the removed one.
    const back = tax.mapCode({
      sourceSystem: "Logo",
      codeType: "unit",
      sourceCode: "AD",
      targetCode: "C62",
    });
    expect(back.id).not.toBe(unit.id);
  });

  test("should journal every write in one verified chain", () => {
    const { tax, context, db } = open();
    tax.createRule(smm());
    tax.mapCode({
      sourceSystem: "Logo",
      codeType: "unit",
      sourceCode: "AD",
      targetCode: "C62",
    });
    expect(context.journal.verify().ok).toBe(true);
    expect(
      db.prepare("SELECT table_name AS t FROM data_journal ORDER BY seq").all()
    ).toEqual([{ t: "tax_rule" }, { t: "tax_code_map" }]);
  });
});

describe("createTaxService: deductions and withholding shares", () => {
  test("should keep a producer rule's deductions and a rule's withholding share", () => {
    const { tax, db } = open();
    const saved = tax.createRule({
      scope: "mustahsil",
      condition: "Fındık",
      name: "Fındık",
      vatRate: null,
      stopajRate: pct(2),
      withholdingCode: null,
      deductions: [
        { code: " 8001 ", name: " Borsa tescil ", rate: pct(0.2) },
        { code: null, name: "Bağ-Kur", rate: pct(1) },
      ],
      validFrom: "2026-01-01",
      validTo: null,
    });
    expect(saved.deductions).toEqual([
      { code: "8001", name: "Borsa tescil", rate: pct(0.2) },
      { code: null, name: "Bağ-Kur", rate: pct(1) },
    ]);
    expect(db.prepare("SELECT deductions_json FROM tax_rule").get()).toEqual({
      deductions_json:
        '[{"code":"8001","name":"Borsa tescil","rate":20},{"code":null,"name":"Bağ-Kur","rate":100}]',
    });
    expect(
      tax.ruleFor({
        scope: "mustahsil",
        condition: "fındık",
        date: "2026-03-01",
      })?.deductions
    ).toHaveLength(2);
    expect(tax.updateRule(saved.id, 1, { deductions: [] }).deductions).toEqual(
      []
    );

    const past = tax.createRule({
      scope: "fatura",
      condition: "yapım",
      name: "Yapım işi",
      vatRate: pct(18),
      stopajRate: null,
      withholdingCode: "601",
      withholdingNumerator: 3,
      withholdingDenominator: 10,
      validFrom: "2020-01-01",
      validTo: "2021-02-28",
    });
    expect(past).toMatchObject({
      withholdingCode: "601",
      withholdingNumerator: 3,
      withholdingDenominator: 10,
      deductions: [],
    });
    expect(
      tax.updateRule(past.id, 1, {
        withholdingNumerator: null,
        withholdingDenominator: null,
      })
    ).toMatchObject({
      withholdingNumerator: null,
      withholdingDenominator: null,
    });
  });
});
