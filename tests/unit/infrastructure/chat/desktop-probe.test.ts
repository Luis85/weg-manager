import { posix, win32 } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  inspectDesktopChat,
  type DesktopChatHost,
} from "../../../../src/infrastructure/obsidian/chat/desktop-probe";
import type { ChatCliRun } from "../../../../src/infrastructure/obsidian/chat/probe-process";

const version = { state: "completed", exitCode: 0, stdout: "2.1.332 (Claude Code)\n" } as const;
const signedIn = {
  state: "completed",
  exitCode: 0,
  stdout: JSON.stringify({
    loggedIn: true,
    authMethod: "claude.ai",
    apiProvider: "firstParty",
    subscriptionType: "pro",
    email: "private@example.test",
  }),
} as const;
const probeDir = "/tmp/weg-chat-status-abc123";
const linuxHeader = [0x7f, 0x45, 0x4c, 0x46];

const headerFile = (header: readonly number[]) => ({
  read: (buffer: Uint8Array) => {
    buffer.set(header);
    return Promise.resolve({ bytesRead: header.length });
  },
  close: (): Promise<void> => Promise.resolve(),
});

const fixture = (overrides: Partial<DesktopChatHost> = {}) => {
  const run = vi.fn<ChatCliRun>().mockResolvedValueOnce(version).mockResolvedValueOnce(signedIn);
  const files = {
    realpath: vi.fn<(path: string) => Promise<string>>((path) => Promise.resolve(path)),
    lstat: vi.fn<(path: string) => Promise<{ isFile(): boolean; isSymbolicLink(): boolean }>>(() =>
      Promise.resolve({ isFile: () => true, isSymbolicLink: () => false }),
    ),
    readlink: vi.fn<(path: string) => Promise<string>>().mockResolvedValue("unused"),
    access: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    open: vi.fn<(path: string) => Promise<ReturnType<typeof headerFile>>>(() =>
      Promise.resolve(headerFile(linuxHeader)),
    ),
    mkdtemp: vi.fn<() => Promise<string>>().mockResolvedValue(probeDir),
    rmdir: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
  const host: DesktopChatHost = {
    platform: "linux",
    environment: { PATH: "/vault/bin:relative:/tools/bin" },
    temporaryRoot: "/tmp",
    paths: posix,
    files,
    executableAccess: 1,
    run,
    now: () => 1_800_000_000_000,
    ...overrides,
  };
  return { host, files, run };
};

describe("checking the desktop chat CLI", () => {
  it("uses only the fixed commands outside the vault and retains only a classified reply", async () => {
    const { host, files, run } = fixture();
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", host, signal)).resolves.toEqual({
      state: "found",
      version: "2.1.332",
      auth: "subscription-login",
    });
    expect(run.mock.calls).toEqual([
      ["/tools/bin/claude", "version", probeDir, signal],
      ["/tools/bin/claude", "auth", probeDir, signal],
    ]);
    expect(files.mkdtemp).toHaveBeenCalledWith("/tmp/weg-chat-status-");
    expect(files.rmdir).toHaveBeenCalledExactlyOnceWith(probeDir);
  });

  it("rejects aliases into the vault and uses the next PATH entry", async () => {
    const f = fixture({ environment: { PATH: "/alias:/tools/bin" } });
    f.files.realpath.mockImplementation(async (path) =>
      path === "/alias/claude" ? "/vault/tool/claude" : path,
    );
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(1, "/tools/bin/claude", "version", probeDir, signal);
  });

  it("rejects PATH directory aliases into the vault even when the final file points outside it", async () => {
    const f = fixture({ environment: { PATH: "/alias:/tools/bin" } });
    f.files.realpath.mockImplementation(async (path) => {
      if (path === "/alias") return "/vault/bin";
      if (path === "/alias/claude") return "/unexpected/claude";
      return path;
    });
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(1, "/tools/bin/claude", "version", probeDir, signal);
    expect(f.files.realpath.mock.calls.flat()).not.toContain("/alias/claude");
  });

  it("skips a file link through the vault and follows a user-installed external version link", async () => {
    const f = fixture({ environment: { PATH: "/other:/local/bin" } });
    f.files.lstat.mockImplementation(async (path) => {
      const link = path.endsWith("/claude");
      return { isFile: () => !link, isSymbolicLink: () => link };
    });
    f.files.readlink.mockImplementation(async (path) =>
      path === "/other/claude" ? "/vault/bin/alias" : "../share/claude/2.1.332",
    );
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(
      1,
      "/local/share/claude/2.1.332",
      "version",
      probeDir,
      signal,
    );
  });

  it("skips a POSIX wrapper and selects an executable with the native header", async () => {
    const f = fixture({ environment: { PATH: "/wrapper:/native" } });
    f.files.open.mockImplementation(async (path) =>
      headerFile(path === "/wrapper/claude" ? [0x23, 0x21, 0x2f, 0x62] : linuxHeader),
    );
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(1, "/native/claude", "version", probeDir, signal);
  });

  it("accepts a fat Mach-O header on macOS and rejects an ELF header there", async () => {
    const f = fixture({ platform: "darwin", environment: { PATH: "/wrong:/universal" } });
    f.files.open.mockImplementation(async (path) =>
      headerFile(path === "/universal/claude" ? [0xca, 0xfe, 0xba, 0xbe] : linuxHeader),
    );
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("/vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(1, "/universal/claude", "version", probeDir, signal);
  });

  it("uses a Windows executable and omits UNC and vault directory candidates", async () => {
    const f = fixture({
      platform: "win32",
      environment: { PATH: "\\\\share\\tools;C:\\Vault\\bin;C:\\Native Tools" },
      temporaryRoot: "C:\\Temp",
      paths: win32,
    });
    const cwd = "C:\\Temp\\weg-chat-status-abc123";
    f.files.mkdtemp.mockResolvedValue(cwd);
    const { signal } = new AbortController();
    await expect(inspectDesktopChat("C:\\Vault", f.host, signal)).resolves.toMatchObject({
      state: "found",
    });
    expect(f.run).toHaveBeenNthCalledWith(
      1,
      "C:\\Native Tools\\claude.exe",
      "version",
      cwd,
      signal,
    );
    expect(f.files.realpath.mock.calls.flat()).not.toContain("\\\\share\\tools\\claude.exe");
  });

  it("does not reserve a process directory when no native executable is available", async () => {
    const f = fixture({ environment: { PATH: ":/vault/contents:relative" } });
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "not-found",
    });
    expect(f.run).not.toHaveBeenCalled();
    expect(f.files.mkdtemp).not.toHaveBeenCalled();
  });

  it("rejects a temporary directory that resolves to the vault", async () => {
    const f = fixture();
    f.files.realpath.mockImplementation(async (path) =>
      path === probeDir ? "/vault/linked-workspace" : path,
    );
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "failed",
    });
    expect(f.run).not.toHaveBeenCalled();
    expect(f.files.rmdir).not.toHaveBeenCalled();
  });

  it("does not create a directory when the temporary root resolves inside the vault", async () => {
    const f = fixture();
    f.files.realpath.mockImplementation(async (path) => (path === "/tmp" ? "/vault/linked" : path));
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "failed",
    });
    expect(f.run).not.toHaveBeenCalled();
    expect(f.files.mkdtemp).not.toHaveBeenCalled();
  });

  it("cleans up an empty created directory if its post-creation validation cannot finish", async () => {
    const f = fixture();
    f.files.realpath.mockImplementation(async (path) => {
      if (path === probeDir) throw new Error("Cannot resolve created directory");
      return path;
    });
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "failed",
    });
    expect(f.run).not.toHaveBeenCalled();
    expect(f.files.rmdir).toHaveBeenCalledExactlyOnceWith(probeDir);
  });

  it("keeps a valid version when status fails and never passes through raw output", async () => {
    const f = fixture();
    f.run.mockReset().mockResolvedValueOnce(version).mockResolvedValueOnce({ state: "failed" });
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "found",
      version: "2.1.332",
      auth: "unknown",
    });
    expect(f.files.rmdir).toHaveBeenCalledExactlyOnceWith(probeDir);
  });

  it("reports an alternative credential environment without values", async () => {
    const f = fixture({ environment: { PATH: "/tools", ANTHROPIC_API_KEY: "sensitive-fixture" } });
    await expect(
      inspectDesktopChat("/vault", f.host, new AbortController().signal),
    ).resolves.toEqual({
      state: "found",
      version: "2.1.332",
      auth: "different-login",
    });
  });

  it("stops after malformed version output or cancellation and still removes its directory", async () => {
    const malformed = fixture();
    malformed.run.mockReset().mockResolvedValue({
      state: "completed",
      exitCode: 0,
      stdout: "private@example.test",
    });
    await expect(
      inspectDesktopChat("/vault", malformed.host, new AbortController().signal),
    ).resolves.toEqual({ state: "failed" });
    expect(malformed.run).toHaveBeenCalledTimes(1);
    expect(malformed.files.rmdir).toHaveBeenCalledExactlyOnceWith(probeDir);

    const cancelled = fixture();
    const controller = new AbortController();
    cancelled.run.mockReset().mockImplementation(async () => {
      controller.abort();
      return version;
    });
    await inspectDesktopChat("/vault", cancelled.host, controller.signal);
    expect(cancelled.run).toHaveBeenCalledTimes(1);
    expect(cancelled.files.rmdir).toHaveBeenCalledExactlyOnceWith(probeDir);
  });
});
