import path from "node:path";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // One .env for the whole monorepo, at its root.
  const envDir = path.resolve(import.meta.dirname, "../..");
  const env = loadEnv(mode, envDir, "");

  // The browser only ever talks to this dev server, which forwards /api to
  // the backend. No cross-origin requests, so no CORS setup to get wrong.
  const proxy = {
    "/api": {
      target: `http://127.0.0.1:${env.APP_PORT || "4100"}`,
      changeOrigin: true,
    },
  };
  const port = Number(env.VITE_PORT || "5180");

  return {
    envDir,
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
        // The contracts package is consumed as source: no build step needed
        // for the web app to see a change.
        "@teamwise/contracts": path.resolve(
          import.meta.dirname,
          "../../packages/contracts/src/index.ts"
        ),
      },
    },
    // Loopback only: teamwise has no login.
    server: { host: "127.0.0.1", port, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port, strictPort: true, proxy },
    test: {
      environment: "jsdom",
      setupFiles: ["./vitest.setup.ts"],
      css: false,
    },
  };
});
