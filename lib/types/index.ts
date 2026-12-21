// The shapes of the document calculation and the dated rules. Every amount is a scaled integer of
// the data contract (§4.1): amounts in the minor unit of the document's currency (`Kurus`),
// quantities in ten-thousandths (`Qty4`), unit prices in ten-thousandths of the currency
// (`Price4`), percentages in hundredths of a percent (`Pct2`), exchange rates in millionths
// (`Rate6`). A fraction (tevkifat) is two integers.
import type { Kurus, Pct2, Price4, Qty4, Rate6 } from "@handijitcom/decimal";
import type { CalendarDate } from "@handijitcom/tr-codes";

/**
 * Special consumption tax (ÖTV) on a line: a share of the base, or a fixed amount per unit. Its
 * `code` is GİB's tax type code of the ÖTV list the good is on (`@handijitcom/tr-codes`'
 * `TAX_TYPES`): `0071` list (I), `9077` list (II), `0073` list (III) or its parts `0075`, `0076`,
 * `0077`, `0074` list (IV). It is checked on the document's day: left out it is
 * `OTV_CODE_REQUIRED`, any other code `OTV_CODE_UNKNOWN`, one out of force
 * `OTV_CODE_NOT_IN_FORCE` (an e-document's ÖTV subtotal needs the list's code). The ÖTV is
 * calculated either way.
 */
type OtvInput =
  | {
      readonly kind: "percent";
      /**
       * The share of the line's base (`matrah × oran`). It may be above 100 % (10000): ÖTV
       * Kanunu 4760's (II) sayılı liste puts up to 220 % on passenger cars. With VAT inside the
       * price the ÖTV is the price's remainder and can miss `round(matrah × oran)` by
       * `⌊(2 + R + k) ÷ 2⌋` kuruş (2 at 220 %), with `rateTotal` as without it (README's
       * notes). A 0 % ÖTV is always 0: the price's remainder is then the base's.
       */
      readonly rate: Pct2;
      /** GİB's tax type code of the ÖTV list (`0071`, `9077`, `0073`…), for the breakdown. */
      readonly code?: string | null;
    }
  | {
      readonly kind: "fixed";
      /** The amount per base unit (maktu: `miktar × değer`), in the document's currency. */
      readonly perUnit: Price4;
      /** GİB's tax type code of the ÖTV list (`0071`, `0073`…), for the breakdown. */
      readonly code?: string | null;
    };

/**
 * VAT withholding (KDV tevkifatı) on a line: GİB's code (`601`…) and the withheld share of the
 * VAT. The code must be the code list's (`WITHHOLDINGS`, which is GİB's schematron's
 * `WithholdingTaxType`): 650, which only the schematron's share list names, is rejected
 * (`WITHHOLDING_CODE_REJECTED`). A share given with a code must be one the schematron accepts
 * with it (`@handijitcom/tr-codes`' `withholdingSharesOf`: 601 takes 3/10 or 4/10), else an issue.
 * Left out, it is the code list's share (today's: a document of a past day states its share).
 * A share without a code is computed but reported: an e-document needs the code.
 */
type WithholdingInput = {
  readonly code: string | null;
  /** Numerator of the withheld share: 9 in 9/10. */
  readonly numerator?: number;
  /** Denominator of the withheld share: 10 in 9/10. */
  readonly denominator?: number;
};

/**
 * A tax of a kind the package does not know (the engine specification's extension point, §4.8
 * item 7; the breakdown's `diger`): a sector package names it and gives its rate or amount, the
 * package takes it in its fixed place. It is taken on the line's base (after the discounts, before
 * ÖTV and VAT), and enters the VAT base only when `inVatBase` says so. The built-in kinds (VAT,
 * ÖTV, stopaj) are refused here: they have their own fields.
 */
