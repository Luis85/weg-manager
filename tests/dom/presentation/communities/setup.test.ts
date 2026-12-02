import { afterEach, describe, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { appRoutes } from "../../../../src/application/routes";
import { appSurface } from "../../../../src/presentation/app-surface";
import { memoryNavigation } from "../../../../src/presentation/shell/host";
import { FOLDER, closeAll, communityNote, openRoute } from "../../../support/communities/screen";
import { mountApp } from "../../../support/surface";

afterEach(closeAll);

const setup = (options?: Parameters<typeof openRoute>[2]) => {
  const route = appRoutes.decode({ name: "setup" });
  expect(route.name).toBe("setup");
  return openRoute(route, "setup-screen", options);
};

const stored = (screen: Awaited<ReturnType<typeof setup>>) =>
  screen.runtime.runPromise(NoteStore.use(({ list }) => list));

const enter = async (screen: Awaited<ReturnType<typeof setup>>, name: string) => {
  await screen.type("setup-field-name", name);
  await screen.click(screen.all("setup-kind-suggestion")[0]);
};

const review = async (screen: Awaited<ReturnType<typeof setup>>) => {
  await screen.click(screen.q("setup-review"));
  await screen.until(() => expect(screen.q("setup-confirm")).toBeDefined());
};

describe("community setup (PBI-75)", () => {
  it("reviews several communities before writing and allows changing the proposed full details", async () => {
    const screen = await setup();
    expect(screen.q("setup-field-short_code")).toBeUndefined();
    expect(screen.q("color-field")).toBeUndefined();
    await screen.type("setup-field-name", "Wohnanlage Nord");
    await screen.click(screen.all("setup-kind-suggestion")[0]);
    await screen.click(screen.q("setup-add"));
    await screen.until(() => expect(screen.all("setup-review-row")).toHaveLength(1));

    await screen.type("setup-field-name", "Wohnanlage Nebenhaus");
    await screen.click(screen.all("setup-kind-suggestion")[1]);
    await review(screen);
    expect(screen.all("setup-review-row")).toHaveLength(2);
    expect(document.activeElement?.getAttribute("data-testid")).toBe("setup-review-heading");
    const codes = screen.all("setup-review-code").map(({ textContent }) => textContent.trim());
    expect(new Set(codes).size).toBe(2);
    expect(await stored(screen)).toEqual([]);

    await screen.click(screen.all("setup-change")[0]);
    expect(screen.q("color-field")).toBeDefined();
    await screen.type("setup-field-short_code", "NORD");
    await screen.click(screen.q("setup-save-details"));
    await screen.until(() => expect(screen.text("setup-review-code")).toBe("NORD"));
    expect(await stored(screen)).toEqual([]);

    await screen.click(screen.q("setup-confirm"));
    await screen.until(() => expect(screen.q("overview-screen")).toBeDefined());
    const notes = await stored(screen);
    expect(notes).toHaveLength(2);
    expect(
      notes.find(({ frontmatter }) => frontmatter["short_code"] === "NORD")?.frontmatter,
    ).toMatchObject({ name: "Wohnanlage Nord", kind: "WEG" });
  });

  it("keeps typed input and added rows when the tab is closed during entry", async () => {
    const screen = await setup();
    await enter(screen, "Wohnanlage");
    await screen.click(screen.q("setup-add"));
    await screen.until(() => expect(screen.all("setup-review-row")).toHaveLength(1));
    await screen.type("setup-field-name", "Tiefgarage Nord");
    screen.close();
    const root = document.createElement("div");
    document.body.append(root);
    const close = mountApp(root, screen.runtime, {
      navigation: memoryNavigation(appSurface, appRoutes.decode({ name: "setup" })),
    });
    try {
      await screen.until(() => {
        const name = root.querySelector<HTMLInputElement>("[data-testid=setup-field-name]");
        expect(name?.value).toBe("Tiefgarage Nord");
        expect(root.querySelector("[data-testid=setup-review-row]")?.textContent).toContain(
          "Wohnanlage",
        );
      });
      expect(await stored(screen)).toEqual([]);
    } finally {
      close();
      root.remove();
    }
  });

  it("preserves the unsubmitted entry when editing and returning to the list", async () => {
    const screen = await setup();
    await enter(screen, "Wohnanlage");
    await screen.click(screen.q("setup-add"));
    await screen.until(() => expect(screen.all("setup-review-row")).toHaveLength(1));
    await screen.type("setup-field-name", "Noch in Bearbeitung");
    await screen.click(screen.q("setup-change"));
    expect(screen.input("setup-field-name").value).toBe("Wohnanlage");
    await screen.type("setup-field-name", "Wohnanlage Süd");
    await screen.click(screen.q("setup-save-details"));
    await screen.until(() =>
      expect(screen.input("setup-field-name").value).toBe("Noch in Bearbeitung"),
    );
    expect(screen.text("setup-review-row")).toContain("Wohnanlage Süd");
    await screen.click(screen.q("setup-remove"));
    expect(screen.q("setup-review-row")).toBeUndefined();
    expect(screen.input("setup-field-name").value).toBe("Noch in Bearbeitung");
    expect(await stored(screen)).toEqual([]);
  });

  it("refreshes defaults for basic edits and keeps details that were explicitly overridden", async () => {
    const screen = await setup();
    await enter(screen, "Wohnanlage Nord");
    await screen.click(screen.q("setup-add"));
    await screen.until(() => expect(screen.q("setup-review-row")).toBeDefined());
    await screen.click(screen.q("setup-change"));
    await screen.type("setup-field-name", "Garage Süd");
    await screen.click(screen.all("setup-kind-suggestion")[1]);
    await screen.click(screen.q("setup-save-details"));
    await review(screen);
    expect(screen.text("setup-review-row")).toContain("Tiefgarage (Stellplätze)");

    await screen.click(screen.q("setup-change"));
    await screen.type("setup-field-short_code", "PARK");
    await screen.type("setup-field-unit_label", "Parkflächen");
    await screen.click(screen.q("setup-save-details"));
    await screen.until(() => expect(screen.q("setup-back")).toBeDefined());
    await screen.click(screen.q("setup-back"));
    await screen.click(screen.q("setup-change"));
    await screen.type("setup-field-name", "Garage West");
    await screen.click(screen.all("setup-kind-suggestion")[0]);
    await screen.click(screen.q("setup-save-details"));
    await review(screen);
    expect(screen.text("setup-review-code")).toBe("PARK");
    expect(screen.text("setup-review-row")).toContain("WEG (Parkflächen)");
  });

  it("opens the affected code field when the reviewed proposal becomes occupied", async () => {
    const screen = await setup();
    await enter(screen, "Eigene Wohnanlage");
    await review(screen);
    const code = screen.text("setup-review-code") ?? "";
    screen.notes.seed(
      `${FOLDER}/Import.md`,
      communityNote(94, { short_code: code, color: "pink" }),
    );
    await screen.click(screen.q("setup-confirm"));
    await screen.until(() => expect(screen.q("setup-field-short_code")).toBeDefined());
    expect(screen.input("setup-field-short_code").value).toBe(code);
    expect(document.activeElement?.getAttribute("data-testid")).toBe("setup-field-short_code");
    expect((await stored(screen)).map(({ path }) => path)).toEqual([`${FOLDER}/Import.md`]);

    await screen.click(screen.button("Abbrechen"));
    expect(screen.q("setup-confirm")?.getAttribute("aria-disabled")).toBe("true");
    expect(screen.text("setup-review-row")).toContain("Angaben prüfen");
    await screen.click(screen.q("setup-change"));
    await screen.type("setup-field-short_code", "WGS");
    await screen.click(screen.q("setup-save-details"));
    await screen.until(() => expect(screen.q("setup-confirm")).toBeDefined());
    await screen.click(screen.q("setup-confirm"));
    await screen.until(() => expect(screen.q("overview-screen")).toBeDefined());
    expect(await stored(screen)).toHaveLength(2);
  });

  it("retains the review after a vault write failure and allows a deliberate retry", async () => {
    const screen = await setup();
    await enter(screen, "Wohnanlage");
    await review(screen);
    screen.notes.setFailWrites(true);
    await screen.click(screen.q("setup-confirm"));
    await screen.until(() => expect(screen.root.querySelector("[role=alert]")).not.toBeNull());
    expect(screen.text("setup-review-row")).toContain("Wohnanlage");
    expect(await stored(screen)).toEqual([]);

    screen.notes.setFailWrites(false);
    await screen.until(() =>
      expect(screen.q("setup-confirm")?.getAttribute("aria-disabled")).toBeNull(),
    );
    await screen.click(screen.q("setup-confirm"));
    await screen.until(() => expect(screen.q("overview-screen")).toBeDefined());
    expect(await stored(screen)).toHaveLength(1);
  });

  it("shows loading until the vault is ready, then links to a damaged community note", async () => {
    const path = `${FOLDER.toLowerCase()}/Beschädigt.md`;
    const screen = await setup({
      ready: false,
      seed: (notes) => notes.seed(path, "broken"),
    });
    expect(screen.q("setup-loading")).toBeDefined();
    expect(screen.q("setup-field-name")).toBeUndefined();
    await screen.vaultReady();
    await screen.until(() => expect(screen.q("setup-damaged")).toBeDefined());
    await screen.click(screen.q("setup-data-issues"));
    await screen.until(() => expect(screen.text("unindexed-notes")).toContain(path));
  });

  it("shows a fresh collision for the edited value when the review reopens the same row", async () => {
    const screen = await setup();
    await enter(screen, "Wohnanlage Nord");
    await review(screen);
    await screen.click(screen.q("setup-change"));
    await screen.type("setup-field-name", "Wohnanlage Süd");
    const path = `${FOLDER}/Wohnanlage Süd.md`;
    screen.notes.seed(path, "none", "Unabhängige Notiz");
    screen.files.seed(path);
    await screen.click(screen.q("setup-save-details"));
    await screen.until(() => expect(screen.text("setup-fields")).toContain("Unter diesem Namen"));
    await screen.until(() =>
      expect(screen.q("setup-field-name")?.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(screen.input("setup-field-name").value).toBe("Wohnanlage Süd");
    expect(screen.text("setup-fields")).toContain("Unter diesem Namen gibt es schon eine Notiz");
    expect(screen.notes.body(path)).toBe("Unabhängige Notiz");
  });

  it("offers the existing community list when an indexed community has invalid fields", async () => {
    const screen = await setup({
      seed: (notes) => notes.seed(`${FOLDER}/Import.md`, communityNote(94, { short_code: "%%%" })),
    });
    expect(screen.q("setup-data-issues")).toBeDefined();
    await screen.click(screen.q("setup-communities"));
    await screen.until(() => expect(screen.text("community-name")).toBe("Gemeinschaft 94"));
  });
});
