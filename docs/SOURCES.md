# Sources

Every rate, rule and code this package uses is read from an official primary source: the
Official Gazette (Resmî Gazete), the legislation database (mevzuat.gov.tr) or the Revenue
Administration (Gelir İdaresi Başkanlığı, GİB). Rates are dated data, never constants: each row
has the day it comes into force, the day it leaves it (or none while in force) and the id of the
source below (`TAX_SOURCES` in the code). Read on **12 November 2026** (`RATES_CHECKED_ON`).

A rate that could not be read from a primary source is **not shipped**: the program's user
keeps it in a dated tax rule (`tax_rule`), and the document calculation takes it as input.

## VAT rates (KDV)

| Id               | Source                                                                                                                                                                                                                                               | What is read                                                                                                                                                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —                | Katma Değer Vergisi Kanunu (3065), madde 28 — <https://www.mevzuat.gov.tr/mevzuatmetin/1.5.3065.pdf>                                                                                                                                                 | The authority: the President (formerly the Council of Ministers) sets the rates by decision. The law's own %10 is the base the decisions change                                                                                               |
| `bkk-2007-13033` | Mal ve Hizmetlere Uygulanacak Katma Değer Vergisi Oranlarının Tespitine İlişkin Karar, Karar Sayısı 2007/13033, Resmî Gazete 30.12.2007, sayı 26742 — <https://www.resmigazete.gov.tr/eskiler/2007/12/20071230-4.htm>                                | Article 1/1: (a) %18 for everything outside the lists, (b) %1 for list (I), (c) %8 for list (II). Article 4: in force the day after its publication (31.12.2007), with named exceptions for leasing and a few list (II) items from 01.01.2008 |
| `cbk-7346`       | Mal ve Hizmetlere Uygulanacak Katma Değer Vergisi Oranlarının Tespitine İlişkin Kararda Değişiklik Yapılmasına Dair Karar, Karar Sayısı 7346, Resmî Gazete 07.07.2023, sayı 32241 — <https://www.resmigazete.gov.tr/eskiler/2023/07/20230707-11.pdf> | Article 1: "%18" → "%20" in (a), "%8" → "%10" in (c). Article 3: in force on the third day after its publication (10.07.2023). (b) %1 is not changed                                                                                          |

Hence `VAT_RATES`:

| Tier             | Rate | From       | To         |
| ---------------- | ---- | ---------- | ---------- |
| `general`        | %18  | 2007-12-31 | 2023-07-09 |
| `general`        | %20  | 2023-07-10 | —          |
| `reduced_list_1` | %1   | 2007-12-31 | —          |
| `reduced_list_2` | %8   | 2007-12-31 | 2023-07-09 |
| `reduced_list_2` | %10  | 2023-07-10 | —          |

Open point: mevzuat.gov.tr does not publish a consolidated text of decision 2007/13033, so the
open ends above say "no change to the three rates was found up to 12.11.2026", not "a consolidated
text was read". Which list a good or service is on (and the changes to the lists' contents since 2007) is not here at all: the product's VAT rate is the user's data.

## GİB codes

Tax type codes (`0015` KDV, `0003` GV stopajı, `0011` KV stopajı, ÖTV lists `0071`…`0077`), VAT
withholding codes with their shares (`601`…`627`, `801`…`825`), exemption reason codes, unit,
payment means, country and currency codes all come from `@handijitcom/tr-codes`, which reads them
from GİB's UBL-TR code lists (UBL-TR Kod Listeleri V 1.43, 27.07.2026) and e-invoice package; its
own `SOURCES` table lists them. This package never copies a code.

## Special VAT base (özel matrah)

Read on **22 December 2026**. The law is quoted from mevzuat.gov.tr's text, the tebliğ from its
consolidated text there.

- **Gold (23/e).** Katma Değer Vergisi Kanunu (3065), madde 23/e —
  <https://www.mevzuat.gov.tr/MevzuatMetin/1.5.3065.doc>: "Altından mamül veya altın ihtiva eden
  ziynet eşyaları ile sikke altınların teslim ve ithalinde matrah, külçe altın bedeli düşüldükten
  sonra kalan miktardır." KDV Genel Uygulama Tebliği III/A-4.2.1 —
  <https://www.mevzuat.gov.tr/File/GeneratePdf?mevzuatNo=19631&mevzuatTur=Teblig&mevzuatTertip=5>:
  the bullion's value is taken off the sale price at Borsa İstanbul's closing price of the last
  business day with trading, by the good's fineness. Silver: III/A-4.2.2, the same.
- **The VAT rate on gold.** The general rate. Vergi Usul Kanunu Genel Tebliği (Sıra No: 379), section 1 —
  <https://mevzuat.gov.tr/anasayfa/MevzuatFihristDetayIframe?MevzuatNo=11877&MevzuatTertip=5&MevzuatTur=9>:
  jewellery made of or holding gold or silver and coined gold and silver are "genel oranda (%18) katma
  değer vergisine tabi", on what is left after the bullion's value. The general rate is %20 since
  10.07.2023 (`cbk-7346`); neither list of decision 2007/13033, as first published, names gold,
  jewellery or coins. The labour a maker charges for working somebody's gold is taxed by itself (KDV
  Genel Uygulama Tebliği III/A-4.2.1).
