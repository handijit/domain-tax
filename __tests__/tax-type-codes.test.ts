import { findCode, TAX_TYPES } from "@handijitcom/tr-codes";
import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentLineInput, OtvInput } from "../lib/index";
import {
  OTV_TAX_TYPE_CODES,
  STOPAJ_TAX_TYPE_CODES,
} from "../lib/helpers/codes.helper";
import { p, pct, q, tl } from "./support/units";

// An e-document's ÖTV and stopaj subtotals carry GİB's tax type code (UBL-TR Kod Listeleri,
// section 1.9, `@handijitcom/tr-codes`' `TAX_TYPES`), and GİB refuses a code of the wrong kind. An
// ÖTV is under the code of the list its good is on, a stopaj under 0003 or 0011; anything else is
// an issue, checked on the document's day, and the amounts are calculated either way.

const DAY = "2026-11-12";

const line = (extra: Partial<DocumentLineInput> = {}): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(100),
  vatRate: pct(20),
  ...extra,
});

const percentOtv = (code: unknown): OtvInput =>
  ({ kind: "percent", rate: pct(10), code }) as OtvInput;

describe("the tax type codes of the ÖTV lists and the stopaj", () => {
  test("are GİB's: every ÖTV list and stopaj row of TAX_TYPES, and no other row", () => {
    const listed = (pattern: RegExp): string[] =>
      TAX_TYPES.filter((row) => pattern.test(row.shortName))
        .map((row) => row.code)
        .sort();
    // GİB's short names: "ÖTV 1.LİSTE" … "ÖTV 4.LİSTE", "ÖTV 3A LİSTE" … "ÖTV 3C LİSTE"; 4171's
    // is "PTR-DGZ ÖTV TEVKİFAT", a withholding.
    expect(listed(/^ÖTV \d[A-C]?\.? ?LİSTE$/)).toEqual(
      [...OTV_TAX_TYPE_CODES].sort()
    );
    expect([...OTV_TAX_TYPE_CODES].sort()).toEqual([
      "0071",
      "0073",
      "0074",
      "0075",
      "0076",
      "0077",
      "9077",
    ]);
    expect(findCode(TAX_TYPES, "9077")?.shortName).toBe("ÖTV 2.LİSTE");
    expect(findCode(TAX_TYPES, "0073")?.shortName).toBe("ÖTV 3.LİSTE");
    expect(listed(/STOPAJ/)).toEqual([...STOPAJ_TAX_TYPE_CODES].sort());
    expect([...STOPAJ_TAX_TYPE_CODES].sort()).toEqual(["0003", "0011"]);
  });

  test("an ÖTV without its code, or under a code of no ÖTV list, is an issue; its amount is still taken", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line({ otv: { kind: "percent", rate: pct(10) } }),
        line({ otv: percentOtv(null) }),
        line({ otv: { kind: "fixed", perUnit: p(5), code: "  " } }),
        line({ otv: percentOtv("0015") }),
        line({ otv: percentOtv(" xyz ") }),
        line({ otv: percentOtv("4171") }),
        line({ otv: percentOtv("0003") }),
      ],
    });
    expect(result.issues.map((x) => [x.code, x.line, x.field])).toEqual([
      ["OTV_CODE_REQUIRED", 0, "lines[0].otv.code"],
      ["OTV_CODE_REQUIRED", 1, "lines[1].otv.code"],
      ["OTV_CODE_REQUIRED", 2, "lines[2].otv.code"],
      ["OTV_CODE_UNKNOWN", 3, "lines[3].otv.code"],
      ["OTV_CODE_UNKNOWN", 4, "lines[4].otv.code"],
      ["OTV_CODE_UNKNOWN", 5, "lines[5].otv.code"],
      ["OTV_CODE_UNKNOWN", 6, "lines[6].otv.code"],
    ]);
    expect(result.issues[0]?.message).toBe("ÖTV'li satıra ÖTV kodu girin.");
    expect(result.issues[3]?.message).toBe(
      "ÖTV kodu, GİB'in ÖTV listelerinden birinin kodu olmalı: 0071, 0073–0077 ya da 9077."
    );
    expect(result.lines.map((x) => x.otv)).toEqual([
      tl(10),
      tl(10),
      tl(5),
      tl(10),
      tl(10),
      tl(10),
      tl(10),
    ]);
    // The rows keep what was given (trimmed), so the program can show where it is wrong.
    expect(
      result.taxes.filter((x) => x.type === "otv").map((x) => x.code)
    ).toEqual(["0003", "0015", "4171", "xyz", null, null]);
  });

  test("each ÖTV list's code passes, written as GİB writes it", () => {
    const codes = ["0071", "0073", "0074", "0075", "0076", "0077", " 9077 "];
    const result = calculateDocument({
      date: DAY,
      lines: codes.map((code) => line({ otv: percentOtv(code) })),
    });
    expect(result.issues).toEqual([]);
    expect(
      result.taxes.filter((x) => x.type === "otv").map((x) => x.code)
    ).toEqual(["0071", "0073", "0074", "0075", "0076", "0077", "9077"]);
  });

  test("a stopaj is under 0003 or 0011; another code is an issue, a blank one is 0003", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line({ stopajRate: pct(20), stopajCode: "0015" }),
        line({ stopajRate: pct(20), stopajCode: "0071" }),
        line({ stopajRate: pct(20), stopajCode: " 0011 " }),
        line({ stopajRate: pct(20), stopajCode: "" }),
        line({ stopajRate: pct(20) }),
        // Checked whenever given, as an exemption code is: the program's setup is wrong.
        line({ stopajCode: "9015" }),
      ],
    });
    expect(result.issues.map((x) => [x.code, x.line, x.field])).toEqual([
      ["STOPAJ_CODE_UNKNOWN", 0, "lines[0].stopajCode"],
      ["STOPAJ_CODE_UNKNOWN", 1, "lines[1].stopajCode"],
      ["STOPAJ_CODE_UNKNOWN", 5, "lines[5].stopajCode"],
    ]);
    expect(result.issues[0]?.message).toBe(
      "Stopaj kodu 0003 (gelir vergisi stopajı) ya da 0011 (kurumlar vergisi stopajı) olmalı."
    );
    expect(result.stopajTotal).toBe(tl(100));
    expect(
      result.taxes
        .filter((x) => x.type === "stopaj")
        .map((x) => [x.code, x.amount])
    ).toEqual([
      ["0003", tl(40)],
      ["0011", tl(20)],
      ["0015", tl(20)],
      ["0071", tl(20)],
    ]);
  });

  test("a code that is no text is thrown, as any code is", () => {
    expect(() =>
      calculateDocument({ date: DAY, lines: [line({ otv: percentOtv(73) })] })
    ).toThrow(/a code must be a string or null/);
    expect(() =>
      calculateDocument({
        date: DAY,
        lines: [line({ stopajRate: pct(20), stopajCode: 3 as never })],
      })
    ).toThrow(/a code must be a string or null/);
  });
});
