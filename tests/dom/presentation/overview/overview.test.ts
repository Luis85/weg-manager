import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { de } from "../../../../src/application/messages";
import { HISTORY_HEADING } from "../../../../src/domain/matters";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const recent =
  "- 2026-11-01 Ursache gefunden [kind:: note] [actor:: board] [recorded:: 2026-11-24] [id:: aaaa0001]";
const older =
  "- 2026-11-02 Altbestand [kind:: note] [actor:: board] [recorded:: 2026-11-19] [id:: aaaa0002]";
const t = de.overview;
const enterOverview = async () => {
  const screen = await openRoute({ name: "overview" }, "overview-screen", {
    today: "2026-11-26",
    seed: (notes) => {
      vault(
        [
          "A.md",
          matterNote(5, {
            outcome: "Beleuchtung prüfen",
            due_on: "2026-11-30",
            due_kind: "promise",
            due_checked: "proposed",
          }),
          `${HISTORY_HEADING}\n\n${recent}\n${older}\n`,
        ],
        ["B.md", matterNote(6, { outcome: "Schließanlage prüfen" })],
        ["C.md", matterNote(7, { community_id: TG, outcome: "Tor prüfen", due_on: "2026-12-02" })],
      )(notes);
      notes.seed(
        "WEG Manager/Quellen/Portal.md",
        {
          schema: "weg-manager.source/v1",
          id: "source-00000000-0000-4000-8000-000000000001",
          subject: "Portalrückmeldung",
          kind: "portal",
          origin: "Verwaltungsportal",
          community_id: AW,
          matter_ids: [matterId(5)],
        },
        "Verschobene Abnahme",
      );
    },
  });
  expect(screen.button("Lage")).toBeDefined();
  await screen.until(() => expect(screen.text("overview-next-week")).toContain("2026-11-30"));
  return screen;
};

type Screen = Awaited<ReturnType<typeof enterOverview>>;
const row = (screen: Screen, id: number) =>
  screen.all("overview-matter").find((each) => each.dataset["matterId"] === matterId(id));
const edit = async (screen: Screen, id: number) => {
  const target = row(screen, id)?.querySelector<HTMLElement>(
    '[data-testid="overview-urgency-open"]',
  );
  await screen.click(target ?? undefined);
};

