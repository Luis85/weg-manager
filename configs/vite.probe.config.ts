import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, normalizePath, type Plugin } from "vite";

/** Paths below resolve from the repository root, not from this folder. */
const ROOT = normalizePath(fileURLToPath(new URL("..", import.meta.url)));
const PROBE = "tests/e2e/probe-plugin";

const copyManifest = (): Plugin => ({
  name: "weg-manager:copy-probe-manifest",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "manifest.json",
      source: readFileSync(`${ROOT}${PROBE}/manifest.json`, "utf8"),
    });
  },
});

/**
 * `open-route.ts` takes the view type from the view's module, which imports the presentation; the
 * probe resolves that import to a stand-in with the type alone (`shell-view-type.ts`).
 */
const shellViewType = (): Plugin => ({
  name: "weg-manager:probe-shell-view-type",
  enforce: "pre",
  resolveId(id, importer) {
    return id === "./shell-view" && importer?.endsWith("/shell/open-route.ts") === true
      ? `${ROOT}${PROBE}/shell-view-type.ts`
      : null;
  },
});

/**
 * The probe runs the NoteStore contract (`contract-runner.ts`), whose cases import
 * `@effect/vitest` and `vitest`: both resolve to the shim with what the cases use.
 */
const contractShim = (): Plugin => ({
  name: "weg-manager:probe-contract-shim",
  enforce: "pre",
  resolveId(id) {
    return id === "@effect/vitest" || id === "vitest" ? `${ROOT}${PROBE}/contract-shim.ts` : null;
  },
});

/**
 * The e2e probe plugin: the real `NoteStore` adapter from `src/`, bundled with Effect into one
 * CommonJS `main.js` next to its manifest, so `wdio.conf.mts` can install it beside `dist/`. It is
 * never part of the plugin build.
 */
export default defineConfig({
  root: ROOT,
  plugins: [shellViewType(), contractShim(), copyManifest()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: `${PROBE}/dist`,
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    lib: { entry: `${PROBE}/main.ts`, formats: ["cjs"], fileName: () => "main.js" },
    rolldownOptions: {
      external: (id) => id === "obsidian",
      output: { exports: "default", codeSplitting: false },
    },
  },
});
