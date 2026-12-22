import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },
  {
    files: ["src/sports/**", "src/tournament/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/server/*", "@/app/*", "react", "mongoose", "next/*"] },
      ],
    },
  },
  globalIgnores([
    "old_version/**",
    ".next/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
