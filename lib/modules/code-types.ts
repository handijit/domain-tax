import { CODE_TABLES } from "../helpers/code-tables.helper";
import type { CodeType } from "../types";

/** The code types a code map can point into (`@handijitcom/tr-codes`' tables), in a stable order. */
const CODE_TYPES: readonly CodeType[] = Object.freeze(
  Object.keys(CODE_TABLES) as CodeType[]
);

export default CODE_TYPES;
