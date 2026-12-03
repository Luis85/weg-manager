import { EventEmitter } from "node:events";
import { PassThrough, type Readable } from "node:stream";
import type { ChildProcessByStdio } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fixedChatCli,
  type SpawnChatCli,
} from "../../../../src/infrastructure/obsidian/chat/probe-process";

const makeRunner = () => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    kill: vi.fn<() => boolean>(),
  });
  child.kill.mockImplementation(() => {
    queueMicrotask(() => child.emit("close", null));
    return true;
  });
  const spawn = vi
    .fn<SpawnChatCli>()
    .mockReturnValue(child as unknown as ChildProcessByStdio<null, Readable, null>);
  const run = fixedChatCli(spawn, (callback, delay) => {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  });
  return { child, spawn, run };
};

afterEach(() => vi.useRealTimers());

describe("running fixed desktop status commands", () => {
  it("disables shell, window, stdin and stderr and decodes bounded UTF-8 output", async () => {
    const { child, spawn, run } = makeRunner();
    const result = run(
      "C:\\Tools\\claude.exe",
      "auth",
      "C:\\Temp\\ready",
      new AbortController().signal,
    );
    child.stdout.write(Uint8Array.of(0xc3));
    child.stdout.write(Uint8Array.of(0xa4));
    child.emit("close", 1);
    expect(spawn).toHaveBeenCalledWith("C:\\Tools\\claude.exe", ["auth", "status"], {
      cwd: "C:\\Temp\\ready",
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    await expect(result).resolves.toEqual({ state: "completed", exitCode: 1, stdout: "ä" });
  });

  it("terminates output that exceeds the byte limit without retaining it", async () => {
    const { child, run } = makeRunner();
    const result = run("/cli", "version", "/scratch", new AbortController().signal);
    child.stdout.write(new Uint8Array(32_769));
    expect(child.kill).toHaveBeenCalledWith("SIGKILL");
    await expect(result).resolves.toEqual({ state: "failed" });
  });

  it("terminates a hung child at the timeout", async () => {
    vi.useFakeTimers();
    const { child, run } = makeRunner();
    const result = run("/cli", "version", "/scratch", new AbortController().signal);
    await vi.advanceTimersByTimeAsync(5000);
    await expect(result).resolves.toEqual({ state: "failed" });
    expect(child.kill).toHaveBeenCalledExactlyOnceWith("SIGKILL");
  });

  it("keeps the working directory until close or a short termination grace expires", async () => {
    vi.useFakeTimers();
    const { child, run } = makeRunner();
    child.kill.mockReturnValue(true);
    const verify = vi.fn<(state: unknown) => void>();
    const controller = new AbortController();
    void run("/cli", "auth", "/scratch", controller.signal).then(verify);
    controller.abort();
    await vi.advanceTimersByTimeAsync(249);
    expect(verify).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(verify).toHaveBeenCalledExactlyOnceWith({ state: "failed" });
  });

  it("honours cancellation before launch and kills its running child when cancelled", async () => {
    const { child, spawn, run } = makeRunner();
    await expect(run("/cli", "auth", "/scratch", AbortSignal.abort())).resolves.toEqual({
      state: "failed",
    });
    expect(spawn).not.toHaveBeenCalled();
    const controller = new AbortController();
    const active = run("/cli", "auth", "/scratch", controller.signal);
    controller.abort();
    await expect(active).resolves.toEqual({ state: "failed" });
    expect(child.kill).toHaveBeenCalledExactlyOnceWith("SIGKILL");
  });

  it("keeps just the missing or failed class for subprocess errors", async () => {
    const { child, spawn, run } = makeRunner();
    const first = run("/cli", "version", "/scratch", new AbortController().signal);
    child.emit("error", Object.assign(new Error("raw private spawn error"), { code: "ENOENT" }));
    await expect(first).resolves.toEqual({ state: "missing" });
    spawn.mockImplementationOnce(() => {
      throw new Error("raw private spawn error");
    });
    await expect(run("/cli", "auth", "/scratch", new AbortController().signal)).resolves.toEqual({
      state: "failed",
    });
  });
});
