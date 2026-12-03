import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "fflate";
import { normalizePath, type Plugin } from "vite";

const CONTRACT_NAME = /^DV-[^/]+\.md$/;
const CONTRACT_FOLDER = "contracts";
const GUIDE = "contracts-guide.md";

const packedModule = (docs: string, watch: (path: string) => void) => {
  const directory = `${docs}${CONTRACT_FOLDER}`;
  watch(directory);
  const names = readdirSync(directory)
    .filter((name) => CONTRACT_NAME.test(name))
    .toSorted();
  const paths = [GUIDE, ...names.map((name) => `${CONTRACT_FOLDER}/${name}`)];
  const contents = Object.fromEntries<string>(
    paths.map((path) => {
      const file = docs + path;
      watch(file);
      return [path === GUIDE ? "Dateivertraege.md" : path, readFileSync(file, "utf8")];
    }),
  );
  const packed = deflateSync(Buffer.from(JSON.stringify(contents)), { level: 9 });
  return [
    'import { inflateSync } from "fflate";',
    `const bytes = Uint8Array.from(atob(${JSON.stringify(Buffer.from(packed).toString("base64"))}), (byte) => byte.charCodeAt(0));`,
    "const documents = JSON.parse(new TextDecoder().decode(inflateSync(bytes)));",
    "const encoder = new TextEncoder();",
    "export const fileContractEntries = Object.entries(documents).map(([path, text]) => ({ path, bytes: encoder.encode(text) }));",
  ].join("\n");
};

/** Pack only the Markdown bundled by the lazy file-contract export. */
export const compactFileContracts = (root: string): Plugin => {
  const docs = `${normalizePath(resolve(root, "docs"))}/`;
  const entry = normalizePath(resolve(root, "src/application/notes/file-contract-sources.ts"));
  return {
    name: "weg-manager:compact-file-contracts",
    apply: "build",
    enforce: "pre",
    load(id) {
      if (id === entry) return packedModule(docs, (file) => this.addWatchFile(file));
    },
  };
};
