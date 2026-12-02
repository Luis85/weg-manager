import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "fflate";
import { normalizePath, type Plugin } from "vite";

const CONTRACT_IMPORT = /^(?:contracts\/DV-[^/]+\.md|contracts-guide\.md)\?raw$/;

/** Pack only the Markdown bundled by the lazy file-contract export. */
export const compactFileContracts = (root: string): Plugin => {
  const docs = `${normalizePath(resolve(root, "docs"))}/`;
  return {
    name: "weg-manager:compact-file-contracts",
    apply: "build",
    enforce: "pre",
    load(id) {
      if (!id.startsWith(docs) || !CONTRACT_IMPORT.test(id.slice(docs.length))) return;
      const file = id.slice(0, -"?raw".length);
      this.addWatchFile(file);
      const packed = Buffer.from(deflateSync(readFileSync(file), { level: 9 })).toString("base64");
      return [
        'import { inflateSync } from "fflate";',
        `const bytes = Uint8Array.from(atob(${JSON.stringify(packed)}), (byte) => byte.charCodeAt(0));`,
        'export default new TextDecoder("utf-8", { ignoreBOM: true }).decode(inflateSync(bytes));',
      ].join("\n");
    },
  };
};
