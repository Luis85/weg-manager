import {
  classifyChatAuth,
  parseChatVersion,
  type ChatProbeAuth,
  type ChatProbeReport,
} from "../../../application/chat";
import type { ChatCliRun } from "./probe-process";

type Paths = Pick<
  typeof import("node:path"),
  "delimiter" | "sep" | "isAbsolute" | "basename" | "dirname" | "join" | "relative" | "resolve"
>;
type Files = {
  readonly realpath: (path: string) => Promise<string>;
  readonly lstat: (path: string) => Promise<{ isFile(): boolean; isSymbolicLink(): boolean }>;
  readonly readlink: (path: string) => Promise<string>;
  readonly access: (path: string, mode: number) => Promise<void>;
  readonly open: (
    path: string,
    flags: "r",
  ) => Promise<{
    readonly read: (
      buffer: Uint8Array,
      offset: number,
      length: number,
      position: number,
    ) => Promise<{ bytesRead: number }>;
    readonly close: () => Promise<void>;
  }>;
  readonly mkdtemp: (prefix: string) => Promise<string>;
  readonly rmdir: (path: string) => Promise<void>;
};

export type DesktopChatHost = {
  readonly platform: "win32" | "darwin" | "linux";
  readonly environment: NodeJS.ProcessEnv;
  readonly temporaryRoot: string;
  readonly paths: Paths;
  readonly files: Files;
  readonly executableAccess: number;
  readonly run: ChatCliRun;
  readonly now: () => number;
};

export type DesktopChatScope = { readonly executable: string; readonly cwd: string };
type PreparedChatScope =
  | { readonly state: "ready"; readonly scope: DesktopChatScope }
  | { readonly state: "not-supported" | "not-found" | "failed" };
type VaultPath = { readonly base: string; readonly resolved: string };
const failed: ChatProbeReport = { state: "failed" };
const notFound: ChatProbeReport = { state: "not-found" };
const notSupported: ChatProbeReport = { state: "not-supported" };
const PROBE_PREFIX = "weg-chat-status-";
const MAX_LINK_HOPS = 16;
const MACH_O = new Set([
  0xfeedface, 0xcefaedfe, 0xfeedfacf, 0xcffaedfe, 0xcafebabe, 0xbebafeca, 0xcafebabf, 0xbfbafeca,
]);
const alternativeEnvironment = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_PROFILE",
  "ANTHROPIC_FEDERATION_RULE_ID",
  "ANTHROPIC_ORGANIZATION_ID",
  "ANTHROPIC_IDENTITY_TOKEN_FILE",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
] as const;

const localAbsolute = ({ paths, platform }: DesktopChatHost, path: string): boolean =>
  platform === "win32" ? /^[a-z]:[\\/]/iu.test(path) : paths.isAbsolute(path);

const isOutside = (paths: Paths, root: string, target: string): boolean => {
  const relative = paths.relative(root, target);
  return relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative);
};

const validOutside = (host: DesktopChatHost, vault: VaultPath, path: string): boolean =>
  localAbsolute(host, path) &&
  isOutside(host.paths, vault.base, path) &&
  isOutside(host.paths, vault.resolved, path);

const hasNativeHeader = async (host: DesktopChatHost, path: string): Promise<boolean> => {
  if (host.platform === "win32") return path.toLowerCase().endsWith(".exe");
  const file = await host.files.open(path, "r");
  try {
    const header = new Uint8Array(4);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (bytesRead !== header.length) return false;
    const magic = new DataView(header.buffer).getUint32(0);
    return host.platform === "linux" ? magic === 0x7f454c46 : MACH_O.has(magic);
  } finally {
    await file.close();
  }
};

const resolveCandidate = async (
  host: DesktopChatHost,
  vault: VaultPath,
  path: string,
  linksRemaining: number,
): Promise<string | undefined> => {
  const { paths, files } = host;
  if (!validOutside(host, vault, path)) return;
  const directory = await files.realpath(paths.dirname(path));
  if (!validOutside(host, vault, directory)) return;
  const candidate = paths.join(directory, paths.basename(path));
  const entry = await files.lstat(candidate);
  if (entry.isSymbolicLink()) {
    if (linksRemaining === 0) return;
    const target = paths.resolve(directory, await files.readlink(candidate));
    return resolveCandidate(host, vault, target, linksRemaining - 1);
  }
  if (!entry.isFile()) return;
  const actual = await files.realpath(candidate);
  if (paths.relative(candidate, actual) !== "" || !(await hasNativeHeader(host, actual))) return;
  await host.files.access(actual, host.executableAccess);
  return actual;
};

const checkedCandidate = (
  host: DesktopChatHost,
  vault: VaultPath,
  directory: string,
): Promise<string | undefined> => {
  if (!validOutside(host, vault, directory)) return Promise.resolve(undefined);
  const executable = host.platform === "win32" ? "claude.exe" : "claude";
  return resolveCandidate(host, vault, host.paths.join(directory, executable), MAX_LINK_HOPS);
};

