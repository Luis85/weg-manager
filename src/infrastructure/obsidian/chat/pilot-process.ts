import type { ChildProcessByStdio, SpawnOptionsWithStdioTuple } from "node:child_process";
import type { Readable, Writable } from "node:stream";
import { Cause, Effect, Queue, Stream } from "effect";
import { chatError, type ChatError } from "../../../application/chat";
import { chatPilotProtocol } from "./pilot-protocol";

type PilotProcess = ChildProcessByStdio<Writable, Readable, null>;
export type SpawnChatPilotCli = (
  executable: string,
  args: readonly string[],
  options: SpawnOptionsWithStdioTuple<"pipe", "pipe", "ignore">,
) => PilotProcess;
type Schedule = (callback: () => void, delay: number) => () => void;
export type PilotProcessRequest = {
  readonly executable: string;
  readonly cwd: string;
  readonly environment: NodeJS.ProcessEnv;
  readonly version: string;
  readonly prompt: string;
};

const OUTPUT_BYTES = 2_097_152;
const LINE_BYTES = 131_072;
const TIMEOUT_MILLIS = 60_000;
const TERMINATION_MILLIS = 250;
const idle = () => undefined;
const argumentsForPilot = () =>
  [
    "--print",
    "--restricted",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--max-turns",
    "1",
    "--no-session-persistence",
    "--disable-slash-commands",
    "--tools",
    "",
    "--disallowedTools",
    "*",
    "--strict-mcp-config",
    "--mcp-config",
    JSON.stringify({ mcpServers: {} }),
    "--permission-prompts",
    "none",
    "--no-chrome",
    "--settings",
    JSON.stringify({
      disableAllHooks: true,
      disableClaudeAiConnectors: true,
      disableSkillShellExecution: true,
      syncClaudeAiSkills: false,
      syncClaudeAiPlugins: false,
      pluginConfigs: {
        "cc-plugin-agents-md@builtin": { options: { instructionFiles: "managed-only" } },
      },
      permissions: {
        blockReadsOutsideWorkingDirectories: true,
        blockWritesOutsideWorkingDirectories: true,
      },
    }),
  ] as const;

const boundedLines = (line: (text: string) => void, limit: () => void) => {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let pending = "";
  const accept = (text: string) => {
    const lines = (pending + text).split("\n");
    pending = lines.pop() ?? "";
    if (pending.length > LINE_BYTES || lines.some((one) => one.length > LINE_BYTES)) {
      limit();
      return;
    }
    for (const one of lines) line(one);
  };
  return {
    receive(chunk: Uint8Array): void {
      bytes += chunk.byteLength;
      if (bytes > OUTPUT_BYTES) limit();
      else accept(decoder.decode(chunk, { stream: true }));
    },
    finish(): void {
      accept(decoder.decode());
      line(pending);
    },
  };
};

const processStream = (
  child: PilotProcess,
  request: PilotProcessRequest,
  queue: Queue.Queue<string, ChatError | Cause.Done>,
  schedule: Schedule,
) => {
  let active = true;
  let closed = false;
  let cancelTimeout: () => void = idle;
  const fail = (error: ChatError) => {
    if (!active) return;
    active = false;
    Queue.failCauseUnsafe(queue, Cause.fail(error));
  };
  const blocked = () => fail(chatError("unavailable"));
  const network = () => fail(chatError("network"));
  const limit = () => fail(chatError("limit"));
  const protocol = chatPilotProtocol(
    request.version,
    request.cwd,
    (text) => {
      if (active && !Queue.offerUnsafe(queue, text)) limit();
    },
    fail,
  );
  const lines = boundedLines((line) => {
    if (active) protocol.line(line);
  }, limit);
  const receive = (chunk: Uint8Array) => {
    if (!active) return;
    try {
      lines.receive(chunk);
    } catch {
      network();
    }
  };
  const close = (code: number | null) => {
    closed = true;
    if (!active) return;
    try {
      lines.finish();
      if (code !== 0 || !protocol.complete()) network();
      if (active) {
        active = false;
        Queue.endUnsafe(queue);
      }
    } catch {
      network();
    }
  };
  child.once("error", blocked);
  child.once("close", close);
  child.stdout.on("data", receive);
  child.stdout.once("error", network);
  child.stdin.once("error", network);
  cancelTimeout = schedule(network, TIMEOUT_MILLIS);
  try {
    child.stdin.end(request.prompt, "utf8");
  } catch {
    network();
  }
  return async () => {
    active = false;
    cancelTimeout();
    child.stdout.off("data", receive);
    if (closed) return;
    await new Promise<void>((resolve) => {
      const finish = () => {
        cancelWait();
        child.off("close", finish);
        resolve();
      };
      const cancelWait = schedule(finish, TERMINATION_MILLIS);
      child.once("close", finish);
      try {
        child.stdin.destroy();
        child.stdout.destroy();
        if (!child.kill("SIGKILL")) finish();
      } catch {
        finish();
      }
    });
  };
};

/** The reviewed synthetic payload goes to stdin. Command-line options are fixed. */
export const fixedChatPilotCli =
  (spawn: SpawnChatPilotCli, schedule: Schedule) =>
  (request: PilotProcessRequest, dispatch: Effect.Effect<void>): Stream.Stream<string, ChatError> =>
    Stream.callback((queue) =>
      Effect.acquireRelease(
        Effect.andThen(
          dispatch,
          Effect.try({
            try: () => {
              const child = spawn(request.executable, argumentsForPilot(), {
                cwd: request.cwd,
                env: request.environment,
                shell: false,
                windowsHide: true,
                stdio: ["pipe", "pipe", "ignore"],
              });
              return processStream(child, request, queue, schedule);
            },
            catch: () => chatError("unavailable"),
          }),
        ),
        (stop) => Effect.promise(stop),
      ),
    );
