import { afterEach, describe, expect, it } from "vitest";
import { SettingsService } from "../../../../src/application/shell";
import { openRoute } from "../../../support/communities/screen";
import { FOLDER, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

const due = "2026-12-10";
const followUp = "2026-12-05";
const path = `${FOLDER}/Hof.md`;
const note = matterNote(1, {
  outcome: "Vertraulicher Vorgangstitel",
  due_on: due,
  follow_up_on: followUp,
});
const route = { name: "calendar-export", recordId: matterId(1) } as const;
await preloadSurface({ name: "matters" }, route);
afterEach(closeAll);

const enter = async () => {
  const screen = await openRoute({ name: "matters" }, "matters-screen", {
    seed: vault(["Hof.md", note, "Interner Text"]),
  });
  await screen.click(screen.q("matter-history-toggle"));
  const entry = screen.q("matter-calendar-open");
  expect(entry).toBeDefined();
  await screen.click(entry);
  await screen.until(() => expect(screen.q("calendar-date")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof enter>>;
const preview = async (screen: Screen) => {
  await screen.click(screen.q("calendar-prepare"));
  await screen.until(() => expect(screen.q("calendar-preview")).toBeDefined());
};
const save = async (screen: Screen) => {
  await screen.click(screen.q("calendar-save"));
  await screen.until(() => expect(screen.q("calendar-saved")).toBeDefined());
};
const ics = (screen: Screen, file: string) => new TextDecoder().decode(screen.files.bytes(file));

describe("calendar snapshot (PBI-40)", () => {
  it("previews exactly one date and saves only the neutral reviewed title and the user addition", async () => {
    const screen = await enter();
    expect(screen.text("calendar-date")).toContain(due);
    expect(screen.text("calendar-date")).toContain(followUp);
    await choose(screen.q("calendar-date"), "follow-up");
    await preview(screen);
    expect(screen.text("calendar-preview")).toContain(followUp);
    expect(screen.text("calendar-preview-title")).toContain("Wiedervorlage");
    expect(screen.text("calendar-preview-title")).toContain("Vorgang 001");
    expect(screen.text("calendar-preview")).not.toContain("Vertraulicher Vorgangstitel");
    expect(document.activeElement).toBe(screen.q("calendar-preview"));
    expect(screen.files.paths()).toEqual([]);

    await screen.type("calendar-title", "Hofbesprechung");
    expect(screen.q("calendar-save")).toBeUndefined();
    await preview(screen);
    expect(screen.text("calendar-preview-title")).toContain("Hofbesprechung");
    await save(screen);
    const [file = ""] = screen.files.paths();
    expect(screen.files.paths()).toHaveLength(1);
    expect(file).toMatch(/^WEG Manager\/Kalender\/.+\.ics$/u);
    const text = ics(screen, file);
    expect(text).toContain("DTSTART;VALUE=DATE:20261205");
    expect(text).toContain("Hofbesprechung");
    expect(text).not.toContain("Vertraulicher Vorgangstitel");
    expect(text).not.toContain("Interner Text");
  });

  it("withdraws a preview of a changed date and warns before exporting it with the same UID", async () => {
    const screen = await enter();
    await choose(screen.q("calendar-date"), "due");
    await preview(screen);
    await save(screen);
    const [original = ""] = screen.files.paths();
    await preview(screen);
    expect(screen.q("calendar-date-changed")).toBeUndefined();
    expect(document.activeElement).toBe(screen.q("calendar-preview"));

    screen.notes.seed(path, { ...note, due_on: "2026-12-12" }, "Interner Text");
    await screen.until(() => expect(screen.text("calendar-date")).toContain("2026-12-12"));
    expect(screen.q("calendar-save")).toBeUndefined();
    await screen.until(() => expect(document.activeElement).toBe(screen.q("calendar-date")));
    expect(screen.files.paths()).toEqual([original]);

    await preview(screen);
    expect(screen.q("calendar-date-changed")).toBeDefined();
    expect(screen.text("calendar-preview")).toContain("2026-12-12");
    await save(screen);
    const updated = screen.files.paths().find((file) => file !== original) ?? "";
    expect(screen.files.paths()).toHaveLength(2);
    expect(ics(screen, updated)).toContain("DTSTART;VALUE=DATE:20261212");
    const uid = (file: string) =>
      ics(screen, file)
        .replace(/\r?\n /gu, "")
        .match(/^UID:.+/mu)?.[0];
    expect(uid(original)).toBeDefined();
    expect(uid(updated)).toBe(uid(original));
  });

  it("focuses an invalid title addition before creating a preview", async () => {
    const screen = await enter();
    await choose(screen.q("calendar-date"), "due");
    await screen.type("calendar-title", "x".repeat(161));
    await screen.click(screen.q("calendar-prepare"));
    await screen.until(() => expect(document.activeElement).toBe(screen.q("calendar-title")));
    expect(screen.q("calendar-title")?.getAttribute("aria-invalid")).toBe("true");
    expect(screen.q("calendar-preview")).toBeUndefined();
  });

  it("offers no preview without a stored date and selects a date added later", async () => {
    const undated = matterNote(1);
    const screen = await openRoute(route, "calendar-export-screen", {
      seed: vault(["Hof.md", undated]),
    });

    await screen.until(() => expect(screen.text("calendar-empty")).toContain("kein Datum"));
    expect(screen.q("calendar-prepare")).toBeUndefined();
    expect(screen.files.paths()).toEqual([]);

    screen.notes.seed(path, { ...undated, due_on: due });
    await screen.until(() => expect(screen.q("calendar-date")).toBeDefined());
    expect(screen.input("calendar-date").value).toBe("due");
    await preview(screen);
    expect(screen.text("calendar-preview")).toContain(due);
    expect(screen.files.paths()).toEqual([]);
  });

  it("requires a fresh preview if the calendar export folder changes before saving", async () => {
    const screen = await enter();
    await choose(screen.q("calendar-date"), "due");
    await preview(screen);

    const saveButton = screen.q("calendar-save");
    expect(saveButton).toBeDefined();
    saveButton?.focus();
    await screen.runtime.runPromise(
      SettingsService.use((settings) => settings.update({ rootFolder: "Arbeitsbereich" })),
    );
    await screen.click(saveButton);
    await screen.until(() =>
      expect(screen.root.querySelector("[role=alert]")?.textContent).toContain(
        "Terminstand geändert",
      ),
    );
    expect(screen.q("calendar-preview")).toBeUndefined();
    expect(screen.files.paths()).toEqual([]);
    await screen.until(() => expect(document.activeElement).toBe(screen.q("calendar-date")));

    await preview(screen);
    await save(screen);
    expect(screen.text("calendar-saved")).toContain("Arbeitsbereich/Kalender/");
  });
});
