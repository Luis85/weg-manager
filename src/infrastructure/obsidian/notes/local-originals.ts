import type { Stats } from "node:fs";
import { isFileGone } from "../../../application/notes/adapter";

type FS = {
  lstat(path: string): Promise<Stats>;
  realpath(path: string): Promise<string>;
  readFile(path: string): Promise<Uint8Array>;
  unlink(path: string): Promise<void>;
};

type Paths = Pick<typeof import("node:path"), "relative" | "isAbsolute" | "sep">;

const whenPresent = async <A>(read: () => Promise<A>): Promise<A | undefined> => {
  try {
    return await read();
  } catch (error) {
    if (isFileGone(error)) return undefined;
    throw error;
  }
};

const sameFile = (before: Stats, after: Stats): boolean =>
  before.dev === after.dev &&
  before.ino === after.ino &&
  before.size === after.size &&
  before.mtimeMs === after.mtimeMs &&
  before.ctimeMs === after.ctimeMs;

const sameBytes = (left: Uint8Array, right: Uint8Array): boolean =>
  left.length === right.length && left.every((byte, index) => byte === right[index]);

const rejected = () => new Error("The picked external original is no longer safe to move.");

/** Revalidates the picked original on disk before removing it after a confirmed vault copy. */
export const localOriginals = (vaultRoot: string, fs: FS, paths: Paths) => {
  const outside = (root: string, candidate: string): boolean => {
    const relative = paths.relative(root, candidate);
    return relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative);
  };
  const isOutside = async (file: string): Promise<boolean> => {
    const [root, resolved] = await Promise.all([fs.realpath(vaultRoot), fs.realpath(file)]);
    return outside(root, resolved);
  };
  const checkLocation = async (path: string) => {
    if (!outside(vaultRoot, path)) throw rejected();
    const stat = await whenPresent(() => fs.lstat(path));
    if (stat === undefined) return undefined;
    if (!stat.isFile() || !(await isOutside(path))) throw rejected();
    return stat;
  };
  return {
    movable: async (path: string): Promise<boolean> => {
      return checkLocation(path).then(
        (stat) => stat !== undefined,
        () => false,
      );
    },
    remove: async (path: string, expected: Uint8Array): Promise<void> => {
      const before = await checkLocation(path);
      if (before === undefined) return;
      if (before.size !== expected.length) throw rejected();
      const current = await whenPresent(() => fs.readFile(path));
      if (current === undefined) return;
      if (!sameBytes(current, expected)) throw rejected();
      const after = await whenPresent(() => fs.lstat(path));
      if (after === undefined) return;
      if (!after.isFile() || !sameFile(before, after)) throw rejected();
      await whenPresent(() => fs.unlink(path));
    },
  };
};
