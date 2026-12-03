import { defineConfig } from "vitest/config";

import { alias, swcPlugin } from "./vitest.shared.mts";

/** Tests that need the Postgres and Redis containers (`pnpm docker:up`). */
export default defineConfig({
  plugins: [swcPlugin],
  resolve: { alias },
  test: {
    environment: "node",
    include: ["test/**/*.e2e-spec.ts"],
    globalSetup: ["./test/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