- **Second-hand vehicles and real estate (23/f).** The law's madde 23/f: "matrah, alış bedeli
  düşüldükten sonra kalan tutardır", for a dealer's good bought from someone who is no VAT payer (or
  under an exemption) and not changed in its essence. Tebliğ III/A-4.9, example 1: bought for
  32.000 TL, sold for 40.000 TL before VAT, VAT on 8.000 TL (a test). Who may use it is the
  program's rule.
- **Discounts.** Madde 25/a and tebliğ III/A-6.1: a discount shown on the invoice is not in the
  matrah. The base being the price less a fixed value, a document discount comes off it whole.
- **Withholding.** Neither text joins it to a special base. GİB's e-invoice schematron (package as
  in "Rounding", `UBL-TR_Common_Schematron.xml`) takes codes 801–812 only on an invoice of type
  `OZELMATRAH`, `IADE` or `SGK` (`TaxExemptionReasonCodeCheck`) and no `WithholdingTaxTotal` on
  `OZELMATRAH` (`GeneralWithholdingTaxTotalCheck`): refused here.
- **On the e-invoice.** GİB's sample `OZELMATRAH.xml`
  (<https://ebelge.gib.gov.tr/dosyalar/kilavuzlar/UBL-TR1.2.1_Paketi.zip>): the VAT `TaxSubtotal`
  has the special base as `TaxableAmount` and the code as `TaxExemptionReasonCode`, while
  `LineExtensionAmount` is the line's whole amount.
- **Not found in these texts, so not a rule here:** the matrah of a sale below the bullion's value or
  the purchase price, and ÖTV or another tax of the VAT base on such a line. For a price clearly below
  the market with no good reason, madde 27 and tebliğ III/A-7 take the emsal bedeli as the matrah; they
  do not say what that means for a special base. The VAT rate is the line's input.

## Rounding

- Every rounding is the data contract's: half away from zero, once, on the exact result
  (`@handijitcom/decimal`, data contract §4.2). No official source sets a different rule for the
  amounts on an invoice.
- **The e-document's VAT per rate (rule 6, `vatRounding: "rateTotal"`).** GİB's e-invoice package
  (e-FaturaPaketi, <https://ebelge.gib.gov.tr/dosyalar/kilavuzlar/e-FaturaPaketi%20(29).zip>,
  `schematron/UBL-TR_Common_Schematron.xml` and `UBL-TR_Main_Schematron.xml`) holds no assertion
  that ties a `TaxSubtotal`'s `TaxAmount` to its `TaxableAmount × Percent`, per line or per rate;
  the UBL-TR common elements guide (UBL-TR Ortak Elemanlar V 0.7, in
  <https://ebelge.gib.gov.tr/dosyalar/kilavuzlar/UBLTR_1.2.1_Kilavuzlar.zip>) defines
  `LegalMonetaryTotal` with a `PayableRoundingAmount` and no arithmetic rule. So rounding each
  line (the default, `line`) is valid, and `rateTotal` is the engine specification's rule 6, to be
  chosen per integrator. The integrator's own tolerance is still to be confirmed (specification
  §13 item 3).
- **VAT-inclusive prices (rule 7).** The VAT inside the amount is `round(amount × r / (1 + r))`
  and the base is the rest; at an exact half kuruş the VAT takes it. This is Stok Takip 1.0's
  rule, kept so its documents migrate to the same totals (parity tests).

## Not shipped (input or the user's rule)

| What                                                                                        | Primary source                                                                                                                                                                                                                     | Why not shipped                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Income tax withholding (stopaj) rates of GVK article 94 (serbest meslek %20 and the others) | Gelir Vergisi Kanunu (193), madde 94 — <https://www.mevzuat.gov.tr/mevzuatmetin/1.4.193.pdf>; rates set by Karar 2009/14592, Resmî Gazete 03.02.2009, sayı 27130 — <https://www.resmigazete.gov.tr/eskiler/2009/02/20090203-3.htm> | The decision has been amended several times since; its consolidated text is not on mevzuat.gov.tr, and the amendments were not all read. A stopaj rate is the line's input or the user's dated rule (`vergi_rule.stopaj_rate`) |
| ÖTV rates and fixed amounts                                                                 | Özel Tüketim Vergisi Kanunu (4760) and its lists, changed by presidential decisions                                                                                                                                                | Changed often, per good; the line takes `otv` as input                                                                                                                                                                         |
| Late payment interest (gecikme faizi), İYS                                                  | —                                                                                                                                                                                                                                  | Not this package's work (catalog row: document calculation and dated tax rules)                                                                                                                                                |
