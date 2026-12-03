import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig, type Plugin } from "vite";
import { bundledPackages } from "../scripts/bundled-packages.mjs";
import { PACKAGES_FILE } from "../scripts/third-party-notices.mjs";
import { compactFileContracts } from "./compact-file-contracts.ts";
import { pluginBuildProfile } from "./plugin-build-profile.ts";
import { sharedConfig } from "./vite.shared.ts";

/** Paths below resolve from the repository root, not from this folder. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

const HOST_EXTERNALS = [/^obsidian$/, /^electron$/, /^@codemirror\//, /^@lezer\//, /^node:/];
const BUILTINS = new Set(builtinModules);

const isExternal = (id: string): boolean =>
  BUILTINS.has(id) || HOST_EXTERNALS.some((pattern) => pattern.test(id));

/** Puts the install manifest beside the bundle and marks a private bundle after rendering. */
const installMetadata = (profile: ReturnType<typeof pluginBuildProfile>): Plugin => ({
  name: "weg-manager:install-metadata",
  enforce: "post",
  generateBundle(_options, bundle) {
    if (profile.banner !== undefined) {
      const entry = bundle["main.js"];
      if (entry?.type !== "chunk") this.error("The private pilot build has no main.js chunk");
      entry.code = `${profile.banner}\n${entry.code}`;
    }
    this.emitFile({
      type: "asset",
      fileName: "manifest.json",
      source: profile.manifest,
    });
  },
});

export default defineConfig(({ mode }) => {
  const profile = pluginBuildProfile(mode, readFileSync(`${ROOT}manifest.json`, "utf8"));
  return mergeConfig(sharedConfig({ mode }), {
    root: ROOT,
    // Records which packages the production bundle holds, for THIRD-PARTY-NOTICES.txt.
    plugins: [
      installMetadata(profile),
      ...(mode === "development" ? [] : [compactFileContracts(ROOT)]),
      bundledPackages({ outFile: `${ROOT}${PACKAGES_FILE}`, enabled: profile.recordPackages }),
    ],
    build: {
      outDir: profile.outDir,
      emptyOutDir: true,
      target: "es2022",
      minify: mode !== "development",
      sourcemap: mode === "development" ? "inline" : false,
      cssCodeSplit: false,
      lib: {
        entry: "src/main.ts",
        formats: ["cjs"],
        fileName: () => "main.js",
        cssFileName: "styles",
      },
      rolldownOptions: {
        external: isExternal,
        output: { exports: "default", codeSplitting: false },
      },
    },
  });
});
