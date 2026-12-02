import { Effect } from "effect";
import { zipSync } from "fflate";
import { clashKey } from "../../domain/notes";
import { InvalidArchiveError } from "./errors";

type Entry = { readonly path: string; readonly bytes: Uint8Array };

export const MAX_CLASSIC_ZIP_SIZE = 0xffffffff;
const MAX_ENTRIES = 0xffff;
const encoder = new TextEncoder();
const deviceName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

const portableSegment = (part: string): boolean =>
  part !== "" &&
  part !== "__proto__" &&
  !/[<>:"\\|?*]|[. ]$/.test(part) &&
  !deviceName.test(part) &&
  [...part].every((letter) => letter.charCodeAt(0) >= 32);

const parentPaths = (path: string): string[] => {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
};

const portableFolders = (entries: readonly Entry[]): boolean => {
  const folders = new Map<string, string>();
  for (const { path } of entries) {
    for (const folder of parentPaths(path)) {
      const key = clashKey(folder);
      const existing = folders.get(key);
      if (existing !== undefined && existing !== folder) return false;
      folders.set(key, folder);
    }
  }
  return true;
};

const portableLayout = (entries: readonly Entry[]): boolean => {
  const keys = new Set(entries.map(({ path }) => clashKey(path)));
  if (keys.size !== entries.length) return false;
  if ([...keys].some((key) => parentPaths(key).some((folder) => keys.has(folder)))) return false;
  return portableFolders(entries);
};

const fitsClassicZip = (entries: readonly Entry[]): boolean => {
  let length = 22;
  for (const { path, bytes } of entries) {
    if (!path.split("/").every(portableSegment)) return false;
    const nameSize = encoder.encode(path).length;
    if (nameSize > MAX_ENTRIES) return false;
    length += bytes.length + 76 + 2 * nameSize;
    if (length >= MAX_CLASSIC_ZIP_SIZE) return false;
  }
  return true;
};

const validEntries = (entries: readonly Entry[]): boolean =>
  entries.length > 0 &&
  entries.length < MAX_ENTRIES &&
  portableLayout(entries) &&
  fitsClassicZip(entries);

/** Independent files in a classic ZIP. Byte payloads are passed through without conversion. */
export const zipArchive = (entries: readonly Entry[]) =>
  Effect.try({
    try: () => {
      if (!validEntries(entries)) throw new Error("Invalid ZIP entries.");
      const files = Object.fromEntries(entries.map(({ path, bytes }) => [path, bytes]));
      return zipSync(files, { level: 0, mtime: new Date(1980, 0, 1) });
    },
    catch: () => new InvalidArchiveError(),
  });
