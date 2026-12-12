import { findCode } from "@handijitcom/tr-codes";

import { CODE_TABLES } from "../helpers/code-tables.helper";
import type { CodeType } from "../types";

/**
 * A code as its code type's table spells it (in force or not), or null when the table has no such
 * code. A withholding code is the code list's: 650, which GİB's code check refuses, is none.
 */
const canonicalCode = (codeType: CodeType, code: string): string | null =>
  findCode(CODE_TABLES[codeType], code)?.code ?? null;

export default canonicalCode;
