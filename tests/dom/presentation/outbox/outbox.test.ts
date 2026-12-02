import { Result } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import {
  classifySourceContent,
  confirmSourceClassification,
  readSourceClassification,
  sourceList,
} from "../../../../src/application/matters";
import { openRoute } from "../../../support/communities/screen";
import {
  AW,
  MANAGER,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
} from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const OTHER = contactId(202);
const TASKS = ["Dach klären", "Fassade klären", "Tiefgarage prüfen"] as const;
const ORIGINALS = ["Quellen/Dach.pdf", "Quellen/Fassade.pdf", "Quellen/Garage.pdf"] as const;
const CONFIRMED = "2026-11-24T10:00:00.000Z";
const CLOSING = "Freundliche Grüße aus dem Beirat";

const decision = (index: number, community: string, title: string) => ({
  schema: "weg-manager.decision-card/v1",
  id: `decision-card-00000000-0000-4000-8000-00000000000${index}`,
  title,
  community_id: community,
  matter_ids: [matterId(index)],
  option_1_label: title,
  option_1_consequences: "Die Rückfrage ist geklärt.",
  choice: "option_1",
  decided_at: CONFIRMED,
  status: "decided",
});

const draft = (index: number, community: string, recipient: string, title: string) => ({
  schema: "weg-manager.message-draft/v1",
  id: `message-draft-00000000-0000-4000-8000-00000000000${index}`,
  title,
  community_id: community,
  decision_card_id: decision(index, community, title).id,
  decision_confirmed_at: CONFIRMED,
  decision_choice: "option_1",
  decision_revision: 0,
  matter_ids: [matterId(index)],
  recipient_ids: [recipient],
});