type OtherTaxInput = (
  | {
      readonly kind: "percent";
      /** The share of the line's base. */
      readonly rate: Pct2;
    }
  | {
      readonly kind: "fixed";
      /** The amount per base unit (`miktar × değer`), in the document's currency. */
      readonly perUnit: Price4;
    }
) & {
  /** GİB's tax type code (`4080`, `8001`…, tr-codes' `TAX_TYPES`) or the package's own key. */
  readonly code: string;
  /**
   * Whether the tax is part of the VAT base (KDV Kanunu madde 24/b: "vergi, resim, harç, pay,
   * fon karşılığı gibi unsurlar"; a tax's own law may exclude it); default false.
   */
  readonly inVatBase?: boolean;
};

/** One line of a document (`belge_satiri`), as it is entered. */
type DocumentLineInput = {
  /** In the product's base unit. Zero is allowed (a line still being typed); never below. */
  readonly quantity: Qty4;
  /** Before VAT, or with VAT (and ÖTV) when the document's prices include VAT. */
  readonly unitPrice: Price4;
  /** Sequential discount rates (`iskonto1_orani`…): each applies to what the previous left. */
  readonly discountRates?: readonly Pct2[];
  /** A discount amount after the rates (`iskonto_tutari`). */
  readonly discountAmount?: Kurus;
  /** The VAT rate (`kdv_orani`). Zero needs an exemption code. */
  readonly vatRate: Pct2;
  /**
   * GİB's exemption reason code (`istisna_kodu`, `TaxExemptionReasonCode`). A full (301–351) or
   * partial (201–250) VAT exemption goes only with a 0 % rate (`EXEMPTION_WITH_VAT`); 555, the
   * registered export (701–704), special base (801–812), ÖTV (101–108, 151) and accommodation
   * tax (001) codes go with a line that has VAT.
   */
  readonly exemptionCode?: string | null;
  /**
   * The line's special VAT base (özel matrah, KDV Kanunu madde 23), without VAT: what is left of
   * the price after the bullion's value (23/e) or the purchase price (23/f), worked out by the
   * caller after the line's own discounts. VAT is taken on it instead of the line's whole amount,
   * and `exemptionCode` is GİB's special base code (801–812). The line's share of a document
   * discount comes off it whole: a discount lowers the price, not the value taken out of it. It
   * is not above the line's amount, and goes with no withholding, no ÖTV and no other tax in the
   * VAT base (an issue each). Zero is a base (no VAT); left out or null, the line has none.
   */
  readonly specialVatBase?: Kurus | null;
  readonly otv?: OtvInput | null;
  readonly withholding?: WithholdingInput | null;
  /** Income tax withholding (`stopaj_orani`) on the line's base. */
  readonly stopajRate?: Pct2 | null;
  /**
   * GİB's tax type code of the stopaj: `0003` (income tax, the default when left out or blank) or
   * `0011` (corporate tax); any other code is `STOPAJ_CODE_UNKNOWN`, checked whenever given.
   */
  readonly stopajCode?: string;
  /** Taxes of other kinds, in their fixed place (after ÖTV, before VAT). */
  readonly otherTaxes?: readonly OtherTaxInput[];
};

/** A discount on the whole document (belge altı iskonto): an amount, or a share of the lines. */
type DocumentDiscountInput =
  { readonly amount: Kurus } | { readonly rate: Pct2 };

