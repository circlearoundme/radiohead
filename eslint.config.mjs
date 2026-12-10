import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored PDF.js worker bundle:
    "public/pdf.worker.min.mjs",
  ]),
  {
    // The repository has no formatter, so these two rules are the only
    // mechanical guard on whitespace and import statements. Both had already
    // drifted by the time they were added: 21 files carried a double blank line
    // and 14 imported the same module twice.
    rules: {
      "no-multiple-empty-lines": ["error", { max: 1, maxEOF: 1 }],
      "no-duplicate-imports": "error",
    },
  },
]);

export default eslintConfig;
