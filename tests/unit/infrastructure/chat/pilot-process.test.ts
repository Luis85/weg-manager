import { EventEmitter } from "node:events";
import { PassThrough, type Readable, type Writable } from "node:stream";
import type { ChildProcessByStdio } from "node:child_process";
import { Effect, Stream } from "effect";
import { describe, expect, it, vi } from "vitest";
import {
  fixedChatPilotCli,
  type SpawnChatPilotCli,
} from "../../../../src/infrastructure/obsidian/chat/pilot-process";

const request = {
  executable: "C:\\Tools\\claude.exe",
  cwd: "C:\\Temp\\pilot",
  environment: { SystemRoot: "C:\\Windows" },
  version: "2.1.332",
  prompt: "Synthetic proof question",
};

const initialized = {
  type: "system",
  subtype: "init",
  apiKeySource: "none",
  tools: [],
  mcp_servers: [],
  plugins: [],
  claude_code_version: request.version,
  cwd: request.cwd,
};

const delta = (text: string) => ({
  type: "stream_event",
  parent_tool_use_id: null,
  event: { type: "content_block_delta", delta: { type: "text_delta", text } },
});

const success = { type: "result", subtype: "success", is_error: false, result: "äb" };

const makeRunner = () => {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    kill: vi.fn<() => boolean>(),
  });
  child.kill.mockImplementation(() => {
    queueMicrotask(() => child.emit("close", null));
    return true;
  });
  const spawn = vi
    .fn<SpawnChatPilotCli>()
    .mockReturnValue(child as unknown as ChildProcessByStdio<Writable, Readable, null>);
  const schedule = vi.fn<(callback: () => void, delay: number) => () => void>(
    () => () => undefined,
  );
  const run = fixedChatPilotCli(spawn, schedule);
  const launch = async (signal?: AbortSignal, dispatch = Effect.void) => {
    const observed = vi.fn<(text: string) => void>();
    const failure = vi.fn<(reason: string) => void>();
    const flow = run(request, dispatch).pipe(
      Stream.tap((text) => Effect.sync(() => observed(text))),
      Stream.runCollect,
      Effect.tapError(({ reason }) => Effect.sync(() => failure(reason))),
    );
    const finished = Effect.runPromiseExit(flow, signal === undefined ? undefined : { signal });
    await vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(1));
    return { finished, observed, failure };
  };
  const emit = (event: unknown) => child.stdout.write(`${JSON.stringify(event)}\n`);
  return { child, spawn, schedule, launch, emit };
};