/**
 * How VAT is rounded: `line` rounds each line's VAT (the default, as every printed invoice
 * adds it up); `rateTotal` also takes each rate's VAT on the rate's total base (the e-document's
 * per-rate total, spec rule 6) and spreads the kuruş difference a kuruş at a time over the lines
 * whose own rounding was furthest from their exact VAT; of lines equally far, the larger line
 * (its VAT base, or its amount with VAT inside) first, then the later. So no line moves more
 * than a kuruş, none gets VAT without a base or below zero, and of equal lines the last takes
 * it, as the specification says. With VAT inside, a kuruş more of VAT is a kuruş less of base:
 * it goes to a line with base to give first; a base pushed below zero (a fixed ÖTV or other tax
 * taking the whole amount) comes with the line's `OTV_EXCEEDS_AMOUNT` or
 * `OTHER_TAX_EXCEEDS_AMOUNT` issue. A line with a percent ÖTV above 0 % moves the kuruş in its
 * ÖTV instead of its base only when that leaves the ÖTV row nearer `round(matrah × oran)` than
 * moving the base would (in practice at rates of about 100 % and more, where a kuruş of base
 * moves it by the rate), or when the base has no kuruş to give; a 0 % ÖTV never takes one. So
 * the ÖTV row misses `round(matrah × oran)` by no more than it can without `rateTotal`
 * (README's notes).
 */
type VatRounding = "line" | "rateTotal";

/** A document to calculate (`belge_hesapla`). */
type DocumentInput = {
  /** The document's day: codes are checked to be in force on it. */
  readonly date: CalendarDate;
  /** ISO 4217 (or `@handijitcom/tr-codes`) code of the amounts; default `TRY`. */
  readonly currency?: string;
  /** The document's fixed rate (`kur`) for a foreign currency: the lira totals are shown. */
  readonly rate?: Rate6 | null;
  /** Whether the unit prices include VAT (and ÖTV); default false. */
  readonly pricesIncludeVat?: boolean;
  readonly documentDiscount?: DocumentDiscountInput | null;
  readonly vatRounding?: VatRounding;
  readonly lines: readonly DocumentLineInput[];
};

/** A line as calculated. Every amount in the document's currency. */
type DocumentLineResult = {
  /** The line's place in the input, from 0. */
  readonly index: number;
  /** `miktar × birim_fiyat`, rounded (rule 1). With VAT when the prices include it. */
  readonly gross: Kurus;
  /** What the line's own discounts took (rule 2). */
  readonly lineDiscount: Kurus;
  /** The gross after the line's discounts. */
  readonly net: Kurus;
  /** The line's share of the document discount (`dagitilan_iskonto`, rule 3). */
  readonly allocatedDiscount: Kurus;
  /** The tax base (`matrah`, rule 4): before ÖTV and VAT. */
  readonly base: Kurus;
  readonly otv: Kurus;
  /** The line's other taxes, in the order given. */
  readonly otherTaxes: readonly OtherTaxResult[];
  /** Σ `otherTaxes[].amount`. */
  readonly otherTax: Kurus;
  /**
   * What VAT is taken on: the base with ÖTV and the other taxes in the VAT base (rule 5), or the
   * special VAT base after the line's share of the document discount.
   */
  readonly vatBase: Kurus;
  /**
   * Only on a line with a `specialVatBase`: the part of `base` VAT is not taken on (the bullion's
   * value, the purchase price), so `outsideVatBase + vatBase` is `base`.
   */
  readonly outsideVatBase?: Kurus;
  readonly vatRate: Pct2;
  readonly vat: Kurus;
  /** The per-rate difference `rateTotal` put on this line (already in `vat`): -1, 0 or 1. */
  readonly vatAdjustment: Kurus;
  readonly exemptionCode: string | null;
  readonly withholdingCode: string | null;
  readonly withholdingNumerator: number | null;
  readonly withholdingDenominator: number | null;
  /** The withheld VAT (`tevkifat_tutari`, rule 8). */
  readonly withholding: Kurus;
  readonly stopajRate: Pct2 | null;
  readonly stopaj: Kurus;
  /** `base + otv + otherTax + vat` (`satir_toplami`). */
  readonly total: Kurus;
  /** `total − withholding − stopaj`. */
  readonly payable: Kurus;
};

