import type { TaxIssueCode } from "../types";

/**
 * Every sentence the package shows a user, in Turkish, in one place. A program passes its own
 * words for any of them (`texts` of `calculateDocument` and the service); programmer errors
 * (a fraction where an integer belongs) stay English and are thrown, never shown.
 */
const TAX_TEXTS = {
  issues: {
    EXEMPTION_REQUIRED: "KDV oranı sıfır olan satıra istisna kodu girin.",
    EXEMPTION_UNKNOWN: "İstisna kodu GİB listesinde yok.",
    EXEMPTION_NOT_IN_FORCE: "İstisna kodu belgenin tarihinde geçerli değil.",
    EXEMPTION_WITH_VAT:
      "İstisna kodu yalnız KDV'si %0 olan satırda kullanılır.",
    SPECIAL_BASE_CODE_REQUIRED:
      "Özel matrahlı satıra özel matrah kodu girin (801–812).",
    SPECIAL_BASE_TOO_LARGE: "Özel matrah, satır tutarını aşamaz.",
    SPECIAL_BASE_DISCOUNT_TOO_LARGE:
      "Belge iskontosunun satıra düşen payı özel matrahı aşıyor.",
    SPECIAL_BASE_WITH_WITHHOLDING: "Özel matrahlı satırda tevkifat olmaz.",
    SPECIAL_BASE_WITH_TAX:
      "Özel matrahlı satırda ÖTV ya da KDV matrahına giren başka vergi olmaz.",
    WITHHOLDING_CODE_REQUIRED: "Tevkifatlı satıra tevkifat kodu girin.",
    WITHHOLDING_UNKNOWN: "Tevkifat kodu GİB listesinde yok.",
    WITHHOLDING_CODE_REJECTED:
      "GİB bu tevkifat kodunu e-belgede kabul etmiyor.",
    WITHHOLDING_NOT_IN_FORCE: "Tevkifat kodu belgenin tarihinde geçerli değil.",
    WITHHOLDING_FRACTION_MISMATCH:
      "Tevkifat oranı, GİB'in bu tevkifat kodu için kabul ettiği oranlardan biri olmalı.",
    WITHHOLDING_WITHOUT_VAT: "KDV'si olmayan satırda tevkifat olmaz.",
    OTV_CODE_REQUIRED: "ÖTV'li satıra ÖTV kodu girin.",
    OTV_CODE_UNKNOWN:
      "ÖTV kodu, GİB'in ÖTV listelerinden birinin kodu olmalı: 0071, 0073–0077 ya da 9077.",
    OTV_CODE_NOT_IN_FORCE: "ÖTV kodu belgenin tarihinde geçerli değil.",
    STOPAJ_CODE_UNKNOWN:
      "Stopaj kodu 0003 (gelir vergisi stopajı) ya da 0011 (kurumlar vergisi stopajı) olmalı.",
    STOPAJ_CODE_NOT_IN_FORCE: "Stopaj kodu belgenin tarihinde geçerli değil.",
    LINE_DISCOUNT_TOO_LARGE: "Satır iskontosu satır tutarını aşamaz.",
    DOCUMENT_DISCOUNT_TOO_LARGE: "Belge iskontosu satırların toplamını aşamaz.",
    OTV_EXCEEDS_AMOUNT: "Maktu ÖTV, KDV dahil satır tutarını aşıyor.",
    OTHER_TAX_EXCEEDS_AMOUNT:
      "Satırın KDV matrahına giren vergileri, KDV dahil satır tutarını aşıyor.",
    CURRENCY_UNKNOWN: "Para birimi tanınmıyor.",
    RATE_REQUIRED: "Dövizli belgeye kur girin.",
  } satisfies Record<TaxIssueCode, string>,
  rules: {
    scope: "Kuralın kapsamını seçin.",
    name: "Kurala bir ad verin.",
    rate: "Oran %0 ile %100 arasında olmalı.",
    validFrom: "Geçerlilik başlangıcını GG.AA.YYYY biçiminde girin.",
    validTo: "Geçerlilik bitişi başlangıçtan önce olamaz.",
    withholdingCode: "Tevkifat kodu GİB listesinde yok.",
    withholdingRejected: "GİB bu tevkifat kodunu e-belgede kabul etmiyor.",
    withholdingShare:
      "Tevkifat oranı, GİB'in bu tevkifat kodu için kabul ettiği oranlardan biri olmalı.",
    deductions: "Kurala en fazla 10 kesinti girin.",
    deductionName: "Kesintiye bir ad verin.",
    deductionCode: "Kesinti kodunu girin ya da boş bırakın.",
    deductionsTotal: "Stopaj ve kesintiler birlikte %100'ü aşamaz.",
    empty: "Kurala en az bir oran, kesinti ya da tevkifat kodu girin.",
    overlap:
      "Aynı kapsam ve koşulda bu tarihleri kapsayan başka bir kural var.",
    notFound: "Vergi kuralı bulunamadı.",
  },
  codeMap: {
    sourceSystem: "Kaynak sistemi girin.",
    codeType: "Kod türünü seçin.",
    sourceCode: "Kaynak kodu girin.",
    targetCode: "Hedef kod seçilen GİB listesinde yok.",
    notFound: "Kod eşlemesi bulunamadı.",
  },
};

/** The package's sentences. */
type TaxTexts = typeof TAX_TEXTS;

/** A program's words over some of the sentences: any group, any sentence. */
type TaxTextOverrides = {
  readonly [Group in keyof TaxTexts]?: Partial<TaxTexts[Group]>;
};

export type { TaxTextOverrides, TaxTexts };
export default TAX_TEXTS;
