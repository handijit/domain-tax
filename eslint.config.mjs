import { library, patterns } from "@handijitcom/config/eslint";

// One layer per entry (section 21): where its code runs decides what it may import, and
// scripts/verify-build.mjs checks the same on the built files.
const PURE_FILES = [
  "lib/index.ts",
  "lib/modules/**/*.ts",
  "lib/helpers/**/*.ts",
  "lib/types/**/*.ts",
];

export default [
  ...library({
    rootDir: import.meta.dirname,
    react: false,
    layers: {
      // The pure entry loads in every process: main, the data process, a preload and a page.
      index: {
        environment: "shared",
        files: PURE_FILES,
        zod: "forbid",
        restrict: [
          {
            group: [
              "@handijitcom/domain-tax",
              "@handijitcom/domain-tax/*",
              "@handijitcom/data",
              "@handijitcom/data/*",
            ],
            message:
              "The pure entry stands alone: no other entry, and no @handijitcom/data (an optional peer of the SQLite entry only).",
          },
        ],
      },
      // The data process (Electron's utility process, or Node in a test): the company file.
      sqlite: {
        environment: "main",
        zod: "forbid",
        restrict: [
          {
            group: ["../modules/*", "../helpers/*", "../types", "../index"],
            message:
              "Import the pure entry by its published name: @handijitcom/domain-tax.",
          },
          {
            ...patterns.electron,
            message:
              "The package never imports Electron: the program opens the file and passes its context in.",
          },
        ],
      },
    },
  }),
  {
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
];
