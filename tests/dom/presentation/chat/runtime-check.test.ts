import { Deferred, Effect, Layer } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { CHAT, ChatRuntimeProbe, type ChatProbeReport } from "../../../../src/application/chat";
import { communityNote, openRoute } from "../../../support/communities/screen";
import { closeAll } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface(CHAT);

afterEach(closeAll);

const mockProbe = (inspect: ChatRuntimeProbe["Service"]["inspect"]) =>
  Layer.succeed(ChatRuntimeProbe, { inspect });

const found = (auth: Extract<ChatProbeReport, { state: "found" }>["auth"]): ChatProbeReport => ({
  state: "found",
  version: "2.1.332",
  auth,
});

describe("local chat runtime check", () => {
  it("offers a runtime check before a community is chosen without running it automatically", async () => {
    let checks = 0;
    const report = await Effect.runPromise(Deferred.make<ChatProbeReport>());
    const screen = await openRoute(CHAT, "chat-screen", {
      chatRuntimeProbe: mockProbe(
        Effect.andThen(
          Effect.sync(() => {
            checks += 1;
          }),
          Deferred.await(report),
        ),
      ),
      seed: (notes) => {
        notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(1));
        notes.seed("WEG Manager/Gemeinschaften/B.md", communityNote(2));
      },
    });

    expect(screen.q("chat-prompt")).toBeUndefined();
    expect(screen.q("chat-runtime-check-button")).toBeDefined();
    expect(screen.q("chat-runtime-check-result")).toBeUndefined();
    expect(checks).toBe(0);

    await screen.click(screen.q("chat-runtime-check-button"));
    expect(screen.input("chat-runtime-check-button").disabled).toBe(true);
    expect(screen.text("chat-runtime-check-status")).toContain("Laufzeitstatus wird gelesen");
    await screen.click(screen.q("chat-runtime-check-button"));
    expect(checks).toBe(1);
    await Effect.runPromise(Deferred.succeed(report, found("subscription-login")));

    await screen.until(() =>
      expect(screen.text("chat-runtime-check-result")).toContain("Abo-Anmeldung erkannt"),
    );
    expect(screen.text("chat-runtime-check-result")).toContain("Version 2.1.332");
    expect(screen.text("chat-runtime-billing")).toBe("Die Abrechnung bleibt ungeprüft.");
    expect(screen.input("chat-runtime-check-button").disabled).toBe(false);
  });

  it("keeps sending disabled after finding a subscription login", async () => {
    const screen = await openRoute(CHAT, "chat-screen", {
      chatRuntimeProbe: mockProbe(Effect.succeed(found("subscription-login"))),
      seed: (notes) => notes.seed("WEG Manager/Gemeinschaften/A.md", communityNote(1)),
    });

    await screen.click(screen.q("chat-runtime-check-button"));
    await screen.until(() => expect(screen.q("chat-runtime-check-result")).toBeDefined());
    await screen.until(() => expect(screen.input("chat-review").disabled).toBe(false));
    await screen.type("chat-prompt", "Welche Angaben liegen vor?");
    await screen.click(screen.q("chat-review"));
    await screen.until(() => expect(screen.q("chat-send")).toBeDefined());

    expect(screen.text("chat-runtime")).toContain("nicht verfügbar");
    expect(screen.input("chat-send").disabled).toBe(true);
  });

  const cases: readonly (readonly [string, ChatProbeReport, string])[] = [
    ["unsupported", { state: "not-supported" }, "Laufzeitprüfung ist hier nicht verfügbar"],
    ["missing", { state: "not-found" }, "Keine lokale Laufzeit gefunden"],
    ["failed", { state: "failed" }, "Laufzeitstatus konnte nicht gelesen werden"],
    ["signed out", found("signed-out"), "Keine Anmeldung erkannt"],
    [
      "different login",
      found("different-login"),
      "Andere Anmeldung oder Zugangskonfiguration erkannt",
    ],
    ["expired", found("expired"), "Die gemeldete Anmeldung ist abgelaufen"],
    ["unknown", found("unknown"), "Der Anmeldestatus bleibt unklar"],
  ];

  it.each(cases)(
    "shows the %s result and keeps the billing status clear",
    async (_label, report, message) => {
      const screen = await openRoute(CHAT, "chat-screen", {
        chatRuntimeProbe: mockProbe(Effect.succeed(report)),
      });

      await screen.click(screen.q("chat-runtime-check-button"));
      await screen.until(() => expect(screen.text("chat-runtime-check-result")).toContain(message));
      expect(screen.text("chat-runtime-billing")).toBe("Die Abrechnung bleibt ungeprüft.");
    },
  );
});
