import type { ChildProcessByStdio, SpawnOptionsWithStdioTuple } from "node:child_process";
import type { Readable } from "node:stream";

type ProbeCommand = "version" | "auth";
export type ProbeReply =
  | { readonly state: "completed"; readonly exitCode: number | null; readonly stdout: string }
  | { readonly state: "missing" | "failed" };

export type ChatCliRun = (
  executable: string,
  command: ProbeCommand,
  cwd: string,
  signal: AbortSignal,
  environment?: NodeJS.ProcessEnv,
) => Promise<ProbeReply>;

export type SpawnChatCli = (
  executable: string,
  args: readonly string[],
  options: SpawnOptionsWithStdioTuple<"ignore", "pipe", "ignore">,
) => ChildProcessByStdio<null, Readable, null>;
export type ChatProcessSchedule = (callback: () => void, delay: number) => () => void;

const probeArguments: Readonly<Record<ProbeCommand, readonly string[]>> = {
  version: ["--version"],
  auth: ["auth", "status"],
};
const OUTPUT_BYTES = 32_768;
const TIMEOUT_MILLIS = 5000;
const TERMINATION_MILLIS = 250;
const failed: ProbeReply = { state: "failed" };

const errorReply = (error: unknown): ProbeReply =>
  typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
    ? { state: "missing" }
    : failed;

export const readChatProbeReply = (
  child: ChildProcessByStdio<null, Readable, null>,
  signal: AbortSignal,
  schedule: ChatProcessSchedule,
  timeout = TIMEOUT_MILLIS,
): Promise<ProbeReply> =>
  new Promise((resolve) => {
    let active = true;
    let stopping = false;
    let bytes = 0;
    let stdout = "";
    const decoder = new TextDecoder();
    const finish = (reply: ProbeReply) => {
      if (!active) return;
      active = false;
      cancelTimer();
      signal.removeEventListener("abort", stop);
      child.stdout.off("data", receive);
      resolve(reply);
    };
    const stop = () => {
      if (!active || stopping) return;
      stopping = true;
      stdout = "";
      cancelTimer();
      cancelTimer = schedule(() => finish(failed), TERMINATION_MILLIS);
      child.stdout.destroy();
      try {
        child.kill("SIGKILL");
      } catch {
        finish(failed);
      }
    };
    const receive = (chunk: Uint8Array) => {
      bytes += chunk.byteLength;
      if (bytes > OUTPUT_BYTES) {
        stop();
        return;
      }
      stdout += decoder.decode(chunk, { stream: true });
    };
    // Keep an error listener even when an interrupt settles the caller before Node emits close.
    child.once("error", (error) => {
      if (!stopping) finish(errorReply(error));
    });
    child.once("close", (exitCode) =>
      finish(
        stopping ? failed : { state: "completed", exitCode, stdout: stdout + decoder.decode() },
      ),
    );
    let cancelTimer = schedule(stop, timeout);
    child.stdout.once("error", stop);
    child.stdout.on("data", receive);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) stop();
  });

/** Runs only the two status commands. The CLI inherits the actual desktop environment. */
export const fixedChatCli =
  (spawn: SpawnChatCli, schedule: ChatProcessSchedule): ChatCliRun =>
  (executable, command, cwd, signal, environment) => {
    if (signal.aborted) return Promise.resolve(failed);
    try {
      return readChatProbeReply(
        spawn(executable, probeArguments[command], {
          cwd,
          ...(environment === undefined ? {} : { env: environment }),
          shell: false,
          windowsHide: true,
          stdio: ["ignore", "pipe", "ignore"],
        }),
        signal,
        schedule,
      );
    } catch (error) {
      return Promise.resolve(errorReply(error));
    }
  };
