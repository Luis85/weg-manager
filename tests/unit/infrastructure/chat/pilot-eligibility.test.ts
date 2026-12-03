import { win32 } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  prepareWindowsPilot,
  releaseWindowsPilot,
  type WindowsPilotHost,
} from "../../../../src/infrastructure/obsidian/chat/pilot-eligibility";

const vault = "C:\\Vault";
const cwd = "C:\\Temp\\weg-chat-status-proof";
const cli = "C:\\Tools\\claude.exe";
const system = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const remotePolicy = "C:\\Pilot\\.claude\\remote-settings.json";
const environment = {
  PATH: "C:\\Vault\\Tools;C:\\Tools",
  SystemRoot: "C:\\Windows",
  SystemDrive: "C:",
  USERPROFILE: "C:\\Pilot",
  APPDATA: "C:\\Pilot\\AppData\\Roaming",
  LOCALAPPDATA: "C:\\Pilot\\AppData\\Local",
  ProgramFiles: "C:\\Program Files",
  "ProgramFiles(x86)": "C:\\Program Files (x86)",
};
const missing = () => Promise.reject(Object.assign(new Error("not found"), { code: "ENOENT" }));

const fixture = (
  plan = "pro",
  updates: Partial<WindowsPilotHost> = {},
  markers: ReadonlySet<string> = new Set(),
) => {
  const files = {
    realpath: vi.fn<WindowsPilotHost["files"]["realpath"]>((path) => Promise.resolve(path)),
    lstat: vi.fn<WindowsPilotHost["files"]["lstat"]>((path) =>
      path === cli || path === system || markers.has(path)
        ? Promise.resolve({ isFile: () => true, isSymbolicLink: () => false })
        : missing(),
    ),
    readlink: vi.fn<WindowsPilotHost["files"]["readlink"]>(missing),
    open: vi.fn<WindowsPilotHost["files"]["open"]>(missing),
    access: vi.fn<WindowsPilotHost["files"]["access"]>().mockResolvedValue(undefined),
    mkdtemp: vi.fn<WindowsPilotHost["files"]["mkdtemp"]>().mockResolvedValue(cwd),
    rmdir: vi.fn<WindowsPilotHost["files"]["rmdir"]>().mockResolvedValue(undefined),
    readdir: vi.fn<() => Promise<string[]>>().mockResolvedValue([]),
  };
  const run = vi.fn<WindowsPilotHost["run"]>().mockImplementation((_path, command) =>
    Promise.resolve({
      state: "completed",
      exitCode: 0,
      stdout:
        command === "version"
          ? "2.1.332 (Claude Code)"
          : JSON.stringify({
              loggedIn: true,
              authMethod: "claude.ai",
              apiProvider: "firstParty",
              subscriptionType: plan,
              email: "private@example.test",
            }),
    }),
  );
  const policy = vi.fn<WindowsPilotHost["policy"]>().mockResolvedValue(true);
  const host: WindowsPilotHost = {
    platform: "win32",
    environment,
    temporaryRoot: "C:\\Temp",
    paths: win32,
    files,
    executableAccess: 1,
    run,
    now: () => 1_800_000_000_000,
    policy,
    ...updates,
  };
  return { host, files, run, policy };
};

describe("checking eligibility of the private Windows chat pilot", () => {
  it("uses the same verified executable, neutral directory and allowlisted environment", async () => {
    const { host, files, run, policy } = fixture();
    const { signal } = new AbortController();
    const session = await prepareWindowsPilot(vault, host, signal);
    expect(session).toMatchObject({ executable: cli, cwd, version: "2.1.332" });
    expect(session?.environment.PATH).not.toContain("C:\\Vault");
    expect(policy).toHaveBeenNthCalledWith(1, system, cli, cwd, session?.environment, signal);
    expect(run.mock.calls).toEqual([
      [cli, "version", cwd, signal, session?.environment],
      [cli, "auth", cwd, signal, session?.environment],
    ]);
    expect(policy).toHaveBeenCalledTimes(2);
    expect(files.rmdir).not.toHaveBeenCalled();
    if (session !== undefined) await releaseWindowsPilot(host, session);
    expect(files.rmdir).toHaveBeenCalledExactlyOnceWith(cwd);
  });

  it("blocks team plans, alternate environment values and existing credential configuration", async () => {
    const { signal } = new AbortController();
    const org = fixture("team");
    expect(await prepareWindowsPilot(vault, org.host, signal)).toBeUndefined();
    expect(org.files.rmdir).toHaveBeenCalledExactlyOnceWith(cwd);
    await Promise.all(
      ["Anthropic_Api_Key", "CLAUDE_CONFIG_DIR", "HTTPS_PROXY"].map(async (entry) => {
        const alternate = fixture("pro", { environment: { ...environment, [entry]: "different" } });
        expect(await prepareWindowsPilot(vault, alternate.host, signal)).toBeUndefined();
        expect(alternate.run).not.toHaveBeenCalled();
      }),
    );
    const markers = [
      "C:\\Program Files\\ClaudeCode\\managed-mcp.json",
      "C:\\Pilot\\AppData\\Roaming\\Anthropic\\configs",
      remotePolicy,
    ];
    await Promise.all(
      markers.map(async (path) => {
        const configured = fixture("pro", {}, new Set([path]));
        expect(await prepareWindowsPilot(vault, configured.host, signal)).toBeUndefined();
        expect(configured.run).not.toHaveBeenCalled();
      }),
    );
  });

  it("fails closed on a managed machine or ambiguous filesystem access", async () => {
    const { signal } = new AbortController();
    const managed = fixture();
    managed.policy.mockResolvedValue(false);
    expect(await prepareWindowsPilot(vault, managed.host, signal)).toBeUndefined();
    expect(managed.run).not.toHaveBeenCalled();
    const unknown = fixture();
    unknown.files.lstat.mockRejectedValue(Object.assign(new Error("denied"), { code: "EACCES" }));
    expect(await prepareWindowsPilot(vault, unknown.host, signal)).toBeUndefined();
    expect(unknown.policy).not.toHaveBeenCalled();
  });

  it("blocks when cached remote settings cannot be examined by metadata", async () => {
    const { signal } = new AbortController();
    const unknown = fixture();
    const lookup = unknown.files.lstat.getMockImplementation();
    if (lookup === undefined) throw new Error("Missing test metadata lookup");
    unknown.files.lstat.mockImplementation((path) =>
      path === remotePolicy
        ? Promise.reject(Object.assign(new Error("denied"), { code: "EACCES" }))
        : lookup(path),
    );
    expect(await prepareWindowsPilot(vault, unknown.host, signal)).toBeUndefined();
    expect(unknown.run).not.toHaveBeenCalled();
    expect(unknown.files.open).not.toHaveBeenCalled();
  });
});
