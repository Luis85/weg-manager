import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "outbox" });

afterEach(closeAll);

const ORIGINAL = "Quellen/Dach.pdf";
const FOREIGN = "Quellen/Garage.pdf";
const DE = "Die Dacharbeiten beginnen am Montag.";
const EN = "Roof work starts on Monday.";
const FACTS = "Die Vergabe ist abgeschlossen.";
const TITLE = "Dacharbeiten";
const CHANGE = "Roof work starts next Monday.";

const openOutbox = async () => {
  const screen = await openRoute({ name: "outbox" }, "outbox-screen", {
    seed: (notes) => {
      vault(
        ["Dach.md", matterNote(1, { outcome: "Dach prüfen" })],
        ["Garage.md", matterNote(2, { outcome: "Garage prüfen", community_id: TG })],
      )(notes);
      [ORIGINAL, FOREIGN].forEach((original, position) => {
        const index = position + 1;
        notes.seed(`WEG Manager/Quellen/Beleg ${index}.md`, {
          schema: "weg-manager.source/v1",
          id: `source-00000000-0000-4000-8000-00000000000${index}`,
          subject: `Beleg ${index}`,
          kind: "document",
          community_id: position === 0 ? AW : TG,
          matter_ids: [matterId(index)],
          origin: "Ablage",
          files: [`[[${original}]]`],
        });
      });
    },
  });
  screen.files.seed(ORIGINAL);
  screen.files.seed(FOREIGN);
  return screen;
};

type Screen = Awaited<ReturnType<typeof openOutbox>>;

const begin = async (screen: Screen) => {
  const trigger = screen.q("outbox-owner-add");
  await screen.click(trigger);
  await screen.until(() => expect(screen.q("outbox-owner-form")).toBeDefined());
  return trigger;
};

const save = async (screen: Screen) => {
  await screen.click(screen.q("outbox-owner-save"));
  await screen.until(() => expect(screen.q("outbox-owner-form") !== undefined).toBe(false));
  await screen.until(() => expect(screen.q("outbox-owner-draft")).toBeDefined());
};

const review = async (screen: Screen) => {
  await screen.click(screen.q("outbox-owner-open"));
  await screen.until(() => expect(screen.q("outbox-owner-review-de")).toBeDefined());
};

const disabled = (screen: Screen, id: string) => screen.q(id)?.getAttribute("aria-disabled");

const notes = (screen: Screen) =>
  screen.runtime
    .runPromise(NoteStore.use((store) => store.list))
    .then((rows) =>
      rows.filter((row) => row.frontmatter?.["schema"] === "weg-manager.owner-information/v1"),
    );