/** An other tax of a line as calculated. */
type OtherTaxResult = {
  readonly code: string;
  /** The rate, or null for a fixed amount. */
  readonly rate: Pct2 | null;
  readonly inVatBase: boolean;
  /**
   * The line's base. A percent tax outside the VAT base is always `round(base × rate)`, also after
   * `rateTotal` moved a kuruş of a VAT-inclusive line's base. One in the VAT base is part of the
   * price, so with VAT inside it is taken on the base divided out of the price, and its amount
   * misses `round(base × rate)` by at most `⌈(⌊(1 + R + k) ÷ 2⌋ + t) × rate⌉` kuruş: `R` the
   * rates in the VAT base (a percent ÖTV's and the percent other taxes'), `k` the number of
   * those percent other taxes, `t` 1 with `rateTotal` and 0 without. A single tax of at most
   * 50 % alone in the VAT base stays within a kuruş; one of 92,12 % reaches 2 with `rateTotal`.
   */
  readonly base: Kurus;
  readonly amount: Kurus;
};

/** One row of the tax breakdown (`belge_vergisi`). */
type TaxBreakdownRow = {
  /** `kdv`, `otv`, `diger`, `tevkifat` or `stopaj`. */
  readonly type: TaxKind;
  /** GİB's code: the tax type (`0015`, `0071`, `4080`, `0003`) or the withholding code (`601`). */
  readonly code: string | null;
  /** The rate, or null for a fixed amount and a withholding (see the fraction). */
  readonly rate: Pct2 | null;
  readonly numerator: number | null;
  readonly denominator: number | null;
  /** The VAT row's exemption code (a zero rate) or special base code, else null. */
  readonly exemptionCode: string | null;
  /** What the tax is taken on: the base, the VAT base, or the VAT for a withholding. */
  readonly base: Kurus;
  /**
   * Only on the VAT row of lines with a `specialVatBase`, which is apart from the rate's other
   * rows: Σ of what those lines' prices hold outside the VAT base.
   */
  readonly outsideVatBase?: Kurus;
  readonly amount: Kurus;
  /** The `rateTotal` difference within `amount`; 0 otherwise. */
  readonly adjustment: Kurus;
};

/** The kinds of tax in a breakdown (`belge_vergisi.vergi_turu`); `diger` is an other tax. */
type TaxKind = "kdv" | "otv" | "diger" | "tevkifat" | "stopaj";

/**
 * The document's totals in lira, at its fixed rate (rule 12). Each component is converted and
 * rounded once; `grandTotal` and `payable` are added up from the converted components, so they
 * balance to the kuruş.
 */
type BaseTotals = {
  readonly rate: Rate6;
  readonly base: Kurus;
  readonly otvTotal: Kurus;
  readonly otherTaxTotal: Kurus;
  readonly vatTotal: Kurus;
  readonly withholdingTotal: Kurus;
  readonly stopajTotal: Kurus;
  readonly grandTotal: Kurus;
  readonly payable: Kurus;
};

/** What a calculation found that a document must not be issued with. */
type TaxIssueCode =
  | "EXEMPTION_REQUIRED"
  | "EXEMPTION_UNKNOWN"
  | "EXEMPTION_NOT_IN_FORCE"
  | "EXEMPTION_WITH_VAT"
  | "SPECIAL_BASE_CODE_REQUIRED"
  | "SPECIAL_BASE_TOO_LARGE"
  | "SPECIAL_BASE_DISCOUNT_TOO_LARGE"
  | "SPECIAL_BASE_WITH_WITHHOLDING"
  | "SPECIAL_BASE_WITH_TAX"
  | "WITHHOLDING_CODE_REQUIRED"
  | "WITHHOLDING_UNKNOWN"
  | "WITHHOLDING_CODE_REJECTED"
  | "WITHHOLDING_NOT_IN_FORCE"
  | "WITHHOLDING_FRACTION_MISMATCH"
  | "WITHHOLDING_WITHOUT_VAT"
  | "OTV_CODE_REQUIRED"
  | "OTV_CODE_UNKNOWN"
  | "OTV_CODE_NOT_IN_FORCE"
  | "STOPAJ_CODE_UNKNOWN"
  | "STOPAJ_CODE_NOT_IN_FORCE"
  | "LINE_DISCOUNT_TOO_LARGE"
  | "DOCUMENT_DISCOUNT_TOO_LARGE"
  | "OTV_EXCEEDS_AMOUNT"
  | "OTHER_TAX_EXCEEDS_AMOUNT"
  | "CURRENCY_UNKNOWN"
  | "RATE_REQUIRED";