const openOutbox = async () => {
  const screen = await openRoute({ name: "outbox" }, "outbox-screen", {
    seed: (notes) => {
      vault(
        ["Dach.md", matterNote(1, { outcome: TASKS[0] })],
        ["Fassade.md", matterNote(2, { outcome: TASKS[1] })],
        ["Garage.md", matterNote(3, { outcome: TASKS[2], community_id: TG })],
      )(notes);
      notes.seed(
        "WEG Manager/Gemeinschaften/Ahornweg.md",
        communityNote(101, {
          name: "Ahornweg",
          short_code: "AW",
          board_name: "Beiratskontakt",
          board_role: "Verwaltungsbeirat",
          closing_de: CLOSING,
        }),
      );
      notes.seed(
        "WEG Manager/Kontakte/Garagenverwaltung.md",
        contactNote(202, TG, {
          name: "Garagenverwaltung",
          roles: [`${TG}:manager`],
        }),
      );
      TASKS.forEach((title, n) => {
        const index = n + 1;
        const community = n < 2 ? AW : TG;
        const recipient = n < 2 ? MANAGER : OTHER;
        notes.seed(
          `WEG Manager/Entscheidungskarten/${title}.md`,
          decision(index, community, title),
        );
        notes.seed(
          `WEG Manager/Nachrichtenentwürfe/${title}.md`,
          draft(index, community, recipient, title),
          `Bitte ${title.toLowerCase()}.`,
        );
        notes.seed(`WEG Manager/Quellen/${title}.md`, {
          schema: "weg-manager.source/v1",
          id: `source-00000000-0000-4000-8000-00000000000${index}`,
          subject: title,
          kind: "document",
          community_id: community,
          matter_ids: [matterId(index)],
          origin: "Ablage",
          files: [`[[${ORIGINALS[n]}]]`],
        });
      });
    },
  });
  ORIGINALS.forEach((path) => screen.files.seed(path));
  await screen.until(() => expect(screen.all("outbox-suggestion")).toHaveLength(2));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openOutbox>>;

const begin = async (screen: Screen) => {
  const suggestion = screen
    .all("outbox-suggestion")
    .find((row) => row.textContent.includes("Ahornweg"));
  const trigger = suggestion?.querySelector<HTMLElement>("[data-testid=outbox-build]") ?? undefined;
  await screen.click(trigger);
  await screen.until(() => expect(screen.q("outbox-bundle-form")).toBeDefined());
  return trigger;
};
const raw = (screen: Screen, id: string) => screen.q(id)?.textContent ?? "";

describe("the outbox bundle preview and clipboard (PBI-18)", () => {
  it("keeps an unreviewed original internal and copies the authored text independently", async () => {
    const screen = await openOutbox();
    await begin(screen);
    expect(screen.all("outbox-draft-choice")).toHaveLength(2);
    await screen.click(screen.q("outbox-bundle-render-preview"));
    expect(screen.q("outbox-occasion")?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.q("outbox-occasion"));

    await screen.type("outbox-occasion", "Rückfragen zum Dach");
    await screen.click(screen.all("outbox-draft-choice")[1]);
    await screen.click(screen.q("outbox-bundle-render-preview"));
    await screen.until(() => expect(screen.q("outbox-bundle-preview")).toBeDefined());
    expect(raw(screen, "outbox-bundle-preview-body")).toContain("Bitte dach klären.");
    expect(raw(screen, "outbox-bundle-preview-body")).not.toContain("Bitte fassade klären.");
    expect(raw(screen, "outbox-bundle-preview-body")).toContain(CLOSING);
    expect(raw(screen, "outbox-bundle-preview-body")).toContain("Beiratskontakt");
    const attachments = screen.all("outbox-attachment-choice");
    expect(attachments).toHaveLength(1);
    expect((attachments[0] as HTMLInputElement).checked).toBe(false);
    await screen.click(screen.q("outbox-original-open"));
    expect(screen.files.opened()).toEqual([ORIGINALS[0]]);
    await screen.click(attachments[0]);
    expect(screen.q("outbox-bundle-preview-attachments")).toBeUndefined();
    expect(screen.text("outbox-attachment-disclosure")).toContain("Ungeprüft");
    expect(screen.text("outbox-original-paths")).toContain(ORIGINALS[0]);
    await screen.click(screen.q("outbox-bundle-save"));

    await screen.until(() => expect(screen.q("outbox-bundle")).toBeDefined());
    const notes = await screen.runtime.runPromise(NoteStore.use((store) => store.list));
    const bundle = notes.find(
      (note) => note.frontmatter?.["schema"] === "weg-manager.message-bundle/v1",
    );
    if (bundle?.frontmatter === undefined) throw new Error("Saved bundle is missing");
    expect(bundle?.frontmatter).toMatchObject({
      community_id: AW,
      recipient_id: MANAGER,
      matter_ids: [matterId(1)],
      closing_de: CLOSING,
      attachment_paths: [ORIGINALS[0]],
    });
    expect(bundle?.frontmatter).not.toHaveProperty("sent");

    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() => expect(screen.q("outbox-bundle-copy")).toBeDefined());
    await screen.until(() =>
      expect(screen.text("outbox-attachment-disclosure")).toContain("Ungeprüft"),
    );
    expect(screen.q("outbox-bundle-copy-attachments")).toBeUndefined();
    const shown = raw(screen, "outbox-bundle-preview-body");
    await screen.click(screen.q("outbox-bundle-copy"));
    expect(screen.clipboard.writes()).toEqual([shown]);

    screen.notes.seed(bundle.path, bundle.frontmatter, "Später bearbeiteter Text.");
    await screen.click(screen.q("outbox-bundle-copy"));
    expect(screen.clipboard.writes()).toHaveLength(1);
    expect(screen.text("outbox-bundle")).toContain("Vorschau ist überholt");
    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() =>
      expect(raw(screen, "outbox-bundle-preview-body")).toContain("Später bearbeiteter Text."),
    );
    await screen.click(screen.q("outbox-bundle-copy"));
    expect(screen.clipboard.writes().at(-1)).toBe(raw(screen, "outbox-bundle-preview-body"));
  });

  it("copies only the selected approved names from a bundle with mixed disclosures", async () => {
    const screen = await openOutbox();
    const list = await screen.runtime.runPromise(sourceList);
    const source = list.records.find(({ values }) => values.subject === TASKS[0]);
    if (source === undefined) throw new Error("Source fixture is missing");
    const original = async () => {
      const projection = await screen.runtime.runPromise(readSourceClassification(source));
      const [item] = projection.originals;
      if (item === undefined) throw new Error("Original fixture is missing");
      return item;
    };
    await screen.runtime.runPromise(
      classifySourceContent(source, await original(), {
        classification: "information",
        reason: "",
      }),
    );
    await screen.runtime.runPromise(confirmSourceClassification(source, await original()));

    await begin(screen);
    await screen.type("outbox-occasion", "Beide Rückfragen");
    await screen.click(screen.q("outbox-bundle-render-preview"));
    await screen.until(() => expect(screen.all("outbox-attachment-choice")).toHaveLength(2));
    const [one, two] = screen.all("outbox-attachment-choice");
    await screen.click(one);
    await screen.click(two);
    await screen.click(screen.q("outbox-bundle-save"));
    await screen.until(() => expect(screen.q("outbox-bundle-open")).toBeDefined());
    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() => expect(screen.all("outbox-attachment-copy-choice")).toHaveLength(1));
    expect(screen.input("outbox-attachment-copy-choice").value).toBe(ORIGINALS[0]);
    expect(screen.text("outbox-attachment-disclosure")).toContain("Ungeprüft");
    await screen.click(screen.q("outbox-bundle-copy-attachments"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual(["Dach.pdf"]));
  });

  it("returns focus to the suggestion and protects a changed preview before closing", async () => {
    const screen = await openOutbox();
    const trigger = await begin(screen);
    await screen.type("outbox-occasion", "Vormerkung");
    await screen.click(screen.button("Abbrechen"));
    await screen.until(() => expect(screen.q("discard-dialog")).toBeDefined());
    await screen.click(screen.button("Verwerfen"));
    await screen.until(() => expect(screen.q("outbox-bundle-form")).toBeUndefined());
    await screen.until(() => expect(document.activeElement).toBe(trigger));
  });

  it("replaces removed attachment names with a neutral marker in an open bundle (PBI-27)", async () => {
    const screen = await openOutbox();
    const bundle = await screen.runtime.runPromise(
      NoteStore.use((store) =>
        store.create({
          folder: "WEG Manager/Nachrichtenbündel",
          name: "Lokaler Entwurf",
          frontmatter: {
            schema: "weg-manager.message-bundle/v1",
            id: "message-bundle-00000000-0000-4000-8000-000000000099",
            title: "Lokaler Entwurf",
            community_id: AW,
            recipient_id: MANAGER,
            draft_ids: [draft(1, AW, MANAGER, TASKS[0]).id],
            matter_ids: [matterId(1)],
            language: "de",
            attachment_paths: [ORIGINALS[0]],
          },
          body: "Bitte um Rückmeldung.",
        }),
      ),
    );
    await screen.until(() => expect(screen.q("outbox-bundle-open")).toBeDefined());
    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() => expect(screen.text("outbox-bundle")).toContain("Dach.pdf"));

    await screen.runtime.runPromise(
      NoteStore.use((store) =>
        store.update(bundle.path, () =>
          Result.succeed({ set: { removed_attachment_count: 1 }, remove: ["attachment_paths"] }),
        ),
      ),
    );
    await screen.until(() => expect(screen.text("removed-attachments")).toBe("1 Anlage entfernt"));
    expect(screen.text("outbox-bundle")).not.toContain("Dach.pdf");
    expect(screen.q("outbox-bundle-copy-attachments")).toBeUndefined();
  });
});

