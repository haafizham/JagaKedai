import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...[
    ["src/lib/domain/**", ["node:*", "pg", "drizzle-orm", "**/db/**", "**/integrations/**", "**/application/**"]],
    ["src/components/**", ["pg", "drizzle-orm", "**/db/**", "**/application/**"]],
    ["src/lib/agent/**", ["**/db/**", "**/integrations/**", "**/executor/**"]],
  ].map(([files, group]) => ({
    files: [files],
    rules: { "no-restricted-imports": ["error", {patterns: [...group,"**/expected*", "**/legacy*", "**/eval/**", "**/checks/**"]}] }
  })),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
