import { Effect, Layer } from "effect";
import { FileSystemAdapter, Platform, type Plugin } from "obsidian";
import { ChatRuntimeProbe, type ChatProbeReport } from "../../../application/chat";
import { inspectDesktopChat, type DesktopChatHost } from "./desktop-probe";
import { fixedChatCli } from "./probe-process";

type DesktopRequire = (module: "fs" | "path" | "os" | "process" | "child_process") => unknown;

const desktopHost = (): DesktopChatHost | undefined => {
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
    run: fixedChatCli(spawn, (callback, delay) => {
      const timer = window.setTimeout(callback, delay);
      return () => window.clearTimeout(timer);
    }),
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