describe("recording actual dispatch of a bundle (PBI-20)", () => {
  it("records one frozen receipt for both linked matters and appends a correction", async () => {
    const screen = await openOutbox();
    screen.today.set("2026-11-26");
    await begin(screen);
    await screen.type("outbox-occasion", "Rückfragen zu Dach und Fassade");
    await screen.click(screen.q("outbox-bundle-render-preview"));
    await screen.until(() => expect(screen.q("outbox-bundle-preview")).toBeDefined());
    await screen.click(screen.q("outbox-bundle-save"));
    await screen.until(() => expect(screen.q("outbox-bundle")).toBeDefined());
    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() => expect(screen.q("outbox-bundle-copy")).toBeDefined());
    const text = raw(screen, "outbox-bundle-preview-body");
    expect(screen.all("outbox-dispatch-receipt")).toHaveLength(0);

    await screen.click(screen.q("outbox-dispatch"));
    await screen.until(() => expect(screen.q("outbox-dispatch-form")).toBeDefined());
    expect(screen.input("outbox-dispatch-date").value).toBe("2026-11-26");
    await screen.click(screen.q("outbox-dispatch-save"));
    expect(screen.q("outbox-dispatch-channel")?.getAttribute("aria-invalid")).toBe("true");
    await choose(screen.q("outbox-dispatch-channel"), "mail");
    await screen.click(screen.q("outbox-dispatch-confirm-recipient"));
    await screen.type("outbox-dispatch-reference", "Versand 42");
    await screen.click(screen.q("outbox-dispatch-save"));
    await screen.until(() => expect(screen.all("outbox-dispatch-receipt")).toHaveLength(1));
    await screen.click(screen.q("outbox-dispatch-open"));
    expect(raw(screen, "outbox-dispatch-text")).toBe(text);

    await screen.click(screen.q("outbox-dispatch-correct"));
    await screen.until(() => expect(screen.q("outbox-dispatch-correction")).toBeDefined());
    await screen.type("outbox-dispatch-correction", "Die Referenz lautete Versand 43.");
    await screen.click(screen.q("outbox-dispatch-correction-save"));
    const stored = () => screen.runtime.runPromise(NoteStore.use((store) => store.list));
    await screen.until(async () => {
      const notes = await stored();
      expect(
        notes.filter(
          (note) => note.frontmatter?.["schema"] === "weg-manager.dispatch-correction/v1",
        ),
      ).toHaveLength(1);
    });
    const notes = await stored();
    const receipts = notes.filter(
      (note) => note.frontmatter?.["schema"] === "weg-manager.dispatch/v1",
    );
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.frontmatter).toMatchObject({
      community_id: AW,
      matter_ids: [matterId(1), matterId(2)],
      sent_on: "2026-11-26",
      channel: "mail",
      recipient_id: MANAGER,
      message_ref: "Versand 42",
      text,
    });
    expect(raw(screen, "outbox-dispatch-text")).toBe(text);
    expect(screen.clipboard.writes()).toEqual([]);

    await screen.until(() =>
      expect(screen.q("outbox-dispatch-correction") !== undefined).toBe(false),
    );
    await screen.click(screen.button("Vorgänge"));
    await vi.waitFor(() => expect(screen.q("matters-screen")).toBeDefined(), { timeout: 5000 });
    await screen.until(() =>
      expect(screen.all("matter-history-toggle").length).toBeGreaterThanOrEqual(2),
    );
    await TASKS.slice(0, 2).reduce(
      (previous, title) =>
        previous.then(() => {
          const card = screen.all("matter").find((row) => row.textContent.includes(title));
          return screen.click(
            card?.querySelector<HTMLElement>("[data-testid=matter-history-toggle]") ?? undefined,
          );
        }),
      Promise.resolve(),
    );
    await screen.until(() => expect(screen.all("matter-dispatch")).toHaveLength(2));
    await screen.until(() => expect(screen.all("matter-dispatch-correction")).toHaveLength(2));
    expect(screen.all("matter-dispatch").map((row) => row.textContent)).toEqual([
      expect.stringContaining("2026-11-26"),
      expect.stringContaining("2026-11-26"),
    ]);
    expect(
      screen
        .all("matter-dispatch-correction")
        .every((row) => row.textContent.includes("Die Referenz lautete Versand 43.")),
    ).toBe(true);
    expect(screen.notes.body("WEG Manager/Vorgänge/Dach.md")).toBe("");
    expect(screen.notes.body("WEG Manager/Vorgänge/Fassade.md")).toBe("");

    await screen.click(screen.button("Postausgang"));
    await screen.until(() => expect(screen.q("outbox-bundle-open")).toBeDefined());
    await screen.click(screen.q("outbox-bundle-open"));
    await screen.until(() => expect(screen.q("outbox-dispatch-resend")).toBeDefined());
    expect(screen.q("outbox-dispatch")).toBeUndefined();
    await screen.click(screen.q("outbox-dispatch-resend"));
    await screen.until(() => expect(screen.q("outbox-dispatch-form")).toBeDefined());
    await choose(screen.q("outbox-dispatch-channel"), "mail");
    await screen.click(screen.q("outbox-dispatch-confirm-recipient"));
    await screen.click(screen.q("outbox-dispatch-save"));
    await screen.until(() => expect(screen.all("outbox-dispatch-receipt")).toHaveLength(2));
    const resent = (await stored()).find(
      (note) => note.frontmatter?.["resend_of_id"] !== undefined,
    );
    expect(resent?.frontmatter).toMatchObject({
      resend_of_id: receipts[0]?.frontmatter?.["id"],
      text,
    });
  });
});
