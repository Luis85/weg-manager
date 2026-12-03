import { Effect, Layer, Stream } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { CHAT, ChatRuntime } from "../../../../src/application/chat";
import { chatError } from "../../../../src/application/chat/errors";
import { selectCommunity } from "../../../../src/application/communities";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute, openSettings, type Memory } from "../../../support/communities/screen";
import { AW, FOLDER, communityNote, matterNote } from "../../../support/matters/fixture";
import { closeAll } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "settings", section: "help" }, CHAT);

afterEach(closeAll);

const prompt = "Welche Angaben liegen vor?";
const partial = "Synthetische Teilantwort";
const casePath = FOLDER + "/Synthetischer Vorgang.md";
const seed = (notes: Memory): void => {
  notes.seed("WEG Manager/Gemeinschaften/Test.md", communityNote(101));
  notes.seed(
    casePath,
    matterNote(1, {
      community_id: AW,
      outcome: "Synthetische Prüfung",
      next_step: "Messprotokoll prüfen",
    }),
    "Privater Notiztext außerhalb der Vorschau.",
  );
};
const openPilot = async (stream: ChatRuntime["Service"]["stream"]) =>
  openRoute(CHAT, "chat-screen", {
    seed,
    chatRuntime: Layer.succeed(ChatRuntime, {
      status: Effect.succeed("subscription" as const),
      stream,
    }),
  });
type Pilot = Awaited<ReturnType<typeof openPilot>>;
type Request = Parameters<ChatRuntime["Service"]["stream"]>[0];

const reviewQuestion = async (screen: Pilot, question = prompt) => {
  await screen.until(() => expect(screen.input("chat-review").disabled).toBe(false));
  await screen.type("chat-prompt", question);
  await screen.click(screen.q("chat-review"));
  await screen.until(() => expect(screen.q("chat-preview")).toBeDefined());
};

