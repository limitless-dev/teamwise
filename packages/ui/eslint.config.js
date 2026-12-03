import { config } from "@teamwise/eslint-config/react-internal";

/** @type {import("eslint").Linter.Config} */
export default [
  ...config,
  {
    // shadcn components export their style variants next to the component.
    rules: { "react-refresh/only-export-components": "off" },
  },
];
