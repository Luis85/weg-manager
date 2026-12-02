import { clashKey } from "./notes";

const forbidden = /[<>:"\\|?*\p{Cc}\p{Surrogate}]|[. ]$/u;
const deviceName = /^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i;

const safeSegment = (part: string): boolean =>
  part !== "" &&
  !part.startsWith(".") &&
  part !== "__proto__" &&
  !forbidden.test(part) &&
  !deviceName.test(part);

/** A visible, portable vault-relative path, retained exactly as it was recorded. */
export const isSafeRestorePath = (path: string): boolean => path.split("/").every(safeSegment);

type Target = {
  readonly spelling: string;
  readonly children: Map<string, Target>;
  file: boolean;
};

const newTarget = (spelling: string): Target => ({ spelling, children: new Map(), file: false });

const includeFile = (root: Target, path: string): boolean => {
  let branch = root;
  for (const part of path.split("/")) {
    if (branch.file || !safeSegment(part)) return false;
    const key = clashKey(part);
    const child = branch.children.get(key) ?? newTarget(part);
    if (child.spelling !== part) return false;
    branch.children.set(key, child);
    branch = child;
  }
  if (branch.file || branch.children.size !== 0) return false;
  branch.file = true;
  return true;
};

/** Rejects aliases of files or of their parent folders on case-insensitive/NFC hosts. */
export const hasSafeRestoreLayout = (paths: readonly string[]): boolean => {
  const root = newTarget("");
  return paths.every((path) => includeFile(root, path));
};

/** Walks an already validated vault path before attempting any write. */
export const restorePathPrefixes = (path: string): string[] => {
  const prefixes: string[] = [];
  let prefix = "";
  for (const segment of path.split("/")) {
    prefix = prefix === "" ? segment : `${prefix}/${segment}`;
    prefixes.push(prefix);
  }
  return prefixes;
};

/** A different exact name may still collide on another supported filesystem. */
export const hasRestoreAlias = (siblings: readonly string[], target: string): boolean => {
  const key = clashKey(target);
  return siblings.some((path) => path !== target && clashKey(path) === key);
};
