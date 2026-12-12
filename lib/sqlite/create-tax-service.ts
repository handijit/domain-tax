import { uniqueKey } from "@handijitcom/data";
import type { FieldIssue, Row } from "@handijitcom/data";
import { createStore } from "@handijitcom/data/sqlite";
import type { DataContext } from "@handijitcom/data/sqlite";
import type { Pct2 } from "@handijitcom/decimal";
import {
  canonicalCode,
  CODE_TYPES,
  conditionKey,
  mergeTaxTexts,
  ruleInForce,
  rulesOverlap,
  validateTaxRule,
} from "@handijitcom/domain-tax";
import type {
  CodeType,
  TaxRule,
  TaxRuleDeduction,
  TaxScope,
  TaxTextOverrides,
} from "@handijitcom/domain-tax";
import type { CalendarDate } from "@handijitcom/tr-codes";

import TaxError from "./tax-error";
import TAX_TABLES from "./tax-tables";

/** A stored tax rule: its share and deductions always present. */
type TaxRuleRecord = TaxRule & {
  readonly withholdingNumerator: number | null;
  readonly withholdingDenominator: number | null;
  readonly deductions: readonly TaxRuleDeduction[];
  readonly id: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly note: string | null;
};

/** A tax rule to save: the condition empty and the note none when left out. */
type TaxRuleInput = Omit<TaxRule, "condition"> & {
  readonly condition?: string;
  readonly note?: string | null;
};

/** A stored code map. */
type CodeMapRecord = {
  readonly id: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly sourceSystem: string;
  readonly codeType: CodeType;
  readonly sourceCode: string;
  readonly targetCode: string;
  readonly note: string | null;
};

/** A code map to save: an outside system's code of a kind, and GİB's code it stands for. */
type CodeMapInput = {
  readonly sourceSystem: string;
  readonly codeType: CodeType;
  readonly sourceCode: string;
  readonly targetCode: string;
  readonly note?: string | null;
};

/** The module's service (`createTaxService`). */
type TaxService = {
  /** Saves a new rule; `INVALID` or `OVERLAP` when it cannot be. */
  readonly createRule: (input: TaxRuleInput) => TaxRuleRecord;
  /**
   * Changes a rule under the optimistic lock: the fields given, a field left out or `undefined`
   * keeping its value (null clears one that may be empty).
   */
  readonly updateRule: (
    id: string,
    version: number,
    patch: Partial<TaxRuleInput>
  ) => TaxRuleRecord;
  /** Soft-deletes a rule under the optimistic lock. */
  readonly removeRule: (id: string, version: number) => TaxRuleRecord;
  /** A live rule; `NOT_FOUND` when there is none. */
  readonly getRule: (id: string) => TaxRuleRecord;
  /** The live rules, of a scope and in force on a day when asked. */
  readonly listRules: (filter?: {
    scope?: TaxScope;
    date?: CalendarDate;
  }) => TaxRuleRecord[];
  /** The rule in force for a scope and a condition on a day, or null. */
  readonly ruleFor: (query: {
    scope: TaxScope;
    condition?: string;
    date: CalendarDate;
  }) => TaxRuleRecord | null;
  /** Ties an outside code to GİB's: a new map, or the live one with its key changed. */
  readonly mapCode: (input: CodeMapInput) => CodeMapRecord;
  /** Soft-deletes a code map under the optimistic lock. */
  readonly removeCodeMap: (id: string, version: number) => CodeMapRecord;
  /** The live code maps, of a system and a kind when asked. */
  readonly listCodeMaps: (filter?: {
    sourceSystem?: string;
    codeType?: CodeType;
  }) => CodeMapRecord[];
  /** GİB's code an outside code stands for, or null when it is not mapped. */
  readonly resolveCode: (query: {
    sourceSystem: string;
    codeType: CodeType;
    sourceCode: string;
  }) => string | null;
};

/** Options of `createTaxService`. */
type TaxServiceOptions = {
  /** The program's words over `TAX_TEXTS`. */
  readonly texts?: TaxTextOverrides;
};

const toRule = (row: Row): TaxRuleRecord => ({
  id: row.id as string,
  version: row.version as number,
  createdAt: row.created_at as string,
  updatedAt: row.updated_at as string,
  scope: row.scope as TaxScope,
  condition: row.condition as string,
  name: row.name as string,
  vatRate: row.vat_rate as Pct2 | null,
  stopajRate: row.stopaj_rate as Pct2 | null,
  withholdingCode: row.withholding_code as string | null,
  withholdingNumerator: row.withholding_numerator as number | null,
  withholdingDenominator: row.withholding_denominator as number | null,
  deductions: JSON.parse(row.deductions_json as string) as TaxRuleDeduction[],
  validFrom: row.valid_from as CalendarDate,
  validTo: row.valid_to as CalendarDate | null,
  note: row.note as string | null,
});

