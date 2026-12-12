// The pure entry: the document calculation (`belge_hesapla`), net to gross for the freelance
// receipt and the expense voucher, VAT on prices, the dated VAT rates with their sources and the
// user's dated tax rules. Its arithmetic is `@handijitcom/decimal`'s and its codes are
// `@handijitcom/tr-codes`'; it holds no tables and no Node module, so it loads in Electron's
// main process, the data process, a renderer and a worker alike. This list IS the public contract.
import addVat from "./modules/add-vat";
import calculateDocument from "./modules/calculate-document";
import type { CalculateOptions } from "./modules/calculate-document";
import calculateExpenseVoucher from "./modules/calculate-expense-voucher";
import calculateFreelanceReceipt from "./modules/calculate-freelance-receipt";
import canonicalCode from "./modules/canonical-code";
import CODE_TYPES from "./modules/code-types";
import conditionKey from "./modules/condition-key";
import isDay from "./modules/is-day";
import isTaxScope from "./modules/is-tax-scope";
import mergeTaxTexts from "./modules/merge-tax-texts";
import RATES_CHECKED_ON from "./modules/rates-checked-on";
import removeVat from "./modules/remove-vat";
import ruleInForce from "./modules/rule-in-force";
import rulesOverlap from "./modules/rules-overlap";
import TAX_SCOPES from "./modules/tax-scopes";
import TAX_SOURCES from "./modules/tax-sources";
import TAX_TYPE_CODES from "./modules/tax-type-codes";
import validateTaxRule from "./modules/validate-tax-rule";
import vatOfGross from "./modules/vat-of-gross";
import vatRateOn from "./modules/vat-rate-on";
import VAT_RATES from "./modules/vat-rates";
import VAT_TIERS from "./modules/vat-tiers";
import TAX_TEXTS from "./modules/tax-texts";
import type { TaxTextOverrides, TaxTexts } from "./modules/tax-texts";
import type {
  BaseTotals,
  CodeType,
  DatedRate,
  DocumentDiscountInput,
  DocumentInput,
  DocumentLineInput,
  DocumentLineResult,
  DocumentResult,
  ExpenseVoucher,
  ExpenseVoucherInput,
  FieldProblem,
  FreelanceReceipt,
  FreelanceReceiptInput,
  OtherTaxInput,
  OtherTaxResult,
  OtvInput,
  TaxBreakdownRow,
  TaxIssue,
  TaxIssueCode,
  TaxKind,
  TaxRule,
  TaxRuleDeduction,
  TaxScope,
  TaxSource,
  VatRounding,
  VatTier,
  VoucherDeductionInput,
  WithholdingInput,
  WithholdingShare,
} from "./types";

export {
  addVat,
  calculateDocument,
  calculateExpenseVoucher,
  calculateFreelanceReceipt,
  canonicalCode,
  CODE_TYPES,
  conditionKey,
  isDay,
  isTaxScope,
  mergeTaxTexts,
  RATES_CHECKED_ON,
  removeVat,
  ruleInForce,
  rulesOverlap,
  TAX_SCOPES,
  TAX_SOURCES,
  TAX_TYPE_CODES,
  validateTaxRule,
  VAT_RATES,
  VAT_TIERS,
  vatOfGross,
  vatRateOn,
  TAX_TEXTS,
};
export type {
  BaseTotals,
  CalculateOptions,
  CodeType,
  DatedRate,
  DocumentDiscountInput,
  DocumentInput,
  DocumentLineInput,
  DocumentLineResult,
  DocumentResult,
  ExpenseVoucher,
  ExpenseVoucherInput,
  FieldProblem,
  FreelanceReceipt,
  FreelanceReceiptInput,
  OtherTaxInput,
  OtherTaxResult,
  OtvInput,
  TaxBreakdownRow,
  TaxIssue,
  TaxIssueCode,
  TaxKind,
  TaxRule,
  TaxRuleDeduction,
  TaxScope,
  TaxSource,
  VatRounding,
  VatTier,
  TaxTextOverrides,
  TaxTexts,
  VoucherDeductionInput,
  WithholdingInput,
  WithholdingShare,
};