describe("local Windows chat pilot process", () => {
  it("uses fixed restrictions and writes the reviewed sample only to stdin", async () => {
    const { launch, spawn, child, emit } = makeRunner();
    const dispatch = vi.fn<() => void>();
    const { finished } = await launch(undefined, Effect.sync(dispatch));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith();
    expect(dispatch.mock.invocationCallOrder[0]).toBeLessThan(
      spawn.mock.invocationCallOrder[0] ?? 0,
    );
    expect(spawn).toHaveBeenCalledWith(
      request.executable,
      expect.arrayContaining([
        "--print",
        "--restricted",
        "--no-session-persistence",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--permission-prompts",
        "none",
        "--disallowedTools",
        "*",
        "--no-chrome",
        "stream-json",
        "--include-partial-messages",
      ]),
      {
        cwd: request.cwd,
        env: request.environment,
        shell: false,
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      },
    );
    const args = spawn.mock.calls[0]?.[1] ?? [];
    expect(args).not.toContain(request.prompt);
    expect(args).not.toContain("--bare");
    const settings = args[args.indexOf("--settings") + 1] ?? "";
    expect(JSON.parse(settings)).toMatchObject({
      disableAllHooks: true,
      disableClaudeAiConnectors: true,
      disableSkillShellExecution: true,
    });
    const written: unknown = child.stdin.read();
    expect(written).toEqual(Buffer.from(request.prompt));
    emit(initialized);
    const frame = Buffer.from(`${JSON.stringify(delta("ä"))}\n`);
    const split = frame.indexOf(195) + 1;
    child.stdout.write(frame.subarray(0, split));
    child.stdout.write(frame.subarray(split));
    emit(delta("b"));
    emit(success);
    child.emit("close", 0);
    await expect(finished).resolves.toMatchObject({ _tag: "Success", value: ["ä", "b"] });
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("rejects tool availability or alternate authentication without releasing their raw data", async () => {
    const unsafe = [
      { ...initialized, tools: ["Read"] },
      { ...initialized, mcp_servers: [{ name: "private identifier", status: "connected" }] },
      { ...initialized, apiKeySource: "/login managed key" },
    ];
    await Promise.all(
      unsafe.map(async (event) => {
        const { child, launch, emit } = makeRunner();
        const { finished } = await launch();
        emit(event);
        emit(delta("private output"));
        await expect(finished).resolves.toMatchObject({ _tag: "Failure" });
        expect(child.kill).toHaveBeenCalledWith("SIGKILL");
      }),
    );
  });

  it("requires a bounded, well-formed stream with a terminal result", async () => {
    const first = makeRunner();
    const { finished } = await first.launch();
    first.emit(initialized);
    first.emit(delta("unfinished"));
    first.child.emit("close", 0);
    await expect(finished).resolves.toMatchObject({ _tag: "Failure" });

    const second = makeRunner();
    const { finished: oversized } = await second.launch();
    second.child.stdout.write(new Uint8Array(2_097_153));
    await expect(oversized).resolves.toMatchObject({ _tag: "Failure" });
    expect(second.child.kill).toHaveBeenCalledWith("SIGKILL");
  });

  it("preserves streamed text when the CLI reports a response limit", async () => {
    const { child, launch, emit } = makeRunner();
    const { finished, observed, failure } = await launch();
    emit(initialized);
    emit(delta("Partial text"));
    emit({ ...success, stop_reason: "max_tokens" });
    child.emit("close", 0);
    await expect(finished).resolves.toMatchObject({ _tag: "Failure" });
    expect(observed).toHaveBeenCalledExactlyOnceWith("Partial text");
    expect(failure).toHaveBeenCalledExactlyOnceWith("limit");
  });

  it.each([
    { type: "rate_limit_event", rate_limit_info: { status: "rejected" } },
    {
      type: "rate_limit_event",
      rate_limit_info: { status: "rejected", errorCode: "credits_required" },
    },
    { type: "assistant", error: "rate_limit" },
    { type: "assistant", error: "max_output_tokens" },
  ])("keeps the partial answer when the pilot reports a limit through $type", async (event) => {
    const { child, launch, emit } = makeRunner();
    const { finished, observed, failure } = await launch();
    emit(initialized);
    emit(delta("Partial text"));
    emit(event);
    emit({ type: "result", subtype: "error_during_execution", is_error: true });
    child.emit("close", 1);
    await expect(finished).resolves.toMatchObject({ _tag: "Failure" });
    expect(observed).toHaveBeenCalledExactlyOnceWith("Partial text");
    expect(failure).toHaveBeenCalledExactlyOnceWith("limit");
  });

  it("terminates the process on interruption and at the configured deadline", async () => {
    const controller = new AbortController();
    const aborted = makeRunner();
    const { finished } = await aborted.launch(controller.signal);
    controller.abort();
    await expect(finished).resolves.toMatchObject({ _tag: "Failure" });
    expect(aborted.child.kill).toHaveBeenCalledExactlyOnceWith("SIGKILL");

    const timed = makeRunner();
    const { finished: timeout } = await timed.launch();
    const expire = timed.schedule.mock.calls[0]?.[0];
    expect(expire).toBeTypeOf("function");
    expire?.();
    await expect(timeout).resolves.toMatchObject({ _tag: "Failure" });
    expect(timed.child.kill).toHaveBeenCalledExactlyOnceWith("SIGKILL");
  });
});
