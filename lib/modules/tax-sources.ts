import type { TaxSource } from "../types";
import RATES_CHECKED_ON from "./rates-checked-on";

/**
 * Every document a rate of this package is read from: what, where it was published, where it was
 * read and when. A rate is never filled in from anywhere else (README, "Sources").
 */
const TAX_SOURCES: readonly TaxSource[] = Object.freeze(
  [
    {
      id: "bkk-2007-13033",
      title:
        "Mal ve Hizmetlere Uygulanacak Katma Değer Vergisi Oranlarının Tespitine İlişkin Karar (Karar Sayısı: 2007/13033), madde 1 ve 4",
      publisher: "Bakanlar Kurulu, Resmî Gazete",
      published: "30.12.2007, sayı 26742",
      url: "https://www.resmigazete.gov.tr/eskiler/2007/12/20071230-4.htm",
      retrieved: RATES_CHECKED_ON,
    },
    {
      id: "cbk-7346",
      title:
        "Mal ve Hizmetlere Uygulanacak Katma Değer Vergisi Oranlarının Tespitine İlişkin Kararda Değişiklik Yapılmasına Dair Karar (Karar Sayısı: 7346), madde 1 ve 3",
      publisher: "Cumhurbaşkanı, Resmî Gazete",
      published: "07.07.2023, sayı 32241",
      url: "https://www.resmigazete.gov.tr/eskiler/2023/07/20230707-11.pdf",
      retrieved: RATES_CHECKED_ON,
    },
  ].map((source) => Object.freeze(source))
);

export default TAX_SOURCES;
