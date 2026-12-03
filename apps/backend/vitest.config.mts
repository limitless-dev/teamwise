import { defineConfig } from "vitest/config";

import { alias, swcPlugin } from "./vitest.shared.mts";

export default defineConfig({
  plugins: [swcPlugin],
  resolve: { alias },
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
  },
});
