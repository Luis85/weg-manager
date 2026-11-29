import { afterEach, describe, expect, it } from "vitest";
import { AppEvent } from "../../../../src/application/events";
import { NoteStore } from "../../../../src/application/notes";
import { EventBus } from "../../../../src/application/shell";
import { openRoute } from "../../../support/communities/screen";
import { AW, MANAGER, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const RECEIPT = "dispatch-00000000-0000-4000-8000-000000000071";
const BUNDLE = "message-bundle-00000000-0000-4000-8000-000000000072";
const DRAFT = "message-draft-00000000-0000-4000-8000-000000000073";
const CARD = "decision-card-00000000-0000-4000-8000-000000000074";
const M = matterId(1);
const CASE = "Dachreparatur";

const openWeek = async (withReceipt: boolean) => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    today: "2026-11-23",
    seed: (notes) => {
      vault([
        "Dach.md",
        matterNote(1, {
          kind: "manager_promise",
          outcome: CASE,
          promised_on: "2026-11-08",
          status: "open",
        }),
      ])(notes);
      if (!withReceipt) return;
      notes.seed("WEG Manager/Quellen/Protokoll.md", {
        schema: "weg-manager.source/v1",
        id: "source-00000000-0000-4000-8000-000000000075",
        subject: "Protokoll",
        kind: "document",
        origin: "Ablage",
        files: ["[[Quellen/Angebot.pdf]]", "[[Unterlagen/Protokoll.pdf]]"],
        community_id: AW,
        matter_ids: [M],
      });
      notes.seed("WEG Manager/Entscheidungskarten/Dach.md", {
        schema: "weg-manager.decision-card/v1",
        id: CARD,
        title: CASE,
        community_id: AW,
        matter_ids: [M],
        option_1_label: "Rückfrage",
        option_1_consequences: "Termin klären",
        status: "decided",
        choice: "option_1",
        decided_at: "2026-11-14T10:00:00.000Z",
      });
      notes.seed(
        "WEG Manager/Nachrichtenentwürfe/Dach.md",
        {
          schema: "weg-manager.message-draft/v1",
          id: DRAFT,
          title: CASE,
          community_id: AW,
          matter_ids: [M],
          decision_card_id: CARD,
          decision_choice: "option_1",
          decision_confirmed_at: "2026-11-14T10:00:00.000Z",
          recipient_ids: [MANAGER],
        },
        "Bitte teile uns den Termin mit.",
      );
      notes.seed(
        "WEG Manager/Nachrichtenbündel/Dach.md",
        {
          schema: "weg-manager.message-bundle/v1",
          id: BUNDLE,
          title: CASE,
          community_id: AW,
          matter_ids: [M],
          recipient_id: MANAGER,
          draft_ids: [DRAFT],
          language: "de",
        },
        "Bitte teile uns den Termin mit.",
      );
      notes.seed("WEG Manager/Versandnachweise/Dach.md", {
        schema: "weg-manager.dispatch/v1",
        id: RECEIPT,
        title: "Rückfrage zum Dach",
        community_id: AW,
        matter_ids: [M],
        message_bundle_id: BUNDLE,
        sent_on: "2026-11-16",
        channel: "mail",
        recipient_id: MANAGER,
        recipient_label: "Verwaltung",
        text: "Bitte teile uns den Termin mit.",
      });
    },
  });
  await screen.until(() => expect(screen.q("escalation-case")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof openWeek>>;
const allNotes = (screen: Screen) =>
  screen.runtime.runPromise(NoteStore.use((store) => store.list));
const notifyFile = (screen: Screen, event: AppEvent) =>
  screen.runtime.runPromise(EventBus.use((bus) => bus.publish(event)));

describe("checking proposals for a management promise (PBI-21)", () => {
  it("does not permit evidence confirmation while the vault index is pending", async () => {
    const screen = await openRoute({ name: "week" }, "week-screen", {
      ready: false,
      seed: vault(["Dach.md", matterNote(1, { outcome: CASE })]),
    });
    expect(screen.q("week-escalation")).toBeDefined();
    expect(screen.q("escalation-check-sources")).toBeUndefined();
    expect(screen.q("escalation-proposal")).toBeUndefined();
    await screen.vaultReady();
    await screen.until(() => expect(screen.q("escalation-check-sources")).toBeDefined());
    expect(screen.q("escalation-proposal")).toBeUndefined();
  });

  it("shows a known gap, and derives a proposal only after the case's source review", async () => {
    const screen = await openWeek(false);
    const before = await allNotes(screen);
    expect(screen.text("escalation-case")).toContain(CASE);
    expect(screen.text("escalation-case")).toContain("2026-11-08");
    expect(screen.text("escalation-case")).toContain("Kein tatsächlicher Versand");
    expect(screen.q("escalation-proposal")).toBeUndefined();
    await screen.click(screen.q("escalation-check-sources"));
    expect(screen.text("escalation-proposal")).toContain("Termin erfragen");
    expect(await allNotes(screen)).toEqual(before);
    await screen.click(screen.q("escalation-check-sources"));
    expect(screen.q("escalation-proposal")).toBeUndefined();
  });

  it("assigns the actual receipt explicitly and still waits through the communicated date", async () => {
    const screen = await openWeek(true);
    expect(screen.text("escalation-case")).toContain("2026-11-16");
    expect(screen.text("escalation-case")).toContain("Protokoll");
    await screen.click(screen.q("escalation-check-sources"));
    expect(screen.q("escalation-assessment")).toBeDefined();
    await screen.click(screen.q("escalation-assign"));
    expect(screen.input("escalation-stage").value).toBe("");
    await choose(screen.q("escalation-stage"), "request_reply");
    await screen.type("escalation-response-due", "2026-11-30");
    await screen.click(screen.q("escalation-assign-save"));
    await screen.until(() => expect(screen.text("escalation-case")).toContain("2026-11-30"));
    expect(screen.q("escalation-proposal")).toBeUndefined();
    expect(screen.text("escalation-assessment")).toContain("2026-11-30");

    await screen.click(screen.q("escalation-check-sources"));
    expect(screen.text("escalation-assessment")).toContain("2026-11-30");
    expect(screen.q("escalation-proposal")).toBeUndefined();
    await notifyFile(
      screen,
      AppEvent.FileModified({ path: "WEG Manager/Quellen/Protokoll.md", extension: "md" }),
    );
    await screen.until(() => expect(screen.input("escalation-check-sources").checked).toBe(false));
    expect(screen.text("escalation-assessment")).toContain("2026-11-30");
    await screen.click(screen.q("escalation-check-sources"));
    await notifyFile(
      screen,
      AppEvent.FileModified({ path: "Quellen/Angebot.pdf", extension: "pdf" }),
    );
    await screen.until(() => expect(screen.input("escalation-check-sources").checked).toBe(false));
    await screen.click(screen.q("escalation-check-sources"));
    await notifyFile(
      screen,
      AppEvent.FileCreated({
        path: "WEG Manager/Quellen/Unterlagen/Protokoll.pdf",
        extension: "pdf",
      }),
    );
    await screen.until(() => expect(screen.input("escalation-check-sources").checked).toBe(false));
    const records = await allNotes(screen);
    const assignments = records.filter(
      (note) => note.frontmatter?.["schema"] === "weg-manager.escalation-assignment/v1",
    );
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.frontmatter).toMatchObject({
      matter_id: M,
      dispatch_id: RECEIPT,
      response_due_on: "2026-11-30",
    });
    await screen.click(screen.q("escalation-assign"));
    expect(screen.input("escalation-stage").value).toBe("request_reply");
    await choose(screen.q("escalation-stage"), "not_escalation");
    expect(screen.q("escalation-response-due")).toBeUndefined();
    await screen.click(screen.q("escalation-assign-save"));
    await screen.until(() =>
      expect(screen.text("escalation-receipt")).toContain("Kein Eskalationsschritt"),
    );
    const updated = (await allNotes(screen)).filter(
      (note) => note.frontmatter?.["schema"] === "weg-manager.escalation-assignment/v1",
    );
    expect(updated).toHaveLength(1);
    expect(updated[0]?.frontmatter?.["stage"]).toBe("not_escalation");
    expect(updated[0]?.frontmatter).not.toHaveProperty("response_due_on");
  });
});
