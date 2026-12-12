import type { TaxScope } from "../types";

const SCOPE_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

/** Whether a scope is a key: a lower-case letter, then letters, digits or `_`, at most 40. */
const isTaxScope = (value: unknown): value is TaxScope =>
  typeof value === "string" && SCOPE_PATTERN.test(value);

export default isTaxScope;