describe("the urgency overview (PBI-24)", () => {
  it("shows the next weekday, recent recorded history and outstanding portal checks", async () => {
    const screen = await enterOverview();
    expect(screen.text("overview-no-handover")).toContain("Keine bestätigte Übergabe");
    expect(screen.text("overview-priority")).toContain("Beleuchtung prüfen");
    expect(screen.text("overview-priority")).toContain("vorgeschlagen");
    expect(screen.text("overview-priority")).not.toContain("Tor prüfen");
    expect(screen.all("overview-activity").map((entry) => entry.textContent)).toEqual([
      expect.stringContaining("Ursache gefunden"),
    ]);
    expect(screen.text("overview-portal-gap")).toContain("Portalrückmeldung");
    expect(screen.text("overview-coverage-status")).toBe(t.coverage.incomplete);
    await screen.click(screen.q("overview-portal-review"));
    await screen.until(() =>
      expect(screen.text("overview-portal-preview")).toContain("Verschobene Abnahme"),
    );
    expect(screen.q("overview-portal-gap")).toBeDefined();
    await screen.click(screen.q("overview-portal-confirm"));
    await screen.until(() => expect(screen.q("overview-portal-gap")).toBeUndefined());
  });

  it("keeps a deferred date visible and highlights a matter without a date", async () => {
    const screen = await enterOverview();
    await edit(screen, 5);
    await choose(screen.q("overview-urgency-mode"), "deferred");
    await screen.click(screen.q("overview-urgency-save"));
    expect(screen.text("overview-urgency-form")).toContain(t.urgency.issues["note.required"]);
    await screen.type("overview-urgency-note", "Warten auf Abnahme");
    await screen.click(screen.q("overview-urgency-save"));
    await screen.until(() => expect(row(screen, 5)?.textContent).toContain("Warten auf Abnahme"));
    expect(
      row(screen, 5)?.querySelector('[data-testid="overview-deadline"]')?.textContent,
    ).toContain("2026-11-30");
    await screen.click(screen.q("overview-other"));
    await edit(screen, 6);
    await choose(screen.q("overview-urgency-mode"), "urgent");
    await choose(screen.q("overview-urgency-reason"), "signature");
    await screen.click(screen.q("overview-urgency-save"));
    await screen.until(() =>
      expect(screen.text("overview-priority")).toContain("Schließanlage prüfen"),
    );
    expect(row(screen, 6)?.textContent).toContain(t.urgency.reasons.signature);
    await edit(screen, 6);
    await choose(screen.q("overview-urgency-mode"), "");
    await screen.click(screen.q("overview-urgency-save"));
    await screen.until(() =>
      expect(screen.text("overview-priority")).not.toContain("Schließanlage prüfen"),
    );
    expect(row(screen, 6)).toBeDefined();
  });

  it("isolates activity and sources when the global community is selected", async () => {
    const screen = await enterOverview();
    expect(screen.text("overview-scope")).toBe(t.allCommunities);
    expect(row(screen, 7)?.textContent).toContain("Tiefgarage");
    expect(row(screen, 7)?.textContent).toContain("2026-12-02");
    await screen.click(
      screen.all("community-option").find((button) => button.dataset["optionId"] === TG),
    );
    await screen.until(() => {
      expect(screen.text("overview-scope")).toBe("Tiefgarage");
      expect(row(screen, 7)).toBeDefined();
    });
    expect(row(screen, 5)).toBeUndefined();
    expect(screen.q("overview-portal-gap")).toBeUndefined();
    expect(screen.q("overview-activity")).toBeUndefined();
  });
});

it("opens the selected matter's sources from the overview and restores its action on Back (PBI-33)", async () => {
  const screen = await enterOverview();
  const action = () => row(screen, 5)?.querySelector('[data-testid="overview-open-matter"]');
  expect(action()?.getAttribute("aria-label")).toContain("Beleuchtung prüfen");
  await screen.click(action() ?? undefined);

  await screen.until(() => {
    expect(screen.all("matter-name").map(({ textContent }) => textContent)).toEqual([
      "Beleuchtung prüfen",
    ]);
    expect(screen.text("matter-sources")).toContain("Portalrückmeldung");
    expect(document.activeElement).toBe(screen.q("matter-name"));
  });

  await screen.click(screen.button(de.shell.frame.back));
  await screen.until(() => {
    expect(action()).toBeDefined();
    expect(document.activeElement).toBe(action());
  });

  const garage = screen.all("community-option").find((button) => button.dataset["optionId"] === TG);
  garage?.focus();
  await screen.click(garage);
  await screen.until(() => {
    expect(screen.text("overview-scope")).toBe("Tiefgarage");
    expect(row(screen, 7)).toBeDefined();
    expect(document.activeElement).toBe(garage);
  });
});

it("keeps focus on a community selected while the overview reloads after Back", async () => {
  const screen = await enterOverview();
  await screen.click(
    row(screen, 5)?.querySelector('[data-testid="overview-open-matter"]') ?? undefined,
  );
  await screen.until(() => expect(screen.q("matter-name")).toBeDefined());

  screen.button(de.shell.frame.back)?.click();
  await nextTick();
  expect(screen.q("overview-screen")).toBeDefined();
  expect(screen.q("overview-next-week")).toBeUndefined();
  const garage = screen.all("community-option").find((button) => button.dataset["optionId"] === TG);
  garage?.focus();
  await screen.click(garage);
  await screen.until(() => {
    expect(row(screen, 7)).toBeDefined();
    expect(document.activeElement).toBe(garage);
  });
});
