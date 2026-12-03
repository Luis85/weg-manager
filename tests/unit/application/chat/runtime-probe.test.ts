import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import {
  ChatRuntimeProbe,
  chatRuntimeStatus,
  classifyChatAuth,
  inspectChatRuntime,
  parseChatVersion,
} from "../../../../src/application/chat";
import { testAdapters } from "../../../support/adapters";

const now = Date.parse("2026-12-03T12:00:00Z");
const subscription = {
  loggedIn: true,
  authMethod: "claude.ai",
  apiProvider: "firstParty",
  subscriptionType: "pro",
};

const auth = (result: Record<string, unknown>, code: number | null = 0, overridden = false) =>
  classifyChatAuth(JSON.stringify(result), code, overridden, now);

describe("chat runtime preflight", () => {
  it("extracts a single version from the native version response", () => {
    expect(parseChatVersion("2.1.332 (Claude Code)\r\n")).toBe("2.1.332");
    expect(parseChatVersion("2.1.332 (other)")).toBeUndefined();
    expect(parseChatVersion("2.1.332 (Claude Code)\nRaw tool output")).toBeUndefined();
    expect(parseChatVersion("")).toBeUndefined();
  });

  it("distinguishes a subscription login, signed-out CLI, and alternative credentials", () => {
    expect(auth({ ...subscription, email: "private@example.test" })).toBe("subscription-login");
    expect(auth({ loggedIn: false, authMethod: "none" }, 1)).toBe("signed-out");
    expect(auth({ ...subscription, authMethod: "api_key" })).toBe("different-login");
    expect(auth({ ...subscription, authMethod: "oauth_token" })).toBe("different-login");
    expect(auth({ ...subscription, authMethod: "third_party" })).toBe("different-login");
    expect(auth(subscription, 0, true)).toBe("different-login");
  });

  it("checks expiry and keeps contradictory or unknown status unverified", () => {
    expect(auth({ ...subscription, loginExpiresAt: "2026-12-03T11:59:59Z" })).toBe("expired");
    expect(auth({ ...subscription, loginExpiresAt: "2026-12-03T12:00:01Z" })).toBe(
      "subscription-login",
    );
    expect(auth({ ...subscription, loginExpiresAt: null })).toBe("subscription-login");
    expect(auth({ ...subscription, loginExpiresAt: "unknown" })).toBe("unknown");
    expect(auth({ ...subscription, apiProvider: "gateway" })).toBe("unknown");
    expect(auth({ ...subscription, subscriptionType: "free" })).toBe("unknown");
    expect(auth({ ...subscription, authMethod: "future" })).toBe("unknown");
    expect(auth(subscription, 1)).toBe("unknown");
    expect(auth({ loggedIn: false, authMethod: "none" }, 0)).toBe("unknown");
    expect(auth(subscription, null)).toBe("unknown");
    expect(classifyChatAuth("not JSON", 0, false, now)).toBe("unknown");
    expect(classifyChatAuth("[]", 0, false, now)).toBe("unknown");
  });

  it("keeps the readiness for sending separate from a positive local login check", async () => {
    const { adapters } = testAdapters();
    const report = { state: "found", version: "2.1.332", auth: "subscription-login" } as const;
    const layer = appServicesLayer(
      {
        ...adapters,
        chatRuntimeProbe: Layer.succeed(ChatRuntimeProbe, { inspect: Effect.succeed(report) }),
      },
      { language: "de", developmentMode: false },
    );
    const output = await Effect.runPromise(
      Effect.all({
        report: inspectChatRuntime,
        runtime: chatRuntimeStatus,
      }).pipe(Effect.provide(layer)),
    );
    expect(output).toEqual({ report, runtime: "unavailable" });
  });

  it("reports an unsupported environment when the host supplies no process adapter", async () => {
    const { adapters } = testAdapters();
    const layer = appServicesLayer(adapters, { language: "de", developmentMode: false });
    await expect(
      Effect.runPromise(inspectChatRuntime.pipe(Effect.provide(layer))),
    ).resolves.toEqual({ state: "not-supported" });
  });
});
