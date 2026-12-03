import { config } from "@teamwise/eslint-config/react-internal";

/** @type {import("eslint").Linter.Config} */
export default [
  { ignores: ["dist/**", "src/routeTree.gen.ts"] },
  ...config,
  {
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // A TanStack route file exports its Route object next to the components
    // it renders; the router plugin handles hot reloading for these files.
    files: ["src/routes/**/*.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
];
