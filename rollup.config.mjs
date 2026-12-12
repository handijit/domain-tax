import typescript from "@rollup/plugin-typescript";
import { dts } from "rollup-plugin-dts";

// One build per entry (section 21): no chunk is shared between entries. The SQLite entry reaches
// the pure entry by the published name, so a program that loads both has one `VERGI_TEXTS` and
// one copy of the calculation.
const ENTRIES = ["index", "sqlite"];

// The peers and this package's entries are never bundled.
const isExternal = (id) =>
  id === "@handijitcom/decimal" ||
  id === "@handijitcom/tr-codes" ||
  id === "@handijitcom/data" ||
  id.startsWith("@handijitcom/data/") ||
  id === "@handijitcom/domain-tax" ||
  id.startsWith("@handijitcom/domain-tax/");

// TypeScript alone downlevels to the tsconfig target; no Babel anywhere.
const ts = () =>
  typescript({ tsconfig: "./tsconfig.json", noEmitOnError: true });

const javascript = (entry) => ({
  input: `./lib/${entry}.ts`,
  external: isExternal,
  output: [
    { file: `./build/${entry}.mjs`, format: "es", sourcemap: true },
    {
      file: `./build/${entry}.cjs`,
      format: "cjs",
      exports: "named",
      sourcemap: true,
    },
  ],
  plugins: [ts()],
});

// One bundled declaration per entry, written twice: TypeScript reads the format of a
// declaration file from its extension, so the ESM entry needs a .d.mts next to the .d.ts.
const declarations = (entry) => ({
  input: `./lib/${entry}.ts`,
  external: isExternal,
  output: [
    { file: `./build/${entry}.d.ts`, format: "es" },
    { file: `./build/${entry}.d.mts`, format: "es" },
  ],
  plugins: [dts({ tsconfig: "./tsconfig.json" })],
});

export default [...ENTRIES.map(javascript), ...ENTRIES.map(declarations)];