describe("native chat pilot (PBI-47)", () => {
  it("opens from Help and previews an explicitly selected excerpt without an active runtime", async () => {
    const screen = await openSettings("help", { seed });
    await screen.until(() => expect(screen.q("help-open-chat")).toBeDefined());
    await screen.click(screen.q("help-open-chat"));
    await screen.until(() => expect(screen.q("chat-screen")).toBeDefined());
    await screen.until(() => expect(screen.q("chat-context-choice")).toBeDefined());
    await screen.type("chat-prompt", prompt);
    await screen.click(screen.q("chat-context-choice"));
    await screen.click(screen.q("chat-review"));
    await screen.until(() => expect(screen.text("chat-preview")).toContain("Messprotokoll prüfen"));
    expect(screen.text("chat-preview")).not.toContain("Privater Notiztext");
    expect(screen.text("chat-runtime")).toContain("nicht verfügbar");
    expect((screen.q("chat-send") as HTMLButtonElement).disabled).toBe(true);
    await screen.type("chat-prompt", "Welche Angaben fehlen?");
    expect(screen.q("chat-preview")).toBeUndefined();
  });

  it("keeps a cancelled partial response and writes Markdown only after explicit save", async () => {
    const requests: Request[] = [];
    const screen = await openPilot((request) => {
      requests.push(request);
      return Stream.concat(Stream.make(partial), Stream.never);
    });
    await reviewQuestion(screen);
    expect(requests).toEqual([]);
    await screen.click(screen.q("chat-send"));
    await screen.until(() => expect(screen.text("chat-partial")).toBe(partial));
    expect(screen.input("chat-prompt").closest("fieldset")?.disabled).toBe(true);
    await screen.click(screen.q("chat-stop"));
    await screen.until(() => expect(screen.text("chat-history")).toContain("Abgebrochen"));
    expect(screen.text("chat-history")).toContain(partial);
    expect(screen.input("chat-prompt").value).toBe(prompt);
    expect(requests.map(({ prompt: question }) => question)).toEqual([prompt]);
    expect(screen.notes.isFolder("WEG Manager/KI-Gespräche")).toBe(false);
    screen.notes.setFailWrites(true);
    await screen.click(screen.q("chat-save"));
    await screen.until(() => expect(screen.root.querySelector("[role=alert]")).not.toBeNull());
    expect(screen.text("chat-history")).toContain(partial);
    expect(screen.q("chat-saved")).toBeUndefined();
    screen.notes.setFailWrites(false);
    await screen.click(screen.q("chat-save"));
    await screen.until(() => expect(screen.q("chat-saved")).toBeDefined());
    const notes = await screen.runtime.runPromise(NoteStore.use((store) => store.list));
    const saved = notes.filter(
      ({ frontmatter }) => frontmatter["schema"] === "weg-manager.conversation/v1",
    );
    expect(saved).toHaveLength(1);
    const content = saved[0] && screen.notes.body(saved[0].path);
    expect(content).toContain(partial);
    expect(content).toContain(prompt);
    await screen.click(screen.q("chat-reset"));
    expect(screen.q("chat-history")).toBeUndefined();
    expect(screen.input("chat-prompt").value).toBe("");
  });

  it("discloses what a follow-up includes and preserves the question when the runtime reports a limit", async () => {
    const requests: Request[] = [];
    const answer = "Synthetische Antwort mit Bezug";
    const screen = await openPilot((request) => {
      requests.push(request);
      return requests.length === 1
        ? Stream.make(answer)
        : Stream.concat(Stream.make(partial), Stream.fail(chatError("limit")));
    });
    await screen.until(() => expect(screen.input("chat-review").disabled).toBe(false));
    await screen.click(screen.q("chat-review"));
    expect(document.activeElement).toBe(screen.q("chat-prompt"));
    await reviewQuestion(screen);
    await screen.click(screen.q("chat-send"));
    await screen.until(() => expect(screen.text("chat-history")).toContain(answer));
    expect(screen.input("chat-prompt").value).toBe("");
    const followUp = "Was fehlt noch?";
    await reviewQuestion(screen, followUp);
    expect(screen.text("chat-review-history")).toContain(prompt);
    expect(screen.text("chat-review-history")).toContain(answer);
    await screen.click(screen.q("chat-send"));
    await screen.until(() => expect(screen.text("chat-history")).toContain("Nutzungslimit"));
    expect(screen.text("chat-history")).toContain(partial);
    expect(screen.input("chat-prompt").value).toBe(followUp);
    expect(requests[1]?.history).toEqual([{ prompt, answer }]);
    await screen.click(screen.q("chat-reset"));
    await screen.click(screen.q("chat-keep"));
    expect(screen.text("chat-history")).toContain(answer);
    await screen.click(screen.q("chat-reset"));
    await screen.click(screen.q("chat-discard"));
    expect(screen.q("chat-history")).toBeUndefined();
    expect(screen.notes.isFolder("WEG Manager/KI-Gespräche")).toBe(false);
  });

  it("preserves the question and requires fresh review when a selected excerpt changes", async () => {
    const requests: Request[] = [];
    const screen = await openPilot((request) => {
      requests.push(request);
      return Stream.make("Synthetische Antwort zum neuen Auszug");
    });
    await screen.until(() => expect(screen.q("chat-context-choice")).toBeDefined());
    await screen.click(screen.q("chat-context-choice"));
    await reviewQuestion(screen);
    expect(screen.text("chat-preview")).toContain("Messprotokoll prüfen");

    const nextStep = "Protokoll anhand neuer Werte prüfen";
    screen.notes.seed(
      casePath,
      matterNote(1, {
        community_id: AW,
        outcome: "Synthetische Prüfung",
        next_step: nextStep,
      }),
    );
    await screen.click(screen.q("chat-send"));
    await screen.until(() =>
      expect(screen.root.querySelector("[role=alert]")?.textContent).toContain(
        "Die Notizen haben sich seit der Vorschau geändert",
      ),
    );
    expect(requests).toEqual([]);
    expect(screen.input("chat-prompt").value).toBe(prompt);
    expect(screen.q("chat-preview")).toBeUndefined();

    await screen.click(screen.q("chat-review"));
    await screen.until(() => expect(screen.text("chat-preview")).toContain(nextStep));
    expect(requests).toEqual([]);
    await screen.click(screen.q("chat-send"));
    await screen.until(() => expect(screen.text("chat-history")).toContain("zum neuen Auszug"));
    expect(requests).toHaveLength(1);
    expect(requests[0]?.context[0]?.text).toContain(nextStep);
    expect(requests[0]?.context[0]?.text).not.toContain("Messprotokoll prüfen");
  });

  it("keeps a local draft and drops vanished selections after changing community", async () => {
    const other = communityNote(102);
    const screen = await openRoute(CHAT, "chat-screen", {
      seed: (notes) => {
        seed(notes);
        notes.seed("WEG Manager/Gemeinschaften/Andere.md", other);
        notes.seed(
          FOLDER + "/Weitere Prüfung.md",
          matterNote(2, { outcome: "Verbleibender Bezug", next_step: "Werte abgleichen" }),
        );
      },
    });
    await screen.runtime.runPromise(selectCommunity(AW));
    await screen.until(() => expect(screen.all("chat-context-choice")).toHaveLength(2));
    const [first, second] = screen.all("chat-context-choice");
    await screen.click(first);
    await screen.click(second);
    await reviewQuestion(screen);
    expect(screen.text("chat-preview")).toContain("Messprotokoll prüfen");
    await screen.runtime.runPromise(selectCommunity(other.id));
    await screen.until(() => expect(screen.input("chat-prompt").value).toBe(""));
    expect(screen.q("chat-preview")).toBeUndefined();
    screen.notes.removeOutside(casePath);
    await screen.runtime.runPromise(selectCommunity(AW));
    await screen.until(() => expect(screen.input("chat-prompt").value).toBe(prompt));
    await screen.until(() => expect(screen.all("chat-context-choice")).toHaveLength(1));
    expect(screen.input("chat-context-choice").checked).toBe(true);
    expect(screen.q("chat-preview")).toBeUndefined();
    await screen.click(screen.q("chat-review"));
    await screen.until(() => expect(screen.text("chat-preview")).toContain("Werte abgleichen"));
    expect(screen.text("chat-preview")).not.toContain("Messprotokoll prüfen");
  });
});
