import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import pluginReact from "eslint-plugin-react";
import pluginReactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

import importPlugin from "eslint-plugin-import";
import jsxA11yPlugin from "eslint-plugin-jsx-a11y";
import reactRefreshPlugin from "eslint-plugin-react-refresh";
import unicornPlugin from "eslint-plugin-unicorn";
import tsParser from "@typescript-eslint/parser";

import { config as baseConfig } from "./base.js";
import { fixupPluginRules } from "@eslint/compat";

const patchedImportPlugin = fixupPluginRules(importPlugin);

export const config = [
  // 1) core + prettier + turbo, TS recommended (from base.js)
  ...baseConfig,

  // 2) JS recommended + disable Prettier conflicts
  js.configs.recommended,
  eslintConfigPrettier,

  // 3) TS “recommended + type-checked”
  ...tseslint.configs.recommendedTypeChecked,
  {
    name: "react-typescript-customizations",
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { modules: true },
        ecmaVersion: "latest",
        project: "./tsconfig.json",
      },
      globals: {
        ...globals.builtin,
        ...globals.browser,
        ...globals.es2025,
      },
    },
    plugins: {
      import: patchedImportPlugin,
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    settings: {
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: "./tsconfig.json",
        },
      },
    },
    rules: {
      "@typescript-eslint/adjacent-overload-signatures": "error",
      "@typescript-eslint/array-type": ["error", { default: "generic" }],
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      // "@typescript-eslint/explicit-function-return-type": "error",
      "@typescript-eslint/explicit-member-accessibility": "error",
      // "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/no-confusing-void-expression": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/no-require-imports": "error",
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/no-useless-empty-export": "error",
      "@typescript-eslint/prefer-enum-initializers": "error",
      "@typescript-eslint/prefer-readonly": "error",
      "no-return-await": "off",
      "@typescript-eslint/return-await": "error",
      "@typescript-eslint/only-throw-error": [
        "error",
        {
          allow: ["Redirect"],
          allowThrowingAny: false,
          allowThrowingUnknown: false,
        },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "import/no-anonymous-default-export": "error",
    },
  },

  // 4) React flat-recommended + Hooks
  pluginReact.configs.flat.recommended,
  {
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      globals: {
        ...globals.serviceworker,
        ...globals.browser,
      },
    },
  },
  {
    plugins: { "react-hooks": pluginReactHooks },
    settings: { react: { version: "detect" } },
    rules: {
      ...pluginReactHooks.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "@typescript-eslint/no-floating-promises": "error",
    },
  },

  // 5) React-Refresh (from Admin)
  {
    plugins: { "react-refresh": reactRefreshPlugin },
    rules: {
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },

  // 6) Accessibility (from Admin)
  {
    name: "react-jsx-a11y",
    ...jsxA11yPlugin.flatConfigs.recommended,
    plugins: { "jsx-a11y": jsxA11yPlugin },
    rules: {
      "jsx-a11y/alt-text": ["error", { elements: ["img"], img: ["Image"] }],
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
    },
  },

  // 7) Unicorn (from Admin)
  {
    name: "react-unicorn",
    plugins: { unicorn: unicornPlugin },
    rules: {
      "unicorn/custom-error-definition": "error",
      "unicorn/empty-brace-spaces": "error",
      "unicorn/no-array-for-each": "off",
      "unicorn/no-array-reduce": "off",
      "unicorn/no-console-spaces": "error",
      "unicorn/no-null": "off",
      "unicorn/filename-case": "off",
      // unicorn 73 renamed prevent-abbreviations to name-replacements; the
      // options schema is unchanged.
      "unicorn/name-replacements": [
        "error",
        {
          replacements: {
            db: false,
            // "Repository" is a glossary term (see GLOSSARY.md); never "repo".
            repository: false,
            arg: false,
            args: false,
            env: false,
            fn: false,
            func: { fn: true, function: false },
            prop: false,
            props: false,
            ref: false,
            refs: false,
          },
          ignore: ["semVer", "SemVer"],
          checkFilenames: false,
        },
      ],
    },
  },
];
