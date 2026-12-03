import { afterEach, describe, expect, it } from "vitest";
import { appCommands } from "../../../../src/application/commands";
import { contactList } from "../../../../src/application/contacts";
import { de } from "../../../../src/application/messages";
import { closeAll, openRoute, settle } from "../../../support/communities/screen";
import {
  AW,
  FOLDER,
  MANAGER,
  communityNote,
  contactNote,
  matterNote,
} from "../../../support/matters/fixture";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "overview" }, { name: "contacts" }, { name: "matters" });

afterEach(closeAll);

const COMMUNITY_PATH = "WEG Manager/Gemeinschaften/Beispiel.md";

describe("first steps (PBI-76)", () => {
  it("opens the manager form before a first matter and then opens the matter form directly", async () => {
    const screen = await openRoute({ name: "overview" }, "overview-screen", {
      seed: (notes) => notes.seed(COMMUNITY_PATH, communityNote(101)),
    });
    await screen.until(() => expect(screen.q("first-steps-matter")).toBeDefined());
    await screen.click(screen.q("first-steps-matter"));
    await screen.until(() => expect(screen.q("contact-form")).toBeDefined());
    expect(screen.input("kind-company").checked).toBe(true);

    await screen.type("field-name", "Verwaltung");
    await screen.click(screen.q("contact-save"));
    await screen.until(() => expect(screen.q("contact-form")).toBeUndefined());
    await screen.click(screen.button(de.overview.route));
    await screen.until(() => expect(screen.q("first-steps-matter")).toBeDefined());
    await screen.until(() => expect(screen.q("first-steps-manager")).toBeUndefined());
    await screen.click(screen.q("first-steps-matter"));
    await screen.until(() => expect(screen.q("matter-form")).toBeDefined());
  });

  it("recognizes completed steps across the vault and restores the card from the palette command", async () => {
    const screen = await openRoute({ name: "overview" }, "overview-screen", {
      seed: (notes) => {
        notes.seed(COMMUNITY_PATH, communityNote(101));
        notes.seed("WEG Manager/Kontakte/Verwaltung.md", {
          ...contactNote(201, AW, { kind: "company", roles: [`${AW}:manager`] }),
          id: MANAGER,
        });
        notes.seed(`${FOLDER}/Vorgang.md`, matterNote(5));
      },
    });
    await screen.until(() => expect(screen.q("first-steps-complete")).toBeDefined());
    await screen.click(screen.q("first-steps-dismiss"));
    await screen.until(() => expect(screen.q("first-steps")).toBeUndefined());
    const command = appCommands.find(({ id }) => id === "show-first-steps");
    if (command?.action._tag !== "run") throw new Error("Missing first steps command");
    await screen.runtime.runPromise(command.action.effect);
    await screen.until(() => expect(screen.q("first-steps-complete")).toBeDefined());
    expect(screen.store.saved()).toEqual([]);
  });

  it("opens the matter form from the overview's ordinary empty state", async () => {
    const screen = await openRoute({ name: "overview" }, "overview-screen", {
      seed: (notes) => notes.seed(COMMUNITY_PATH, communityNote(101)),
      device: { "first-steps-hidden": true },
    });
    const label = de.overview.firstSteps.createMatter;
    await screen.until(async () => {
      expect((await screen.runtime.runPromise(contactList)).ready).toBe(true);
      expect(screen.button(label)).toBeDefined();
    });
    await settle();
    await screen.click(screen.button(label));
    await screen.until(() => expect(screen.q("matter-form")).toBeDefined());
  });
});