/** One issue: the line it is on (or null for the document), the field and a Turkish sentence. */
type TaxIssue = {
  readonly code: TaxIssueCode;
  readonly line: number | null;
  readonly field: string;
  readonly message: string;
};

/** A calculated document. */
type DocumentResult = {
  readonly currency: string;
  /** The minor-unit digits of the currency the amounts are in. */
  readonly minorDigits: number;
  readonly pricesIncludeVat: boolean;
  readonly vatRounding: VatRounding;
  readonly lines: readonly DocumentLineResult[];
  readonly taxes: readonly TaxBreakdownRow[];
  /** Σ gross (`satir_toplami`). */
  readonly lineTotal: Kurus;
  readonly lineDiscountTotal: Kurus;
  /** The document discount as applied (an amount; a rate worked out). */
  readonly documentDiscount: Kurus;
  /** Line and document discounts (`iskonto_toplami`). */
  readonly discountTotal: Kurus;
  /** Σ base (`matrah`). */
  readonly base: Kurus;
  readonly otvTotal: Kurus;
  readonly otherTaxTotal: Kurus;
  readonly vatTotal: Kurus;
  readonly withholdingTotal: Kurus;
  readonly stopajTotal: Kurus;
  /** `base + otvTotal + otherTaxTotal + vatTotal` (`genel_toplam`). */
  readonly grandTotal: Kurus;
  /** `grandTotal − withholdingTotal − stopajTotal` (`odenecek_tutar`). */
  readonly payable: Kurus;
  /** The lira totals of a foreign-currency document with a rate; else null. */
  readonly inBase: BaseTotals | null;
  readonly issues: readonly TaxIssue[];
};

/** A VAT withholding share without its code (net to gross). */
type WithholdingShare = {
  readonly numerator: number;
  readonly denominator: number;
};

/** A freelance receipt (serbest meslek makbuzu) from its gross, or from the net to collect. */
type FreelanceReceiptInput = (
  { readonly gross: Kurus } | { readonly net: Kurus }
) & {
  readonly stopajRate: Pct2;
  readonly vatRate: Pct2;
  readonly withholding?: WithholdingShare | null;
};

/** A freelance receipt as calculated (rule 10). */
type FreelanceReceipt = {
  readonly gross: Kurus;
  readonly stopaj: Kurus;
  readonly vat: Kurus;
  readonly withholding: Kurus;
  /** `gross − stopaj + vat − withholding` (net tahsil). */
  readonly net: Kurus;
  /**
   * The net asked for minus the net reached; 0 unless no gross reaches it to the kuruş. From the
   * net, the gross is the smallest that reaches it, else the closest (the smaller of two as
   * close), over every gross from zero.
   */
  readonly difference: Kurus;
};

/** A deduction of an expense voucher besides the stopaj (borsa tescil, bağ-kur…). */
type VoucherDeductionInput = {
  /** GİB's tax type code (`8001`, `9021`…) or the program's own key. */
  readonly code: string | null;
  readonly rate: Pct2;
};

/**
 * An expense voucher (gider pusulası) from its gross, or from the net to pay. The stopaj and the
 * deductions together take at most 100 % of the gross; more is thrown (`RangeError`).
 */
type ExpenseVoucherInput = (
  { readonly gross: Kurus } | { readonly net: Kurus }
) & {
  readonly stopajRate: Pct2;
  readonly deductions?: readonly VoucherDeductionInput[];
};

