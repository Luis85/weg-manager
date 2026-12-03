import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { posix } from "node:path";
import { FileSystemAdapter } from "obsidian";
import { afterEach, vi } from "vitest";
import { ChatRuntimeProbe } from "../../../../src/application/chat";
import { chatRuntimeProbeLayer } from "../../../../src/infrastructure/obsidian/chat";
import { createTestPlugin, Plugin } from "../../../support/obsidian";
import { asObsidianPlugin } from "../../../support/obsidian/real";

vi.mock("obsidian", async () => ({
  ...(await import("@test/obsidian")),
  FileSystemAdapter: class {
    getBasePath() {
      return "/vault";
    }
  },
}));

class FixturePlugin extends Plugin {}

const pluginWithVault = () => {
  const { plugin, app } = createTestPlugin(FixturePlugin);
  Object.defineProperty(app.vault, "adapter", {
    value: Object.create(FileSystemAdapter.prototype) as FileSystemAdapter,
  });
  return asObsidianPlugin(plugin);
};

afterEach(() => vi.unstubAllGlobals());

describe("the installed chat status adapter", () => {
  it.effect("waits for explicit inspection and bounds stalled PATH resolution", () =>
    Effect.gen(function* () {
      const lookupStarted = yield* Deferred.make<void>();
      const resolvedDirectory = yield* Deferred.make<string>();
      const spawn = vi.fn<() => void>();
      const lookup = (path: string) =>
        path === "/native"
          ? Effect.runPromise(
              Effect.andThen(
                Deferred.succeed(lookupStarted, undefined),
                Deferred.await(resolvedDirectory),
              ),
            )
          : Promise.resolve(path);
      const modules: Record<string, unknown> = {
        process: { platform: "linux", env: { PATH: "/native" } },
        fs: {
          promises: {
            realpath: lookup,
            lstat: async () => ({ isFile: () => true, isSymbolicLink: () => false }),
            access: async () => undefined,
            open: async () => ({
              read: async (target: Uint8Array) => {
                target.set([0x7f, 0x45, 0x4c, 0x46]);
                return { bytesRead: 4 };
              },
              close: async () => undefined,
            }),
          },
          constants: { X_OK: 1 },
        },
        path: posix,
        os: { tmpdir: () => "/tmp" },
        child_process: { spawn },
      };
      const load = vi.fn<(module: string) => unknown>((module) => modules[module]);
      vi.stubGlobal("window", { require: load });
      const layer = chatRuntimeProbeLayer(pluginWithVault());
      const check = yield* ChatRuntimeProbe.use((probe) => Effect.succeed(probe.inspect)).pipe(
        Effect.provide(layer),
      );
      assert.strictEqual(load.mock.calls.length, 0);

      const fork = yield* Effect.forkChild(check);
      yield* Deferred.await(lookupStarted);
      yield* TestClock.adjust("12 seconds");
      assert.deepStrictEqual(yield* Fiber.join(fork), { state: "failed" });

      yield* Deferred.succeed(resolvedDirectory, "/native");
      yield* Effect.promise(
        () =>
          new Promise<void>((resume) => {
            setImmediate(resume);
          }),
      );
      assert.strictEqual(spawn.mock.calls.length, 0);
    }),
  );
});