const toCodeMap = (row: Row): CodeMapRecord => ({
  id: row.id as string,
  version: row.version as number,
  createdAt: row.created_at as string,
  updatedAt: row.updated_at as string,
  sourceSystem: row.source_system as string,
  codeType: row.code_type as CodeType,
  sourceCode: row.source_code as string,
  targetCode: row.target_code as string,
  note: row.note as string | null,
});

const trimmed = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/**
 * The module's service over the host's data context: the user's dated tax rules (`vergi_kurali`)
 * and code map (`kod_esleme`). Every write goes through `@handijitcom/data`'s store (journal,
 * optimistic lock, soft delete) in one transaction.
 */
const createTaxService = (
  context: DataContext,
  { texts }: TaxServiceOptions = {}
): TaxService => {
  const words = mergeTaxTexts(texts);
  const rules = createStore(context, TAX_TABLES.rule);
  const maps = createStore(context, TAX_TABLES.codeMap);

  const requireRule = (id: string): Row => {
    const row = rules.get(id);
    if (row === undefined)
      throw new TaxError(words.rules.notFound, "NOT_FOUND");
    return row;
  };

  /** Refuses a rule that is wrong, or that shares a day with another of its scope and condition. */
  const checkRule = (rule: TaxRule, exceptId: string | null): void => {
    const problems = validateTaxRule(rule, texts);
    if (problems.length > 0) {
      throw new TaxError(
        (problems[0] as FieldIssue).message,
        "INVALID",
        problems
      );
    }
    const clash = rules
      .list({
        where: "scope = ? AND condition_key = ?",
        params: [rule.scope, conditionKey(rule.condition)],
      })
      .map(toRule)
      .find((other) => other.id !== exceptId && rulesOverlap(rule, other));
    if (clash !== undefined) {
      throw new TaxError(words.rules.overlap, "OVERLAP", [
        { field: "validFrom", message: words.rules.overlap },
      ]);
    }
  };

  const ruleRow = (rule: TaxRule, note: string | null) => ({
    scope: rule.scope,
    condition: rule.condition,
    condition_key: conditionKey(rule.condition),
    name: rule.name.trim(),
    vat_rate: rule.vatRate,
    stopaj_rate: rule.stopajRate,
    withholding_code:
      rule.withholdingCode === null
        ? null
        : (canonicalCode("withholding", rule.withholdingCode) as string),
    withholding_numerator: rule.withholdingNumerator ?? null,
    withholding_denominator: rule.withholdingDenominator ?? null,
    // Checked by validateTaxRule: a list of a name, a rate and a code or null each.
    deductions_json: (rule.deductions as readonly TaxRuleDeduction[]).map(
      ({ code, name, rate }) => ({
        code: code === null ? null : code.trim(),
        name: name.trim(),
        rate,
      })
    ),
    valid_from: rule.validFrom,
    valid_to: rule.validTo,
    note,
  });

  const normalRule = (input: TaxRuleInput): TaxRule => ({
    scope: input.scope,
    condition: trimmed(input.condition),
    name: typeof input.name === "string" ? input.name : "",
    vatRate: input.vatRate ?? null,
    stopajRate: input.stopajRate ?? null,
    withholdingCode:
      trimmed(input.withholdingCode) === ""
        ? null
        : trimmed(input.withholdingCode),
    withholdingNumerator: input.withholdingNumerator ?? null,
    withholdingDenominator: input.withholdingDenominator ?? null,
    deductions: input.deductions ?? [],
    validFrom: input.validFrom,
    validTo: input.validTo ?? null,
  });

  /** Saves a new rule. */
  const createRule = (input: TaxRuleInput): TaxRuleRecord =>
    context.transaction(() => {
      const rule = normalRule(input);
      checkRule(rule, null);
      return toRule(rules.insert(ruleRow(rule, input.note ?? null)));
    });

  /** Changes a rule under the optimistic lock. */
  const updateRule = (
    id: string,
    version: number,
    patch: Partial<TaxRuleInput>
  ): TaxRuleRecord =>
    context.transaction(() => {
      const current = toRule(requireRule(id));
      // A field left `undefined` is not given, as when it is left out: it keeps its value (null
      // clears a field that may be empty).
      const given = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined)
      );
      const merged = { ...current, ...given };
      const rule = normalRule(merged);
      checkRule(rule, id);
      return toRule(
        rules.update(id, version, ruleRow(rule, merged.note ?? null))
      );
    });

  /** Soft-deletes a rule under the optimistic lock. */
  const removeRule = (id: string, version: number): TaxRuleRecord =>
    context.transaction(() => {
      requireRule(id);
      return toRule(rules.remove(id, version));
    });

  /** A live rule; `NOT_FOUND` when there is none. */
  const getRule = (id: string): TaxRuleRecord => toRule(requireRule(id));

  /** The live rules, of a scope and in force on a day when asked, by scope, condition, start. */
  const listRules = ({
    scope,
    date,
  }: { scope?: TaxScope; date?: CalendarDate } = {}): TaxRuleRecord[] => {
    const where: string[] = [];
    const params: string[] = [];
    if (scope !== undefined) {
      where.push("scope = ?");
      params.push(scope);
    }
    if (date !== undefined) {
      where.push("valid_from <= ? AND (valid_to IS NULL OR valid_to >= ?)");
      params.push(date, date);
    }
    return rules
      .list({
        ...(where.length === 0 ? {} : { where: where.join(" AND "), params }),
        orderBy: "scope, condition_key, valid_from, id",
      })
      .map(toRule);
  };

  /** The rule in force for a scope and condition on a day (`ruleInForce` over the live rules). */
  const ruleFor = (query: {
    scope: TaxScope;
    condition?: string;
    date: CalendarDate;
  }): TaxRuleRecord | null =>
    ruleInForce(listRules({ scope: query.scope }), query);

  const mapKey = (system: string, codeType: string, code: string): string =>
    `${uniqueKey(system)}|${codeType}|${uniqueKey(code)}`;

  /** Ties an outside code to GİB's: a new map, or the live one with the same key changed. */
  const mapCode = (input: CodeMapInput): CodeMapRecord =>
    context.transaction(() => {
      const sourceSystem = trimmed(input.sourceSystem);
      const sourceCode = trimmed(input.sourceCode);
      const problems: FieldIssue[] = [];
      if (sourceSystem === "")
        problems.push({
          field: "sourceSystem",
          message: words.codeMap.sourceSystem,
        });
      const typeOk = CODE_TYPES.includes(input.codeType);
      if (!typeOk)
        problems.push({ field: "codeType", message: words.codeMap.codeType });
      if (sourceCode === "")
        problems.push({
          field: "sourceCode",
          message: words.codeMap.sourceCode,
        });
      const target = typeOk
        ? canonicalCode(input.codeType, trimmed(input.targetCode))
        : null;
      if (typeOk && target === null)
        problems.push({
          field: "targetCode",
          message: words.codeMap.targetCode,
        });
      if (problems.length > 0) {
        throw new TaxError(
          (problems[0] as FieldIssue).message,
          "INVALID",
          problems
        );
      }
      const key = mapKey(sourceSystem, input.codeType, sourceCode);
      const values = {
        source_system: sourceSystem,
        code_type: input.codeType,
        source_code: sourceCode,
        map_key: key,
        target_code: target,
        note: input.note ?? null,
      };
      const existing = maps.list({ where: "map_key = ?", params: [key] })[0];
      return toCodeMap(
        existing === undefined
          ? maps.insert(values)
          : maps.update(
              existing.id as string,
              existing.version as number,
              values
            )
      );
    });

  /** Soft-deletes a code map under the optimistic lock. */
  const removeCodeMap = (id: string, version: number): CodeMapRecord =>
    context.transaction(() => {
      if (maps.get(id) === undefined)
        throw new TaxError(words.codeMap.notFound, "NOT_FOUND");
      return toCodeMap(maps.remove(id, version));
    });

  /** The live code maps, of a system and a kind when asked. */
  const listCodeMaps = ({
    sourceSystem,
    codeType,
  }: { sourceSystem?: string; codeType?: CodeType } = {}): CodeMapRecord[] =>
    maps
      .list({ orderBy: "map_key, id" })
      .map(toCodeMap)
      .filter(
        (map) =>
          (sourceSystem === undefined ||
            uniqueKey(map.sourceSystem) === uniqueKey(sourceSystem)) &&
          (codeType === undefined || map.codeType === codeType)
      );

  /** GİB's code an outside code stands for, or null when it is not mapped. */
  const resolveCode = (query: {
    sourceSystem: string;
    codeType: CodeType;
    sourceCode: string;
  }): string | null => {
    const key = mapKey(
      trimmed(query.sourceSystem),
      query.codeType,
      trimmed(query.sourceCode)
    );
    const row = maps.list({ where: "map_key = ?", params: [key] })[0];
    return row === undefined ? null : (row.target_code as string);
  };

  return {
    createRule,
    updateRule,
    removeRule,
    getRule,
    listRules,
    ruleFor,
    mapCode,
    removeCodeMap,
    listCodeMaps,
    resolveCode,
  };
};

export type {
  CodeMapInput,
  CodeMapRecord,
  TaxRuleInput,
  TaxRuleRecord,
  TaxService,
  TaxServiceOptions,
};
export default createTaxService;