const findExecutable = async (host: DesktopChatHost, vault: VaultPath, signal: AbortSignal) => {
  const entries = (host.environment["PATH"]?.split(host.paths.delimiter) ?? []).values();
  const findNext = async (): Promise<string | undefined> => {
    const entry = entries.next();
    if (entry.done || signal.aborted) return;
    // Follow PATH order and stop before probing any directories after the first usable executable.
    const candidate = await checkedCandidate(host, vault, entry.value.replace(/^"|"$/gu, "")).catch(
      () => undefined,
    );
    return candidate ?? findNext();
  };
  return findNext();
};

const removeEmptyDirectory = async (host: DesktopChatHost, directory: string): Promise<void> => {
  // A nonrecursive removal cannot follow a link, remove contents or erase vault data.
  await host.files.rmdir(directory).catch(() => undefined);
};

const neutralDirectory = async (
  host: DesktopChatHost,
  vault: VaultPath,
): Promise<string | undefined> => {
  if (!validOutside(host, vault, host.temporaryRoot)) return;
  const parent = await host.files.realpath(host.temporaryRoot);
  if (!validOutside(host, vault, parent)) return;
  const directory = await host.files.mkdtemp(host.paths.join(parent, PROBE_PREFIX));
  if (
    !validOutside(host, vault, directory) ||
    host.paths.relative(host.paths.dirname(directory), parent) !== ""
  )
    return;
  const actual = await host.files.realpath(directory).catch(() => undefined);
  if (actual === undefined) {
    await removeEmptyDirectory(host, directory);
    return;
  }
  return host.paths.relative(directory, actual) === "" ? actual : undefined;
};

export const sameChatExecutable = (host: DesktopChatHost, executable: string): Promise<boolean> =>
  host.files
    .realpath(executable)
    .then((actual) => actual === executable && hasNativeHeader(host, actual))
    .catch(() => false);

const readAuth = async (
  host: DesktopChatHost,
  executable: string,
  cwd: string,
  signal: AbortSignal,
): Promise<ChatProbeAuth> => {
  if (!(await sameChatExecutable(host, executable)) || signal.aborted) return "unknown";
  const reply = await host.run(executable, "auth", cwd, signal);
  if (reply.state !== "completed" || signal.aborted) return "unknown";
  return classifyChatAuth(
    reply.stdout,
    reply.exitCode,
    alternativeEnvironment.some((key) => host.environment[key] !== undefined),
    host.now(),
  );
};

const readStatus = async (
  host: DesktopChatHost,
  executable: string,
  cwd: string,
  signal: AbortSignal,
): Promise<ChatProbeReport> => {
  if (!(await sameChatExecutable(host, executable)) || signal.aborted) return failed;
  const versionReply = await host.run(executable, "version", cwd, signal);
  if (versionReply.state === "missing") return notFound;
  if (versionReply.state !== "completed" || versionReply.exitCode !== 0 || signal.aborted)
    return failed;
  const version = parseChatVersion(versionReply.stdout);
  if (version === undefined) return failed;
  return { state: "found", version, auth: await readAuth(host, executable, cwd, signal) };
};

/** Resolve the executable and allocate an empty, canonical directory outside the vault. */
export const prepareDesktopChat = async (
  vaultBase: string,
  host: DesktopChatHost,
  signal: AbortSignal,
): Promise<PreparedChatScope> => {
  if (signal.aborted) return failed;
  if (!localAbsolute(host, vaultBase)) return notSupported;
  const resolvedVault = await host.files.realpath(vaultBase).catch(() => undefined);
  if (resolvedVault === undefined || !localAbsolute(host, resolvedVault)) return notSupported;
  const vault = { base: vaultBase, resolved: resolvedVault };
  const executable = await findExecutable(host, vault, signal);
  if (signal.aborted) return failed;
  if (executable === undefined) return notFound;
  const cwd = await neutralDirectory(host, vault).catch(() => undefined);
  if (cwd === undefined) return failed;
  return { state: "ready", scope: { cwd, executable } };
};

export const releaseDesktopChat = (host: DesktopChatHost, scope: DesktopChatScope): Promise<void> =>
  removeEmptyDirectory(host, scope.cwd);

/** Selects a local CLI outside the vault and performs a one-off status check. */
export const inspectDesktopChat = async (
  vaultBase: string,
  host: DesktopChatHost,
  signal: AbortSignal,
): Promise<ChatProbeReport> => {
  const prepared = await prepareDesktopChat(vaultBase, host, signal);
  if (prepared.state !== "ready") return prepared;
  const { executable, cwd } = prepared.scope;
  try {
    return signal.aborted ? failed : await readStatus(host, executable, cwd, signal);
  } finally {
    await releaseDesktopChat(host, prepared.scope);
  }
};
