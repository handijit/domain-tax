import type { CalendarDate } from "@handijitcom/tr-codes";

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Whether text is a real calendar day `YYYY-MM-DD` from the year 1 on: the days
 * `@handijitcom/tr-codes` compares (`isInForce`), so a rule's span never breaks a lookup.
 */
const isDay = (value: unknown): value is CalendarDate => {
  if (typeof value !== "string") return false;
  const match = DAY_PATTERN.exec(value);
  if (match === null) return false;
  const [year, month, day] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  if (year < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC reads the years 0 to 99 as 1900 to 1999.
  date.setUTCFullYear(year);
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export default isDay;
