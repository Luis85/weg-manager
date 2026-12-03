import { EventEmitter } from "node:events";
import { PassThrough, type Readable } from "node:stream";
import type { ChildProcessByStdio } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import { fixedWindowsPilotPolicy } from "../../../../src/infrastructure/obsidian/chat/pilot-windows-policy";
import type { SpawnChatCli } from "../../../../src/infrastructure/obsidian/chat/probe-process";

const shell = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const executable = "C:\\Tools\\Claude 'Pilot'\\claude.exe";
const cwd = "C:\\Temp\\pilot";
const environment = { SystemRoot: "C:\\Windows" };

const fixture = () => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    kill: vi.fn<() => boolean>(),
  });
  const spawn = vi
    .fn<SpawnChatCli>()
    .mockReturnValue(child as unknown as ChildProcessByStdio<null, Readable, null>);
  const run = fixedWindowsPilotPolicy(spawn, () => () => undefined);
  return { child, spawn, run };
};

describe("checking native Windows pilot metadata", () => {
  it("uses a fixed no-profile metadata script that never reads registry value contents", async () => {
    const { run, child, spawn } = fixture();
    const result = run(shell, executable, cwd, environment, new AbortController().signal);
    const [, args] = spawn.mock.calls[0] ?? [];
    expect(args?.slice(0, -1)).toEqual(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command"]);
    const script = args?.at(-1) ?? "";
    expect(script).toContain("GetValueNames");
    expect(script).not.toContain("GetValue(");
    for (const fragment of [
      "LocalMachine",
      "CurrentUser",
      "Registry32",
      "Registry64",
      "Anthropic, PBC",
    ])
      expect(script).toContain(fragment);
    expect(script).not.toContain(executable);
    expect(spawn.mock.calls[0]?.[2]).toEqual({
      cwd,
      env: { ...environment, WEGMANAGER_PILOT_EXE: executable },
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    child.stdout.write("weg-chat-pilot-policy-v1\r\n");
    child.emit("close", 0);
    await expect(result).resolves.toBe(true);
  });

  it("blocks any failure, unexpected output or cancelled inspection", async () => {
    const replies = [
      [0, "private diagnostic"],
      [1, "weg-chat-pilot-policy-v1"],
    ] as const;
    await Promise.all(
      replies.map(async ([resultCode, output]) => {
        const { run, child } = fixture();
        const result = run(shell, executable, cwd, environment, new AbortController().signal);
        child.stdout.write(output);
        child.emit("close", resultCode);
        await expect(result).resolves.toBe(false);
      }),
    );
    const { spawn, run } = fixture();
    await expect(run(shell, executable, cwd, environment, AbortSignal.abort())).resolves.toBe(
      false,
    );
    expect(spawn).not.toHaveBeenCalled();
  });
});
