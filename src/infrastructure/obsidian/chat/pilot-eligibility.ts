import { classifyChatAuth, parseChatVersion } from "../../../application/chat";
import {
  prepareDesktopChat,
  releaseDesktopChat,
  sameChatExecutable,
  type DesktopChatHost,
  type DesktopChatScope,
} from "./desktop-probe";
import type { PilotProcessRequest } from "./pilot-process";

type PilotPaths = DesktopChatHost["paths"];
type PilotFiles = DesktopChatHost["files"] & {
  readonly readdir: (path: string) => Promise<string[]>;
};
type VerifyPolicy = (
  powershell: string,
  executable: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  signal: AbortSignal,
) => Promise<boolean>;

export type WindowsPilotHost = DesktopChatHost & {
  readonly files: PilotFiles;
  readonly policy: VerifyPolicy;
};
type PilotSession = Omit<PilotProcessRequest, "prompt">;

const personalPlans = new Set(["pro", "max", "ultra"]);
// Limit the pilot to the inspected patches before relying on its restrictions and event schema.
const allowedVersions = new Set(["2.1.332", "2.1.335"]);
const managedFiles = [
  "CLAUDE.md",
  "managed-settings.json",
  "managed-settings.d",
  "managed-mcp.json",
];
const overrides =
  /^(ANTHROPIC_|CLAUDE_CONFIG_DIR$|CLAUDE_CODE_(USE_|OAUTH_TOKEN$|PROVIDER_)|(?:HTTPS?|ALL|NO)_PROXY$)/i;
const absoluteLocal = (path: string | undefined): path is string =>
  path !== undefined && /^[a-z]:[\\/]/iu.test(path);

const windowsRoots = (values: ReadonlyMap<string, string | undefined>) => {
  const systemRoot = values.get("SYSTEMROOT");
  const profile = values.get("USERPROFILE");
  const appData = values.get("APPDATA");
  const localAppData = values.get("LOCALAPPDATA");
  if (!absoluteLocal(systemRoot) || !absoluteLocal(profile) || !absoluteLocal(appData)) return;
  if (!absoluteLocal(localAppData)) return;
  return { systemRoot, profile, appData, localAppData };
};

const locations = (environment: NodeJS.ProcessEnv, paths: PilotPaths) => {
  const entries = Object.entries(environment);
  if (entries.some(([name, value]) => value !== undefined && overrides.test(name))) return;
  const values = new Map(entries.map(([name, value]) => [name.toUpperCase(), value]));
  const roots = windowsRoots(values);
  if (roots === undefined) return;
  const { systemRoot, profile, appData, localAppData } = roots;
  const home = values.get("HOME") ?? profile;
  if (paths.relative(profile, home) !== "") return;
  if (paths.relative(systemRoot, values.get("WINDIR") ?? systemRoot) !== "") return;

  const drive = systemRoot.slice(0, 3);
  const system32 = paths.join(systemRoot, "System32");
  const powershellDir = paths.join(system32, "WindowsPowerShell", "v1.0");
  const programDirectories = new Set([
    paths.join(drive, "Program Files"),
    paths.join(drive, "Program Files (x86)"),
    ...["PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432"]
      .map((key) => values.get(key))
      .filter(absoluteLocal),
  ]);
  return {
    parents: [systemRoot, profile, appData, localAppData, powershellDir],
    powershell: paths.join(powershellDir, "powershell.exe"),
    markers: [
      ...[...programDirectories].flatMap((base) =>
        managedFiles.map((name) => paths.join(base, "ClaudeCode", name)),
      ),
      paths.join(appData, "Anthropic", "active_config"),
      paths.join(appData, "Anthropic", "configs"),
      paths.join(profile, ".claude", "remote-settings.json"),
    ],
    environment: {
      SystemRoot: systemRoot,
      windir: systemRoot,
      SystemDrive: drive.slice(0, 2),
      USERPROFILE: profile,
      ...(values.has("HOME") ? { HOME: home } : {}),
      APPDATA: appData,
      LOCALAPPDATA: localAppData,
      PATH: [system32, systemRoot, powershellDir].join(paths.delimiter),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1",
      CLAUDE_CODE_DISABLE_ATTACHMENTS: "1",
      CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1",
      CLAUDE_CODE_DISABLE_AGENT_VIEW: "1",
    },
  };
};

const isMissing = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";

const absent = (files: PilotFiles, path: string): Promise<boolean> =>
  files.lstat(path).then(() => false, isMissing);

const clearMetadata = async (files: PilotFiles, markers: readonly string[]): Promise<boolean> =>
  (await Promise.all(markers.map((path) => absent(files, path)))).every(Boolean);

