import { asKurus, asPct2, mulDiv, percentOf } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import {
  calculateExpenseVoucher,
  calculateFreelanceReceipt,
} from "../lib/index";
import { seeded } from "./support/units";

// From the net, the gross is searched for around `net ÷ (1 − deductions)`. Each rounded share
// moves the net by up to half a kuruş, and that is divided by what the deductions leave, so how
// far to look grows with the number of shares and with 1 ÷ (1 − deductions). The references
// below work the net out on their own and look much further than the package does.

type Best = { gross: number; difference: number };

/** The best gross by brute force in [from, to]: the smallest exact, else the closest. */
const bruteForce = (
  net: number,
  from: number,
  to: number,
  forward: (gross: number) => number
): Best => {
  let best: Best | null = null;
  for (let gross = Math.max(0, from); gross <= to; gross += 1) {
    const difference = net - forward(gross);
    if (
      best === null ||
      Math.abs(difference) < Math.abs(best.difference) ||
      (Math.abs(difference) === Math.abs(best.difference) && gross < best.gross)
    ) {
      best = { gross, difference };
    }
  }
  return best as Best;
};

const voucherNet =
  (stopajRate: number, rates: readonly number[]) =>
  (gross: number): number =>
    rates.reduce(
      (rest, rate) => rest - percentOf(asKurus(gross), rate as Pct2),
      gross - percentOf(asKurus(gross), stopajRate as Pct2)
    );

const voucherTerms = (stopajRate: number, rates: readonly number[]) => ({
  stopajRate: asPct2(stopajRate),
  deductions: rates.map((rate) => ({ code: null, rate: asPct2(rate) })),
});

/** The voucher's answer and the brute force's over four times the window the package needs. */
const checkVoucher = (
  net: number,
  stopajRate: number,
  rates: readonly number[]
): void => {
  const left = 10_000 - stopajRate - rates.reduce((a, b) => a + b, 0);
  const centre = Math.round((net * 10_000) / left);
  const width = Math.ceil((4 * (rates.length + 1) * 10_000) / left) + 20;
  const expected = bruteForce(
    net,
    centre - width,
    centre + width,
    voucherNet(stopajRate, rates)
  );
  const voucher = calculateExpenseVoucher({
    net: asKurus(net),
    ...voucherTerms(stopajRate, rates),
  });
  expect({ gross: voucher.gross, difference: voucher.difference }).toEqual(
    expected
  );
  expect(voucher.net + voucher.difference).toBe(net);
};

describe("calculateExpenseVoucher from the net: many deductions", () => {
  const stopaj = 200;
  const ten = [20, 100, 100, 100, 50, 50, 50, 10, 10, 10];

  test("the reported case: 10 deductions of 7 % in all, 10.005,53 TL pays 9.305,11 TL", () => {
    expect(voucherNet(stopaj, ten)(1_000_553)).toBe(930_511);
    const voucher = calculateExpenseVoucher({
      net: asKurus(930_511),
      ...voucherTerms(stopaj, ten),
    });
    expect(voucher).toMatchObject({
      gross: 1_000_553,
      net: 930_511,
      difference: 0,
    });
    checkVoucher(930_511, stopaj, ten);
  });

  test("every gross from 10.000,00 TL up is found back from its net", () => {
    const random = seeded(7_007);
    for (let n = 0; n < 3000; n += 1) {
      const gross = random.int(1_000_000, 50_000_000);
      const net = voucherNet(stopaj, ten)(gross);
      const back = calculateExpenseVoucher({
        net: asKurus(net),
        ...voucherTerms(stopaj, ten),
      });
      expect(back.difference).toBe(0);
      expect(back.gross).toBeLessThanOrEqual(gross);
    }
  });

  test("stopaj 15 % with nine deductions of 9,05 %: each gross's net finds a gross", () => {
    const rates = Array.from({ length: 9 }, () => 905);
    const random = seeded(1_505);
    for (let n = 0; n < 2000; n += 1) {
      const gross = random.int(0, 10_000_000);
      const net = voucherNet(1500, rates)(gross);
      const back = calculateExpenseVoucher({
        net: asKurus(net),
        ...voucherTerms(1500, rates),
      });
      expect(back.difference).toBe(0);
      expect(back.gross).toBeLessThanOrEqual(gross);
    }
    checkVoucher(123_456, 1500, rates);
  });

  test("random deductions: the answer is the brute force's, reachable or not", () => {
    const random = seeded(31_337);
    for (let n = 0; n < 400; n += 1) {
      const count = random.int(0, 10);
      let room = 9_990;
      const stopajRate = random.int(0, 2) === 0 ? 0 : random.int(0, 2500);
      room -= stopajRate;
      const rates = Array.from({ length: count }, () => {
        const rate =
          random.int(0, 1) === 0 ? random.int(0, 300) : random.int(0, 1500);
        const taken = Math.min(rate, room);
        room -= taken;
        return taken;
      });
      const net =
        random.int(0, 3) === 0
          ? random.int(0, 2000)
          : random.int(0, 100_000_000);
      checkVoucher(net, stopajRate, rates);
    }
  });

  test("deductions that leave a kuruş or two in 100: the gross is found by its period", () => {
    // 99,99 % taken: 100,00 TL more gross pays one kuruş more, so the gross is far from the net.
    for (let net = 0; net <= 3; net += 1) checkVoucher(net, 5000, [4999]);
    // 99,98 % taken: not every net is reachable; the closest, the smaller of two as close.
    for (let net = 0; net <= 3; net += 1) checkVoucher(net, 9998, []);
    for (let net = 0; net <= 2; net += 1) checkVoucher(net, 2000, [3000, 4997]);
  });
});

