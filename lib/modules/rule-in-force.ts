import { isInForce } from "@handijitcom/tr-codes";
import type { CalendarDate } from "@handijitcom/tr-codes";

import type { TaxRule, TaxScope } from "../types";
import conditionKey from "./condition-key";

/**
 * The rule in force for a scope and a condition on a day: the condition's own rule, else the
 * scope's general rule (empty condition), else null. Of two in force the later start wins.
 */
const ruleInForce = <Rule extends TaxRule>(
  rules: readonly Rule[],
  query: { scope: TaxScope; condition?: string; date: CalendarDate }
): Rule | null => {
  const wanted = conditionKey(query.condition ?? "");
  const inForce = (key: string): Rule | null =>
    rules
      .filter(
        (rule) =>
          rule.scope === query.scope &&
          conditionKey(rule.condition) === key &&
          isInForce(rule, query.date)
      )
      .reduce<Rule | null>(
        (best, rule) =>
          best === null || rule.validFrom > best.validFrom ? rule : best,
        null
      );
  return inForce(wanted) ?? (wanted === "" ? null : inForce(""));
};

export default ruleInForce;
