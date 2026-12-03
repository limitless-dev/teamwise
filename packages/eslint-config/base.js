import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-plugin-turbo";
import tseslint from "typescript-eslint";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";

/**
 * A shared ESLint configuration for the repository.
 *
 * @type {import("eslint").Linter.Config}
 * */
export const config = [
  js.configs.recommended,
  eslintConfigPrettier,
  eslintPluginPrettierRecommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      turbo: turboPlugin,
    },
    rules: {
      ...(turboPlugin.configs.recommended?.rules || {}),
      "turbo/no-undeclared-env-vars": "warn",
    },
  },
  {
    ignores: [
      "dist/**",
      "eslint.config.js",
      "eslint.config.mjs",
      "postcss.config.mjs",
      "prettier.config.js",
      "vitest.setup.ts",
      "vite.config.ts",
      "tailwind.config.ts",
      "playwright.config.ts",
    ],
  },
];