/** An expense voucher as calculated (rule 11). */
type ExpenseVoucher = {
  readonly gross: Kurus;
  readonly stopaj: Kurus;
  /**
   * Each `round(gross × rate)`, in order, but never more than the gross has left after the stopaj
   * and the deductions before it: with rates of nearly 100 % in all, the roundings of a gross of
   * a few kuruş can add up to more than it (0,02 TL under three deductions of 33,33 % is 1 + 1 +
   * 0 kuruş), and the net stays at zero instead of going below it.
   */
  readonly deductions: readonly {
    readonly code: string | null;
    readonly rate: Pct2;
    readonly amount: Kurus;
  }[];
  /** `gross − stopaj − Σ deductions` (net ödenecek). */
  readonly net: Kurus;
  /** As a freelance receipt's: 0 unless no gross reaches the net asked for to the kuruş. */
  readonly difference: Kurus;
};

/** The three VAT rate tiers of the decision on VAT rates (2007/13033, article 1). */
type VatTier = "general" | "reduced_list_1" | "reduced_list_2";

/** A rate in force over a span of days, with the source it is read from. */
type DatedRate<Code extends string = string> = {
  readonly code: Code;
  readonly rate: Pct2;
  readonly validFrom: CalendarDate;
  /** Last day in force, or null while in force. */
  readonly validTo: CalendarDate | null;
  /** `TAX_SOURCES[].id`. */
  readonly source: string;
};

/** A document an official rate is read from. */
type TaxSource = {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  /** The Official Gazette's date and number, or the document's version. */
  readonly published: string;
  readonly url: string;
  readonly retrieved: CalendarDate;
};

/**
 * What a tax rule applies to (`vergi_kurali.kapsam`): one of the package's `TAX_SCOPES`
 * (`fatura`, `smm`, `gider_pusulasi`, `mustahsil`) or a sector package's own key, lower-case
 * letters, digits and `_`, starting with a letter, at most 40 characters.
 */
type TaxScope = string;

/** A deduction a rule's document takes besides the stopaj (borsa tescil, bağ-kur…). */
type TaxRuleDeduction = {
  /** GİB's tax type code (`8001`…) or the program's own key; null for none. */
  readonly code: string | null;
  readonly name: string;
  readonly rate: Pct2;
};

/**
 * A user's dated tax rule (`vergi_kurali`): the rates and withholding code a kind of document
 * takes under a condition (a customer type, a kind of service), from a day to a day.
 */
type TaxRule = {
  readonly scope: TaxScope;
  /** The condition's key (`kosul`); empty: every case without a rule of its own. */
  readonly condition: string;
  readonly name: string;
  readonly vatRate: Pct2 | null;
  readonly stopajRate: Pct2 | null;
  /** GİB's withholding code of the code list (`601`…; never 650, which GİB refuses). */
  readonly withholdingCode: string | null;
  /**
   * The withheld share the rule's documents carry (`3` and `10` for 601's 3/10), among those
   * GİB's schematron accepts with the code; both null for the code list's own share.
   */
  readonly withholdingNumerator?: number | null;
  readonly withholdingDenominator?: number | null;
  /** Deductions besides the stopaj (a producer receipt's), in order; at most 10. */
  readonly deductions?: readonly TaxRuleDeduction[];
  readonly validFrom: CalendarDate;
  readonly validTo: CalendarDate | null;
};

/** A field and what is wrong with it, in Turkish. */
type FieldProblem = { readonly field: string; readonly message: string };

/** The code tables a code map can point into (`@handijitcom/tr-codes`). */
type CodeType =
  | "unit"
  | "tax_type"
  | "exemption"
  | "withholding"
  | "payment_means"
  | "country"
  | "currency"
  | "transport_mode"
  | "packaging"
  | "incoterm";

export type {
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
};