describe("reviewing bilingual owner information (PBI-19)", () => {
  it("keeps one community's originals and requires both current language reviews before either copy", async () => {
    const screen = await openOutbox();
    await begin(screen);
    await choose(screen.q("outbox-owner-community"), AW);
    expect(screen.all("outbox-owner-matter").map((input) => input.getAttribute("value"))).toEqual([
      matterId(1),
    ]);
    await screen.type("outbox-owner-title", TITLE);
    await screen.type("outbox-owner-facts", FACTS);
    await screen.type("outbox-owner-deadlines", "Montag");
    await screen.type("outbox-owner-actions", "Zugang freihalten");
    await screen.type("outbox-owner-body-de", DE);
    await screen.type("outbox-owner-body-en", EN);
    await screen.click(screen.q("outbox-owner-matter"));
    await screen.click(screen.q("outbox-owner-load-originals"));
    await screen.until(() => expect(screen.all("outbox-owner-attachment")).toHaveLength(1));
    const attachment = screen.q("outbox-owner-attachment") as HTMLInputElement;
    expect(attachment.value).toBe(ORIGINAL);
    expect(attachment.checked).toBe(false);
    await screen.click(attachment);
    await save(screen);

    const [draft] = await notes(screen);
    expect(draft?.frontmatter).toMatchObject({
      title: TITLE,
      community_id: AW,
      matter_ids: [matterId(1)],
      attachment_paths: [ORIGINAL],
      text_de: DE,
      text_en: EN,
    });
    expect(draft?.frontmatter).not.toHaveProperty("recipient_id");

    await review(screen);
    expect(screen.text("outbox-owner-draft")).toContain(FACTS);
    expect(screen.text("outbox-owner-draft")).toContain("Zugang freihalten");
    await screen.click(screen.q("outbox-owner-review-original"));
    expect(screen.files.opened()).toEqual([ORIGINAL]);
    expect(disabled(screen, "outbox-owner-copy-de")).toBe("true");
    await screen.click(screen.q("outbox-owner-review-de"));
    await screen.until(() => expect(screen.text("outbox-owner-review-status-de")).toBe("Geprüft"));
    expect(disabled(screen, "outbox-owner-copy-en")).toBe("true");
    await screen.click(screen.q("outbox-owner-review-en"));
    await screen.until(() => expect(disabled(screen, "outbox-owner-copy-de")).toBeNull());
    await screen.click(screen.q("outbox-owner-copy-de"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual([DE]));
    await screen.until(() => expect(disabled(screen, "outbox-owner-copy-en")).toBeNull());
    await screen.click(screen.q("outbox-owner-copy-en"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual([DE, EN]));

    screen.files.seed(ORIGINAL, new Uint8Array([2]));
    await screen.click(screen.q("outbox-owner-copy-de"));
    await screen.until(() => expect(screen.q("outbox-owner-comparison") !== undefined).toBe(false));
    expect(screen.clipboard.writes()).toEqual([DE, EN]);
    await review(screen);
    expect(screen.text("outbox-owner-review-status-de")).toBe("Prüfung offen");
    expect(screen.text("outbox-owner-review-status-en")).toBe("Prüfung offen");
    await screen.click(screen.q("outbox-owner-review-de"));
    await screen.until(() => expect(screen.text("outbox-owner-review-status-de")).toBe("Geprüft"));
    await screen.click(screen.q("outbox-owner-review-en"));
    await screen.until(() => expect(disabled(screen, "outbox-owner-copy-en")).toBeNull());

    await screen.click(screen.q("outbox-owner-edit"));
    await screen.until(() => expect(screen.q("outbox-owner-form")).toBeDefined());
    expect(screen.input("outbox-owner-community").disabled).toBe(true);
    await screen.type("outbox-owner-body-en", CHANGE);
    await save(screen);
    expect(await notes(screen)).toHaveLength(1);
    await review(screen);
    expect(screen.text("outbox-owner-review-status-de")).toBe("Prüfung offen");
    expect(screen.text("outbox-owner-review-status-en")).toBe("Prüfung offen");
    expect(disabled(screen, "outbox-owner-copy-en")).toBe("true");
  });

  it("protects unsaved bilingual input and returns focus to the add control after discard", async () => {
    const screen = await openOutbox();
    const trigger = await begin(screen);
    await screen.type("outbox-owner-body-en", EN);
    await screen.click(screen.button("Abbrechen"));
    await screen.until(() => expect(screen.q("discard-dialog")).toBeDefined());
    await screen.click(screen.button("Verwerfen"));
    await screen.until(() => expect(screen.q("outbox-owner-form") !== undefined).toBe(false));
    expect(document.activeElement).toBe(trigger);
    expect(await notes(screen)).toHaveLength(0);
  });

  it("records only the actual owner language for a named distribution after both reviews (PBI-20)", async () => {
    const screen = await openOutbox();
    await begin(screen);
    await choose(screen.q("outbox-owner-community"), AW);
    await screen.type("outbox-owner-title", TITLE);
    await screen.type("outbox-owner-facts", FACTS);
    await screen.type("outbox-owner-body-de", DE);
    await screen.type("outbox-owner-body-en", EN);
    await save(screen);
    await review(screen);
    expect(screen.q("outbox-dispatch")).toBeUndefined();
    await screen.click(screen.q("outbox-owner-review-de"));
    await screen.until(() => expect(screen.text("outbox-owner-review-status-de")).toBe("Geprüft"));
    expect(screen.q("outbox-dispatch")).toBeUndefined();
    await screen.click(screen.q("outbox-owner-review-en"));

    const dispatchTrigger = () =>
      screen
        .q("outbox-owner-draft")
        ?.querySelector<HTMLButtonElement>('[data-testid="outbox-dispatch"]') ?? undefined;
    await screen.until(() => {
      const button = dispatchTrigger();
      expect(screen.text("outbox-owner-review-status-en")).toBe("Geprüft");
      expect(button?.disabled).toBe(false);
      expect(button?.getAttribute("aria-disabled")).toBeNull();
      expect(button?.closest('[inert], [aria-hidden="true"]')).toBeNull();
    });
    await screen.click(dispatchTrigger());
    await screen.until(() => expect(screen.q("outbox-dispatch-form")).toBeDefined());
    await choose(screen.q("outbox-dispatch-channel"), "portal");
    await choose(screen.q("outbox-dispatch-language"), "en");
    await screen.type("outbox-dispatch-recipient", "Eigentümerkreis");
    await screen.click(screen.q("outbox-dispatch-save"));
    await screen.until(() => expect(screen.all("outbox-dispatch-receipt")).toHaveLength(1));
    await screen.click(screen.q("outbox-dispatch-open"));
    expect(screen.q("outbox-dispatch-text-en")?.textContent).toBe(EN);
    expect(screen.q("outbox-dispatch-text-de")).toBeUndefined();
    const stored = await screen.runtime.runPromise(NoteStore.use((store) => store.list));
    const receipt = stored.find(
      (note) => note.frontmatter?.["schema"] === "weg-manager.dispatch/v1",
    );
    expect(receipt?.frontmatter).toMatchObject({
      recipient_label: "Eigentümerkreis",
      channel: "portal",
      text_en: EN,
    });
    expect(receipt?.frontmatter).not.toHaveProperty("recipient_id");
    expect(receipt?.frontmatter).not.toHaveProperty("text_de");
  });
});
