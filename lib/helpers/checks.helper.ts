// Checks of a caller's numbers. A value of the wrong kind is a bug where it was made, so it is
// thrown there (in English) instead of being calculated with; what a user can type wrong is an
// issue of the result instead (TAX_TEXTS).

/** 100 % in hundredths of a percent (`Pct2`). */
const PCT_WHOLE = 10_000;

const describe = (value: unknown): string =>
  typeof value === "number" ? String(value) : typeof value;

/** A safe integer, at or above `min`; a TypeError or RangeError naming the caller and field. */
const integer = (
  caller: string,
  field: string,
  value: unknown,
  min = 0
): number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new TypeError(
      `${caller}: ${field} must be a safe integer, received ${describe(value)}`
    );
  }
  if (value < min) {
    throw new RangeError(
      `${caller}: ${field} must be at least ${String(min)}, received ${String(value)}`
    );
  }
  // -0 becomes 0, so no amount the package returns is a negative zero.
  return value + 0;
};

/** A percentage in hundredths of a percent, 0 to 100 %. */
const percentage = (caller: string, field: string, value: unknown): number => {
  const rate = integer(caller, field, value);
  if (rate > PCT_WHOLE) {
    throw new RangeError(
      `${caller}: ${field} must be at most 10000 (100 %), received ${String(rate)}`
    );
  }
  return rate;
};

/**
 * An ÖTV rate in hundredths of a percent, with no ceiling: ÖTV Kanunu 4760's (II) sayılı liste
 * sets 150 %, 170 % and 220 % on passenger cars. VAT, the discounts, the stopaj and the other
 * taxes stay `percentage`s.
 */
const taxRate = (caller: string, field: string, value: unknown): number =>
  integer(caller, field, value);

/** A fraction `numerator / denominator` between 0 and 1. */
const fraction = (
  caller: string,
  field: string,
  numerator: unknown,
  denominator: unknown
): { numerator: number; denominator: number } => {
  const top = integer(caller, `${field}.numerator`, numerator);
  const bottom = integer(caller, `${field}.denominator`, denominator, 1);
  if (top > bottom) {
    throw new RangeError(
      `${caller}: ${field} must not be above 1, received ${String(top)}/${String(bottom)}`
    );
  }
  return { numerator: top, denominator: bottom };
};

export { fraction, integer, PCT_WHOLE, percentage, taxRate };
