import { Effect, Layer, Stream } from "effect";
import { FileSystemAdapter, Platform, type Plugin } from "obsidian";
import {
  ChatPilotHost,
  ChatRuntimeProbe,
  chatError,
  type ChatPilotReadiness,
  type ChatProbeReport,
} from "../../../application/chat";
import { inspectDesktopChat, type DesktopChatHost } from "./desktop-probe";
import {
  prepareWindowsPilot,
  releaseWindowsPilot,
  type WindowsPilotHost,
} from "./pilot-eligibility";
import { fixedChatPilotCli } from "./pilot-process";
import { fixedWindowsPilotPolicy } from "./pilot-windows-policy";
import { fixedChatCli, type ChatProcessSchedule } from "./probe-process";

type DesktopRequire = (module: "fs" | "path" | "os" | "process" | "child_process") => unknown;

const schedule: ChatProcessSchedule = (callback, delay) => {
  const timer = window.setTimeout(callback, delay);
  return () => window.clearTimeout(timer);
};

const desktopHost = () => {
  const load = (window as { require?: DesktopRequire }).require;
  if (load === undefined) return;
  const desktopProcess = load("process") as Pick<typeof import("node:process"), "platform" | "env">;
  const { platform, env: environment } = desktopProcess;
  if (platform !== "win32" && platform !== "darwin" && platform !== "linux") return;
  const { tmpdir } = load("os") as Pick<typeof import("node:os"), "tmpdir">;
  const { promises, constants } = load("fs") as Pick<
    typeof import("node:fs"),
    "promises" | "constants"
  >;
  const { spawn } = load("child_process") as Pick<typeof import("node:child_process"), "spawn">;
  return {
    platform,
    environment,
    temporaryRoot: tmpdir(),
    paths: load("path") as DesktopChatHost["paths"],
    files: promises,
    executableAccess: constants.X_OK,
    run: fixedChatCli(spawn, schedule),
    spawn,
    now: Date.now,
  };
};

/** Runs on explicit inspection only and supplies no model execution capability. */
export const chatRuntimeProbeLayer = (plugin: Plugin) =>
  Layer.succeed(ChatRuntimeProbe, {
    inspect: Effect.promise(async (signal): Promise<ChatProbeReport> => {
      if (!Platform.isDesktopApp || signal.aborted) return { state: "not-supported" };
      try {
        const adapter = plugin.app.vault.adapter;
        if (!(adapter instanceof FileSystemAdapter)) return { state: "not-supported" };
        const host = desktopHost();
        return host === undefined
          ? { state: "not-supported" }
          : await inspectDesktopChat(adapter.getBasePath(), host, signal);
      } catch {
        return { state: "failed" };
      }
    }).pipe(
      Effect.timeoutOrElse({
        duration: "12 seconds",
        orElse: () => Effect.succeed<ChatProbeReport>({ state: "failed" }),
      }),
    ),
  });

const windowsPilot = (plugin: Plugin) => {
  if (!Platform.isDesktopApp || !Platform.isWin) return;
  const adapter = plugin.app.vault.adapter;
  if (!(adapter instanceof FileSystemAdapter)) return;
  const native = desktopHost();
  if (native?.platform !== "win32") return;
  const host: WindowsPilotHost = {
    ...native,
    policy: fixedWindowsPilotPolicy(native.spawn, schedule),
  };
  return { host, vault: adapter.getBasePath(), run: fixedChatPilotCli(native.spawn, schedule) };
};

const pilotAvailability = async (
  plugin: Plugin,
  signal: AbortSignal,
): Promise<ChatPilotReadiness> => {
  try {
    const pilot = windowsPilot(plugin);
    if (pilot === undefined) return "blocked";
    const session = await prepareWindowsPilot(pilot.vault, pilot.host, signal);
    if (session === undefined) return "blocked";
    await releaseWindowsPilot(pilot.host, session);
    return signal.aborted ? "blocked" : "eligible";
  } catch {
    return "blocked";
  }
};

/** Enabled only by the private build. The standard runtime still cannot send vault data. */
export const windowsChatPilotHostLayer = (plugin: Plugin) =>
  Layer.succeed(ChatPilotHost, {
    available: Platform.isDesktopApp && Platform.isWin,
    inspect: Effect.promise((signal) => pilotAvailability(plugin, signal)),
    stream: (preview, dispatch) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const pilot = yield* Effect.try({
            try: () => windowsPilot(plugin),
            catch: () => chatError("unavailable"),
          }).pipe(
            Effect.filterOrFail(
              (found) => found !== undefined,
              () => chatError("unavailable"),
            ),
          );
          const session = yield* Effect.acquireRelease(
            Effect.promise((signal) => prepareWindowsPilot(pilot.vault, pilot.host, signal)).pipe(
              Effect.filterOrFail(
                (found) => found !== undefined,
                () => chatError("unavailable"),
              ),
            ),
            (resource) => Effect.promise(() => releaseWindowsPilot(pilot.host, resource)),
            { interruptible: true },
          );
          const prompt = JSON.stringify({
            question: preview.prompt,
            excerpts: preview.context.map(({ text }) => text),
          });
          return pilot.run({ ...session, prompt }, dispatch);
        }),
      ),
  });