const isNeutral = async (host: WindowsPilotHost, cwd: string): Promise<boolean> => {
  const { paths, files } = host;
  if (
    paths.relative(cwd, await files.realpath(cwd)) !== "" ||
    (await files.readdir(cwd)).length !== 0
  )
    return false;
  const outsideGit = async (directory: string): Promise<boolean> => {
    if (!(await absent(files, paths.join(directory, ".git")))) return false;
    const parent = paths.dirname(directory);
    return parent === directory || outsideGit(parent);
  };
  return outsideGit(cwd);
};

const canonicalFile = async (host: WindowsPilotHost, path: string): Promise<boolean> => {
  const info = await host.files.lstat(path);
  return (
    info.isFile() &&
    !info.isSymbolicLink() &&
    host.paths.relative(path, await host.files.realpath(path)) === ""
  );
};

const outsideVault = (base: string, paths: PilotPaths, target: string): boolean => {
  const relative = paths.relative(base, target);
  return relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative);
};

const validLocations = async (
  host: WindowsPilotHost,
  vaultBase: string,
  paths: readonly string[],
): Promise<boolean> => {
  const resolvedVault = await host.files.realpath(vaultBase);
  const valid = async (path: string): Promise<boolean> =>
    host.paths.relative(path, await host.files.realpath(path)) === "" &&
    outsideVault(vaultBase, host.paths, path) &&
    outsideVault(resolvedVault, host.paths, path);
  return (await Promise.all(paths.map(valid))).every(Boolean);
};

const approvedLogin = (stdout: string, exitCode: number | null, now: number): boolean => {
  if (classifyChatAuth(stdout, exitCode, false, now + 60_000) !== "subscription-login")
    return false;
  const decoded = JSON.parse(stdout) as { subscriptionType: string };
  return personalPlans.has(decoded.subscriptionType);
};

const verifiedVersion = async (
  host: WindowsPilotHost,
  scope: DesktopChatScope,
  environment: NodeJS.ProcessEnv,
  signal: AbortSignal,
): Promise<string | undefined> => {
  const { executable, cwd } = scope;
  const versionReply = await host.run(executable, "version", cwd, signal, environment);
  if (versionReply.state !== "completed" || versionReply.exitCode !== 0 || signal.aborted) return;
  const version = parseChatVersion(versionReply.stdout);
  if (version === undefined || !allowedVersions.has(version)) return;
  const auth = await host.run(executable, "auth", cwd, signal, environment);
  return auth.state === "completed" && approvedLogin(auth.stdout, auth.exitCode, host.now())
    ? version
    : undefined;
};

const unchanged = async (
  host: WindowsPilotHost,
  markers: readonly string[],
  scope: DesktopChatScope,
): Promise<boolean> =>
  (await clearMetadata(host.files, markers)) &&
  (await isNeutral(host, scope.cwd)) &&
  (await sameChatExecutable(host, scope.executable));

const inspectScope = async (
  host: WindowsPilotHost,
  location: NonNullable<ReturnType<typeof locations>>,
  scope: DesktopChatScope,
  signal: AbortSignal,
): Promise<PilotSession | undefined> => {
  const { executable, cwd } = scope;
  const environment = { ...location.environment, TEMP: cwd, TMP: cwd };
  const checkPolicy = () => host.policy(location.powershell, executable, cwd, environment, signal);
  if (!(await isNeutral(host, cwd)) || signal.aborted || !(await checkPolicy())) return;
  const version = await verifiedVersion(host, scope, environment, signal);
  if (version === undefined) return;
  if (!(await unchanged(host, location.markers, scope)) || signal.aborted) return;
  if (!(await checkPolicy()) || signal.aborted) return;
  return { executable, cwd, version, environment };
};

export const releaseWindowsPilot = (host: WindowsPilotHost, session: PilotSession): Promise<void> =>
  releaseDesktopChat(host, session);

const prepareScope = async (
  host: WindowsPilotHost,
  location: NonNullable<ReturnType<typeof locations>>,
  vaultBase: string,
  signal: AbortSignal,
): Promise<PilotSession | undefined> => {
  const prepared = await prepareDesktopChat(vaultBase, host, signal);
  if (prepared.state !== "ready") return;
  let session: PilotSession | undefined;
  try {
    session = await inspectScope(host, location, prepared.scope, signal);
    return session;
  } finally {
    if (session === undefined) await releaseDesktopChat(host, prepared.scope);
  }
};

/** Repeated on launch. Alternate credentials, managed configuration and probe failures block the pilot. */
export const prepareWindowsPilot = async (
  vaultBase: string,
  host: WindowsPilotHost,
  signal: AbortSignal,
): Promise<PilotSession | undefined> => {
  if (host.platform !== "win32" || signal.aborted) return;
  const location = locations(host.environment, host.paths);
  if (location === undefined) return;
  try {
    if (!(await validLocations(host, vaultBase, location.parents))) return;
    if (!(await canonicalFile(host, location.powershell))) return;
    if (!(await clearMetadata(host.files, location.markers)) || signal.aborted) return;
    return await prepareScope(host, location, vaultBase, signal);
  } catch {
    return undefined;
  }
};