describe("calculateFreelanceReceipt from the net: little left of the gross", () => {
  const receiptNet =
    (
      stopajRate: number,
      vatRate: number,
      numerator: number,
      denominator: number
    ) =>
    (gross: number): number => {
      const stopaj = percentOf(asKurus(gross), stopajRate as Pct2);
      const vat = percentOf(asKurus(gross), vatRate as Pct2);
      return gross - stopaj + vat - mulDiv(vat, numerator, denominator);
    };

  test("a 99,99 % stopaj: the gross is the brute force's", () => {
    const forward = receiptNet(9999, 0, 0, 1);
    for (let net = 0; net <= 3; net += 1) {
      const expected = bruteForce(net, 0, (net + 4) * 10_000, forward);
      const receipt = calculateFreelanceReceipt({
        net: asKurus(net),
        stopajRate: asPct2(9999),
        vatRate: asPct2(0),
      });
      expect({ gross: receipt.gross, difference: receipt.difference }).toEqual(
        expected
      );
    }
  });

  test("a withholding share is reduced first: 27/30 searches as 9/10 does", () => {
    const terms = { stopajRate: asPct2(10_000), vatRate: asPct2(1) };
    const nine = calculateFreelanceReceipt({
      net: asKurus(2),
      ...terms,
      withholding: { numerator: 9, denominator: 10 },
    });
    const forward = receiptNet(10_000, 1, 9, 10);
    expect(forward(nine.gross)).toBe(2);
    expect({ gross: nine.gross, difference: nine.difference }).toEqual(
      bruteForce(2, 0, nine.gross + 10, forward)
    );
    expect(
      calculateFreelanceReceipt({
        net: asKurus(2),
        ...terms,
        withholding: { numerator: 27, denominator: 30 },
      })
    ).toEqual(nine);
  });

  test("nets no gross reaches: the smallest closest gross, even at the far edge of the search", () => {
    // Each net lies between two that grosses give, and the closest grosses run from the edge of
    // the search's reach (`1 + 3 × whole ÷ per` kuruş around the estimate): a search with two
    // rounded shares for three (the first two), without its extra kuruş (the next two) or from
    // half its reach below the estimate (every one) returns a larger gross than the smallest.
    const cases = [
      [3_985_793, 9070, 1686, 2, 9, 17_783_124],
      [2_903_785, 8685, 2429, 1, 7, 8_548_080],
      [4_747_548, 820, 6438, 1, 11, 3_158_140],
      [30_131_464, 2127, 8194, 1, 13, 19_519_377],
      [707_367, 3546, 6013, 3, 8, 692_672],
    ] as const;
    for (const [
      net,
      stopajRate,
      vatRate,
      numerator,
      denominator,
      gross,
    ] of cases) {
      const forward = receiptNet(stopajRate, vatRate, numerator, denominator);
      const receipt = calculateFreelanceReceipt({
        net: asKurus(net),
        stopajRate: asPct2(stopajRate),
        vatRate: asPct2(vatRate),
        withholding: { numerator, denominator },
      });
      expect(receipt).toMatchObject({ gross, net: net - 1, difference: 1 });
      expect(bruteForce(net, gross - 500, gross + 500, forward)).toEqual({
        gross,
        difference: 1,
      });
    }
  });

  test("nets skipped after a long run of one net, high stopaj or high VAT: the brute force's answer", () => {
    // Where the net per kuruş of gross is small (a high stopaj) one net comes from a run of
    // grosses, and where it is large (a high VAT) nets are skipped; a net skipped right after a
    // long run has its closest grosses spread furthest from the estimate.
    const random = seeded(20_261_112);
    const shares = [
      [1, 11],
      [2, 9],
      [3, 8],
      [1, 7],
      [5, 13],
    ] as const;
    let checked = 0;
    for (let n = 0; n < 120; n += 1) {
      const highStopaj = random.int(0, 1) === 0;
      const stopajRate = highStopaj
        ? random.int(6000, 9500)
        : random.int(0, 3000);
      const vatRate = highStopaj
        ? random.int(1000, 6000)
        : random.int(4000, 10_000);
      const denominator = random.int(7, 13);
      const [numerator, over] =
        random.int(0, 1) === 0
          ? random.pick(shares)
          : [random.int(1, denominator - 1), denominator];
      const forward = receiptNet(stopajRate, vatRate, numerator, over);
      const per =
        10_000 * over - stopajRate * over + vatRate * (over - numerator);
      // The skipped nets of 3.000 grosses, the longest runs first.
      const skipped: { net: number; run: number }[] = [];
      let at = random.int(0, 20_000_000);
      let previous = forward(at);
      let runStart = at;
      for (const end = at + 3000; at < end; at += 1) {
        const next = forward(at + 1);
        if (next !== previous) {
          if (next - previous >= 2)
            skipped.push({ net: previous + 1, run: at + 1 - runStart });
          runStart = at + 1;
        }
        previous = next;
      }
      skipped.sort((a, b) => b.run - a.run);
      for (const { net } of skipped.slice(0, 4)) {
        const centre = Math.round((net * 10_000 * over) / per);
        const width = Math.ceil((12 * 10_000 * over) / per) + 20;
        const expected = bruteForce(
          net,
          centre - width,
          centre + width,
          forward
        );
        expect(expected.difference).not.toBe(0);
        const receipt = calculateFreelanceReceipt({
          net: asKurus(net),
          stopajRate: asPct2(stopajRate),
          vatRate: asPct2(vatRate),
          withholding: { numerator, denominator: over },
        });
        expect({
          gross: receipt.gross,
          difference: receipt.difference,
        }).toEqual(expected);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(400);
  });

  test("a search too large to be exact is thrown, not answered approximately", () => {
    expect(() =>
      calculateFreelanceReceipt({
        net: asKurus(100),
        stopajRate: asPct2(10_000),
        vatRate: asPct2(1),
        withholding: { numerator: 20, denominator: 21 },
      })
    ).toThrow(/leave too little of the gross/);
  });

  test("random terms: the answer is the brute force's", () => {
    const random = seeded(4_242);
    for (let n = 0; n < 300; n += 1) {
      const stopajRate = random.int(0, 9000);
      const vatRate = random.pick([0, 100, 1000, 2000, random.int(0, 10_000)]);
      const denominator = random.int(1, 10);
      const numerator = random.int(0, denominator);
      const forward = receiptNet(stopajRate, vatRate, numerator, denominator);
      const per =
        10_000 * denominator -
        stopajRate * denominator +
        vatRate * (denominator - numerator);
      const net =
        random.int(0, 3) === 0 ? random.int(0, 500) : random.int(0, 50_000_000);
      const centre = Math.round((net * 10_000 * denominator) / per);
      const width = Math.ceil((12 * 10_000 * denominator) / per) + 20;
      const receipt = calculateFreelanceReceipt({
        net: asKurus(net),
        stopajRate: asPct2(stopajRate),
        vatRate: asPct2(vatRate),
        withholding: { numerator, denominator },
      });
      expect({ gross: receipt.gross, difference: receipt.difference }).toEqual(
        bruteForce(net, centre - width, centre + width, forward)
      );
    }
  });
});
