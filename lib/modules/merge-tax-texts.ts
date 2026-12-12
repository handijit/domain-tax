import TAX_TEXTS from "./tax-texts";
import type { TaxTextOverrides, TaxTexts } from "./tax-texts";

/** The package's sentences with a program's words over them. */
const mergeTaxTexts = (overrides: TaxTextOverrides = {}): TaxTexts => ({
  issues: { ...TAX_TEXTS.issues, ...overrides.issues },
  rules: { ...TAX_TEXTS.rules, ...overrides.rules },
  codeMap: { ...TAX_TEXTS.codeMap, ...overrides.codeMap },
});

export default mergeTaxTexts;
