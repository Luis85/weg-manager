import type { DataAdapter } from "obsidian";
import { isFileGone } from "../../../application/notes/adapter";

type Entry = "file" | "folder" | "blocked" | "missing";
type StatEntry = (path: string) => Promise<Entry>;
type LoadNode = (module: "fs" | "path") => unknown;

const localBase = (adapter: DataAdapter) =>
  "getBasePath" in adapter && typeof adapter.getBasePath === "function"
    ? (adapter as DataAdapter & { getBasePath(): string }).getBasePath()
    : undefined;

const loadNode = (): LoadNode | undefined =>
  typeof window === "undefined" ? undefined : (window as { require?: LoadNode }).require;

const kindOf = (stats: import("node:fs").Stats): Entry => {
  if (stats.isSymbolicLink()) return "blocked";
  if (stats.isDirectory()) return "folder";
  return stats.isFile() ? "file" : "blocked";
};

const desktopStat = (base: string, load: LoadNode): StatEntry => {
  const { promises } = load("fs") as Pick<typeof import("node:fs"), "promises">;
  const { join } = load("path") as Pick<typeof import("node:path"), "join">;
  return async (path) => {
    const absolute = path === "/" ? base : join(base, ...path.split("/"));
    try {
      return kindOf(await promises.lstat(absolute));
    } catch (error) {
      if (isFileGone(error)) return "missing";
      throw error;
    }
  };
};

/** lstat keeps desktop symlinks and junctions distinct from real directories and files. */
export const restoreDisk = (
  adapter: DataAdapter,
): { readonly stat: StatEntry; readonly checkRoot: boolean } => {
  const base = localBase(adapter);
  if (base === undefined) {
    return {
      stat: async (path) => (await adapter.stat(path))?.type ?? "missing",
      checkRoot: false,
    };
  }
  const load = loadNode();
  return {
    stat: load === undefined ? () => Promise.resolve("blocked") : desktopStat(base, load),
    checkRoot: true,
  };
};
