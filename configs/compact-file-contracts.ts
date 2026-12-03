import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "fflate";
import { normalizePath, type Plugin } from "vite";

const CONTRACT_NAME = /^DV-[^/]+\.md$/;
const CONTRACT_FOLDER = "contracts/";
const GUIDE = "contracts-guide.md";
const IMPORT_ID = "virtual:weg-manager/contract-documents";
const MODULE_ID = `\0${IMPORT_ID}`;

const isContract = (path: string) =>
  path === GUIDE ||
  (path.startsWith(CONTRACT_FOLDER) && CONTRACT_NAME.test(path.slice(CONTRACT_FOLDER.length)));

const documentPath = (id: string, docs: string) => {
  if (!id.startsWith(docs) || !id.endsWith("?raw")) return undefined;
  const path = id.slice(docs.length, -"?raw".length);
  return isContract(path) ? path : undefined;
};

const packedModule = (docs: string, watch: (path: string) => void) => {
  const directory = `${docs}contracts`;
  watch(directory);
  const names = readdirSync(directory)
    .filter((name) => CONTRACT_NAME.test(name))
    .toSorted();
  const paths = [GUIDE, ...names.map((name) => `contracts/${name}`)];
  const contents = Object.fromEntries<string>(
    paths.map((path) => {
      const file = docs + path;
      watch(file);
      return [path, readFileSync(file, "utf8")];
    }),
  );
  const packed = deflateSync(Buffer.from(JSON.stringify(contents)), { level: 9 });
  return [
    'import { inflateSync } from "fflate";',
    `const bytes = Uint8Array.from(atob(${JSON.stringify(Buffer.from(packed).toString("base64"))}), (byte) => byte.charCodeAt(0));`,
    "export default JSON.parse(new TextDecoder().decode(inflateSync(bytes)));",
  ].join("\n");
};

/** Pack only the Markdown bundled by the lazy file-contract export. */
export const compactFileContracts = (root: string): Plugin => {
  const docs = `${normalizePath(resolve(root, "docs"))}/`;
  return {
    name: "weg-manager:compact-file-contracts",
    apply: "build",
    enforce: "pre",
    resolveId(id) {
      if (id === IMPORT_ID) return MODULE_ID;
    },
    load(id) {
      if (id === MODULE_ID) return packedModule(docs, (file) => this.addWatchFile(file));
      const path = documentPath(id, docs);
      if (path !== undefined)
        return `import documents from "${IMPORT_ID}"; export default documents[${JSON.stringify(path)}];`;
    },
  };
};
