import { fileURLToPath } from "node:url";

import { library } from "@handijitcom/config/vitest";
import { mergeConfig } from "vitest/config";

const lib = fileURLToPath(new URL("./lib/", import.meta.url));

// Every test runs in node (node:sqlite in memory for the SQLite entry), at 100 % coverage. The
// logic-free entry barrels and the type-only files are measured by the surface tests.
export default mergeConfig(
  library({
    barrels: ["lib/index.ts", "lib/sqlite.ts", "lib/types/**"],
  }),
  {
    // The brute-force net to gross searches take a second here and over five on a CI runner.
    test: { testTimeout: 30_000 },
    resolve: {
      // The published names of this package's entries point at their barrels, as in
      // tsconfig.json.
      alias: [
        {
          find: /^@handijitcom\/domain-tax$/,
          replacement: `${lib}index.ts`,
        },
        {
          find: /^@handijitcom\/domain-tax\/(.+)$/,
          replacement: `${lib}$1.ts`,
        },
      ],
    },
  }
);
