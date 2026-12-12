import { PCT_WHOLE } from "../helpers/checks.helper";
import {
  acceptedShares,
  isAcceptedShare,
  isRejectedWithholding,
} from "../helpers/codes.helper";
import type { FieldProblem, TaxRule } from "../types";
import isDay from "./is-day";
import isTaxScope from "./is-tax-scope";
import mergeTaxTexts from "./merge-tax-texts";
import type { TaxTextOverrides, TaxTexts } from "./tax-texts";

/** The most deductions a rule keeps. */
const MAX_DEDUCTIONS = 10;

const isRate = (value: unknown): boolean =>
  value === null ||
  (typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= PCT_WHOLE);

const isCount = (value: unknown, min: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min;

/**
 * Whether a rule's withholding share is wrong: both or neither (neither is the code list's own),
 * and among GİB's for the code. Asked once the code, when there is one, is known.
 */
const shareProblem = (rule: TaxRule): boolean => {
  const numerator = rule.withholdingNumerator ?? null;
  const denominator = rule.withholdingDenominator ?? null;
  const code = rule.withholdingCode;
  if (numerator === null && denominator === null) return false;
  if (
    code === null ||
    !isCount(numerator, 0) ||
    !isCount(denominator, 1) ||
    numerator > denominator
  )
    return true;
  return !isAcceptedShare(code, { numerator, denominator });
};

/** The problems of a rule's deductions, each with its field. */
const deductionProblems = (
  deductions: unknown,
  words: TaxTexts["rules"],
  problem: (field: string, message: string) => void
): void => {
  if (deductions === undefined) return;
  if (!Array.isArray(deductions) || deductions.length > MAX_DEDUCTIONS) {
    problem("deductions", words.deductions);
    return;
  }
  deductions.forEach((deduction: unknown, n) => {
    const at = `deductions[${String(n)}]`;
    if (typeof deduction !== "object" || deduction === null) {
      problem(at, words.deductionName);
      return;
    }
    const { code, name, rate } = deduction as Record<string, unknown>;
    if (typeof name !== "string" || name.trim() === "")
      problem(`${at}.name`, words.deductionName);
    if (rate === null || !isRate(rate)) problem(`${at}.rate`, words.rate);
    if (code !== null && (typeof code !== "string" || code.trim() === ""))
      problem(`${at}.code`, words.deductionCode);
  });
};

/**
 * The stopaj and the deductions' rates added up, each that is a rate (the others have their own
 * problem): both come off the gross, so together they take at most all of it.
 */
const deductedTotal = (rule: TaxRule): number => {
  const deductions: unknown[] = Array.isArray(rule.deductions)
    ? rule.deductions
    : [];
  return [
    rule.stopajRate,
    ...deductions.map(
      (deduction) => (deduction as { rate?: unknown } | null)?.rate
    ),
  ].reduce<number>(
    (total, rate) =>
      typeof rate === "number" && isRate(rate) ? total + rate : total,
    0
  );
};

/**
 * What is wrong with a tax rule, field by field, in Turkish; empty when nothing is. A withholding
 * code must be the code list's (in force or not, as a rule may describe a past span); 650, which
 * GİB's schematron names with shares but refuses as a code, is refused with its own sentence.
 * Its share, when the rule names one, must be among those GİB accepts with it. Each deduction
 * needs a name and a rate, and the stopaj and the deductions together take at most 100 % of the
 * gross (`calculateExpenseVoucher` throws past it).
 */
const validateTaxRule = (
  rule: TaxRule,
  texts: TaxTextOverrides = {}
): FieldProblem[] => {
  const words = mergeTaxTexts(texts).rules;
  const problems: FieldProblem[] = [];
  const problem = (field: string, message: string): void => {
    problems.push({ field, message });
  };
  if (!isTaxScope(rule.scope)) problem("scope", words.scope);
  if (typeof rule.name !== "string" || rule.name.trim() === "")
    problem("name", words.name);
  if (!isRate(rule.vatRate)) problem("vatRate", words.rate);
  if (!isRate(rule.stopajRate)) problem("stopajRate", words.rate);
  const fromOk = isDay(rule.validFrom);
  if (!fromOk) problem("validFrom", words.validFrom);
  if (rule.validTo !== null) {
    if (!isDay(rule.validTo)) problem("validTo", words.validFrom);
    else if (fromOk && rule.validTo < rule.validFrom)
      problem("validTo", words.validTo);
  }
  const code = rule.withholdingCode;
  if (code !== null && isRejectedWithholding(code))
    problem("withholdingCode", words.withholdingRejected);
  else if (code !== null && acceptedShares(code).length === 0)
    problem("withholdingCode", words.withholdingCode);
  else if (shareProblem(rule))
    problem("withholdingShare", words.withholdingShare);
  deductionProblems(rule.deductions, words, problem);
  if (deductedTotal(rule) > PCT_WHOLE)
    problem("deductions", words.deductionsTotal);
  const hasDeductions =
    Array.isArray(rule.deductions) && rule.deductions.length > 0;
  if (
    rule.vatRate === null &&
    rule.stopajRate === null &&
    code === null &&
    !hasDeductions
  )
    problem("vatRate", words.empty);
  return problems;
};

export default validateTaxRule;
