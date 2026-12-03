import { Effect, Layer, Stream } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { CHAT, ChatPilotHost, type ChatPilotPreview } from "../../../../src/application/chat";
import { de } from "../../../../src/application/messages";
import { closeAll, openRoute, openSettings } from "../../../support/communities/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "settings", section: "help" }, CHAT);

afterEach(closeAll);

type SyntheticStream = (
  request: ChatPilotPreview,
) => ReturnType<ChatPilotHost["Service"]["stream"]>;

const pilotHost = (
  stream: SyntheticStream,
  runtimeCheck: ChatPilotHost["Service"]["inspect"] = Effect.succeed("eligible" as const),
) =>
  Layer.succeed(ChatPilotHost, {
    available: true,
    inspect: runtimeCheck,
    stream: (request, onDispatch) => Stream.unwrap(Effect.map(onDispatch, () => stream(request))),
  });

const openPilot = async (
  stream: SyntheticStream,
  runtimeCheck?: ChatPilotHost["Service"]["inspect"],
) => {
  const screen = await openRoute(CHAT, "chat-screen", {
    chatPilotHost: pilotHost(stream, runtimeCheck),
  });
  await screen.until(() => expect(screen.q("chat-pilot")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof openPilot>>;

const inspect = async (screen: Screen) => {
  await screen.click(screen.q("chat-pilot-inspect"));
  await screen.until(() => expect(screen.text("chat-pilot-readiness")).toContain("Abo-Anmeldung"));
};

const attest = async (screen: Screen) => {
  await screen.click(screen.q("chat-pilot-personal-plan"));
  await screen.click(screen.q("chat-pilot-credits-off"));
  await screen.click(screen.q("chat-pilot-isolated"));
};

describe("Windows chat pilot", () => {
  it("reviews only the selected synthetic excerpt and sends it once on explicit approval", async () => {
    const requests: ChatPilotPreview[] = [];
    const screen = await openPilot((request) => {
      requests.push(request);
      return Stream.make("Synthetische Antwort\n[Text](https://example.test/) \uD800\u{1F600}");
    });

    await screen.click(screen.q("chat-pilot-excerpt-deadline"));
    await screen.click(screen.q("chat-pilot-review"));
    await screen.until(() => expect(screen.text("chat-pilot-preview")).toContain("Beleg S1"));
    expect(screen.text("chat-pilot-preview")).not.toContain("Beleg S2");
    expect(screen.input("chat-pilot-launch").disabled).toBe(true);

    await inspect(screen);
    expect(screen.input("chat-pilot-launch").disabled).toBe(true);
    expect(requests).toEqual([]);

    await attest(screen);
    expect(screen.input("chat-pilot-launch").disabled).toBe(false);
    expect(requests).toEqual([]);
    await screen.click(screen.q("chat-pilot-launch"));

    await screen.until(() =>
      expect(screen.text("chat-pilot-result")).toContain("Synthetische Antwort"),
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]?.context).toHaveLength(1);
    expect(requests[0]?.context[0]?.id).toBe("deadline");
    expect(requests[0]?.context[0]?.text).toContain("Beleg S1");
    expect(screen.q("chat-pilot-launch")).toBeUndefined();
    const download = screen.q("chat-pilot-download");
    expect(download?.getAttribute("download")).toBe("weg-manager-ki-test.md");
    const href = download?.getAttribute("href") ?? "";
    const transcript = decodeURIComponent(href.slice(href.indexOf(",") + 1));
    expect(transcript).toContain("    Beleg S1");
    expect(transcript).toContain("    [Text](https://example.test/) \uFFFD\u{1F600}");
  });

  it("requires fresh approval after editing the selection and retains the partial reply on Stop", async () => {
    const partial = "Synthetische Teilantwort";
    const screen = await openPilot(() => Stream.concat(Stream.make(partial), Stream.never));
    await inspect(screen);
    await screen.click(screen.q("chat-pilot-excerpt-deadline"));
    await screen.click(screen.q("chat-pilot-review"));
    await screen.until(() => expect(screen.text("chat-pilot-preview")).toContain("Beleg S1"));
    await attest(screen);
    expect(screen.input("chat-pilot-launch").disabled).toBe(false);

    await screen.click(screen.q("chat-pilot-excerpt-response"));
    expect(screen.q("chat-pilot-preview")).toBeUndefined();
    await screen.click(screen.q("chat-pilot-review"));
    await screen.until(() => expect(screen.text("chat-pilot-preview")).toContain("Beleg S2"));
    expect(screen.input("chat-pilot-launch").disabled).toBe(true);
    await attest(screen);

    await screen.click(screen.q("chat-pilot-launch"));
    await screen.until(() => expect(screen.text("chat-pilot-partial")).toBe(partial));
    await screen.click(screen.q("chat-pilot-stop"));
    await screen.until(() => expect(screen.text("chat-pilot-result")).toContain("Abgebrochen"));
    expect(screen.text("chat-pilot-result")).toContain(partial);
    expect(screen.text("chat-pilot-preview")).toContain("Beleg S1");
    expect(screen.text("chat-pilot-preview")).toContain("Beleg S2");
    const href = screen.q("chat-pilot-download")?.getAttribute("href") ?? "";
    expect(decodeURIComponent(href.slice(href.indexOf(",") + 1))).toContain(`    ${partial}`);
    expect(screen.q("chat-pilot-launch")).toBeUndefined();
  });

  it("keeps the preview usable if the user stops during preflight before an attempt", async () => {
    let checks = 0;
    let starts = 0;
    const screen = await openPilot(
      () => {
        starts += 1;
        return Stream.make("Synthetische Antwort nach erneuter Prüfung");
      },
      Effect.suspend(() => {
        checks += 1;
        return checks === 2 ? Effect.never : Effect.succeed("eligible" as const);
      }),
    );
    await inspect(screen);
    await screen.click(screen.q("chat-pilot-excerpt-deadline"));
    await screen.click(screen.q("chat-pilot-review"));
    await screen.until(() => expect(screen.text("chat-pilot-preview")).toContain("Beleg S1"));
    await attest(screen);
    await screen.click(screen.q("chat-pilot-launch"));
    await screen.until(() => expect(checks).toBe(2));
    await screen.click(screen.q("chat-pilot-stop"));

    await screen.until(() => expect(screen.q("chat-pilot-stop")).toBeUndefined());
    expect(starts).toBe(0);
    expect(screen.q("chat-pilot-download")).toBeUndefined();
    expect(screen.text("chat-pilot-preview")).toContain("Beleg S1");
    expect(screen.input("chat-pilot-launch").disabled).toBe(true);
    await inspect(screen);
    expect(screen.input("chat-pilot-launch").disabled).toBe(true);
    await attest(screen);
    await screen.click(screen.q("chat-pilot-launch"));
    await screen.until(() =>
      expect(screen.text("chat-pilot-result")).toContain(
        "Synthetische Antwort nach erneuter Prüfung",
      ),
    );
    expect(starts).toBe(1);
  });

  it("retains the partial test transcript when leaving and reopening the chat", async () => {
    const partial = "Teilantwort vor dem Verlassen";
    const screen = await openSettings("help", {
      chatPilotHost: pilotHost(() => Stream.concat(Stream.make(partial), Stream.never)),
    });
    await screen.until(() => expect(screen.q("help-open-chat")).toBeDefined());
    await screen.click(screen.q("help-open-chat"));
    await screen.until(() => expect(screen.q("chat-pilot")).toBeDefined());
    await inspect(screen);
    await screen.click(screen.q("chat-pilot-excerpt-deadline"));
    await screen.click(screen.q("chat-pilot-review"));
    await screen.until(() => expect(screen.text("chat-pilot-preview")).toContain("Beleg S1"));
    await attest(screen);
    await screen.click(screen.q("chat-pilot-launch"));
    await screen.until(() => expect(screen.text("chat-pilot-partial")).toBe(partial));

    await screen.click(screen.button(de.shell.frame.back));
    await screen.until(() => expect(screen.q("help-open-chat")).toBeDefined());
    await screen.click(screen.q("help-open-chat"));
    await screen.until(() => expect(screen.text("chat-pilot-result")).toContain(partial));
    expect(screen.text("chat-pilot-result")).toContain("Abgebrochen");
    expect(screen.text("chat-pilot-preview")).toContain("Beleg S1");
    expect(screen.q("chat-pilot-download")).toBeDefined();
    expect(screen.q("chat-pilot-launch")).toBeUndefined();
  });
});
