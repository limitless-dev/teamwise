import path from "node:path";
import swc from "unplugin-swc";

/** Nest relies on decorator metadata, which esbuild does not emit; SWC does. */
export const swcPlugin = swc.vite({
  module: { type: "es6" },
  jsc: {
    target: "es2022",
    parser: { syntax: "typescript", decorators: true },
    transform: { legacyDecorator: true, decoratorMetadata: true },
    keepClassNames: true,
  },
});

export const alias = {
  // Test against the contracts' source, not its last build.
  "@teamwise/contracts": path.resolve(
    import.meta.dirname,
    "../../packages/contracts/src/index.ts"
  ),
};
