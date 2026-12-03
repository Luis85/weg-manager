import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, writeNote } from "../communities";
import { MANAGER, matterFixtureNote, writeCommunityAndManager } from "../matters";
import { ROOT, openFrameScreen, openView, sizePluginPane } from "../support";
import { de } from "../texts";

const COMMUNITY = community(1);
const MATTER_ID = "matter-00000000-0000-4000-8000-000000000001";
const LONG_TEXT = "AngebotsvergleichUndDokumentation".repeat(4);
const ORIGINAL = `WEG Manager/Quellen/${LONG_TEXT}.png`;
const LINK = `https://example.invalid/${LONG_TEXT}`;
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const seedSources = async () => {
  await writeCommunityAndManager(COMMUNITY);
  await writeNote(
    "WEG Manager/Vorgänge/Beleuchtung.md",
    matterFixtureNote("matter", {
      id: MATTER_ID,
      number: 1,
      community_id: COMMUNITY.id,
      kind: "manager_promise",
      topic: "Beleuchtung",
      outcome: "Beleuchtung geprüft",
      responsible_id: MANAGER,
      status: "open",
      source: "Mail",
      next_step: "Angebot prüfen",
    }),
  );
  await writeNote(
    "WEG Manager/Quellen/Angebot.md",
    matterFixtureNote("source", {
      id: "source-00000000-0000-4000-8000-000000000001",
      subject: LONG_TEXT,
      kind: "document",
      origin: LONG_TEXT,
      community_id: COMMUNITY.id,
      matter_ids: [MATTER_ID],
      link: LINK,
      files: [`[[${ORIGINAL}]]`],
    }) + LONG_TEXT,
  );
  await browser.executeObsidian(
    async ({ app }, path, encoded) => {
      await app.vault.createBinary(
        path,
        Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0)).buffer,
      );
    },
    ORIGINAL,
    PNG,
  );
};

const fitSourceToPane = async (paneWidth: number) => {
  await sizePluginPane(paneWidth);
  return browser.execute((selector) => {
    const root = document.querySelector<HTMLElement>(selector);
    const source = root?.querySelector<HTMLElement>("[data-testid=source]");
    if (root === null || source === null || source === undefined) {
      throw new Error("Source review is missing from the Obsidian pane.");
    }
    const bounds = root.getBoundingClientRect();
    const overflows = [...source.querySelectorAll<HTMLElement>("p, span, button, a, img")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return (
          box.left < bounds.left - 0.5 ||
          box.right > bounds.right + 0.5 ||
          element.scrollWidth > element.clientWidth
        );
      })
      .map((element) => element.closest("[data-testid]")?.getAttribute("data-testid"));
    const controls = [...source.querySelectorAll("button[data-testid], a[data-testid]")];
    const undersized = controls
      .filter((button) => {
        const { width, height } = button.getBoundingClientRect();
        return width < 44 || height < 44;
      })
      .map((button) => button.getAttribute("data-testid"));
    return { width: bounds.width, overflows, undersized, controls: controls.length };
  }, ROOT);
};

describe("mobile source review (PBI-33)", () => {
  it("keeps long source data and review controls reachable in a 320 or 390 px Obsidian pane", async () => {
    await seedSources();
    await openView();
    await openFrameScreen(de.matters.route, "matters-screen");
    const root = browser.$(ROOT);
    const history = root.$("[data-testid=matter-history-toggle]");
    await history.waitForClickable();
    await history.click();
    const source = root.$("[data-testid=source]");
    await source
      .$("[data-classification-target=original] [data-testid=source-classification-open]")
      .waitForDisplayed();
    const open = source.$("[data-testid=source-open]");
    await expect(source.$("[data-testid=source-body]")).toHaveText(LONG_TEXT);
    await expect(source.$("[data-testid=source-link]")).toHaveText(LINK);
    await expect(source.$("[data-testid=source-file]")).toHaveText(
      expect.stringContaining(ORIGINAL),
    );
    for (const width of [390, 320]) {
      const result = await fitSourceToPane(width);
      expect(result.width).toBe(width);
      expect(result.controls).toBeGreaterThanOrEqual(6);
      expect(result.overflows).toEqual([]);
      expect(result.undersized).toEqual([]);
    }
    await open.scrollIntoView({ block: "center" });
    await open.waitForClickable();
    await open.click();
    await browser.waitUntil(() =>
      browser.executeObsidian(
        ({ app }, path) => app.workspace.getActiveFile()?.path === path,
        ORIGINAL,
      ),
    );
  });
});
