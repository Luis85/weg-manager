import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { community, communityText, filesIn, fileText, writeNotes } from "../communities";
import {
  MANAGER,
  berlinToday,
  matterFixtureNote,
  offsetDay,
  writeCommunityAndManager,
} from "../matters";
import { ROOT, installConsoleSpy, openFrameScreen, openView, pluginProblems } from "../support";
import { de } from "../texts";

const AW = community(1, { name: "Ahornweg", short_code: "AW" });
const TG = community(2, {
  name: "Tiefgarage",
  short_code: "TG",
  color: "violet",
  kind: "Tiefgarage",
});
const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const MATTER_PATH = "WEG Manager/Vorgänge/Lampe.md";
const HANDOVERS = "WEG Manager/Übergaben";
const PREVIOUS_PATH = `${HANDOVERS}/Bisherige Übergabe.md`;
const LINKED_FOCUS = "Termin für die Beleuchtung prüfen";
const NEW_FOCUS = "Zugang zum Stellplatz klären";
const CONTEXT = "Für beide Gemeinschaften liegen Unterlagen zur Durchsicht bereit.";

const recorded = (day: string, id: string, text: string) =>
  `- ? ${text} [kind:: note] [actor:: board] [recorded:: ${day}] [id:: ${id}]`;

const seedHandover = async (today: string) => {
  const previous = offsetDay(today, -1);
  const history = [
    recorded(offsetDay(today, -2), "a1b2c3d4", "Vor der Übergabe dokumentiert."),
    recorded(previous, "a1b2c3d5", "Notiz vom Übergabetag."),
    recorded(today, "a1b2c3d6", "Spätere Rückmeldung zur Leuchte."),
  ].join("\n");
  await writeCommunityAndManager(AW);
  await writeNotes([
    ["WEG Manager/Gemeinschaften/Tiefgarage.md", communityText(TG)],
    [
      MATTER_PATH,
      `${matterFixtureNote("matter", {
        id: MATTER,
        number: 1,
        community_id: AW.id,
        kind: "manager_promise",
        topic: "Beleuchtung",
        outcome: "Leuchte reparieren",
        responsible_id: MANAGER,
        due_on: today,
        due_kind: "promise",
        due_checked: "confirmed",
        status: "open",
        source: "Mail",
        next_step: "Termin klären",
      })}\n## Verlauf\n\n${history}\n`,
    ],
    [
      PREVIOUS_PATH,
      `${matterFixtureNote("handover", {
        id: "handover-00000000-0000-4000-8000-000000000011",
        title: "Bisherige Übergabe",
        ended_on: previous,
        confirmed_at: `${previous}T12:00:00.000Z`,
        flow: "week",
        confirmed: true,
        community_ids: [AW.id],
        focus_1: "Frühere Unterlagen abgleichen",
        focus_1_community_id: AW.id,
      })}\nKontext der bisherigen Übergabe.\n`,
    ],
  ]);
};

const root = () => browser.$(ROOT);
const part = (name: string) => root().$(`[data-testid="${name}"]`);
const focusField = async (name: string, index: number) => {
  const field = (await root().$$(`[data-testid="handover-focus-${name}"]`))[index];
  if (field === undefined) throw new Error(`Missing handover focus ${index + 1} ${name}`);
  return field;
};

describe("resuming work after a handover (PBI-25)", function () {
  it("classifies recorded days relative to the latest handover and keeps urgent work visible", async function () {
    await installConsoleSpy();
    await seedHandover(berlinToday());
    await openView();
    await openFrameScreen(de.overview.route, "overview-screen");

    await part("last-handover").waitForDisplayed();
    await expect(part("last-handover")).toHaveText(expect.stringContaining("Frühere Unterlagen"));
    await part("handover-activity-same-day").waitForDisplayed();
    await expect(part("handover-activity-same-day")).toHaveText(
      expect.stringContaining("Notiz vom Übergabetag."),
    );
    await expect(part("handover-activity-after")).toHaveText(
      expect.stringContaining("Spätere Rückmeldung zur Leuchte."),
    );
    await expect(part("overview-screen")).not.toHaveText(
      expect.stringContaining("Vor der Übergabe dokumentiert."),
    );
    await expect(part("overview-deadline")).toHaveText(expect.stringContaining(berlinToday()));
  });

  it("confirms a distinct handover and scopes the focus and context of the readback", async function () {
    const old = await fileText(PREVIOUS_PATH);
    const matterBefore = await fileText(MATTER_PATH);
    const awOption = root().$('[data-testid=community-option][data-option-id="' + AW.id + '"]');
    await expect(awOption).toHaveText(expect.stringContaining(AW.name));
    await awOption.click();
    await expect(awOption).toHaveAttribute("aria-checked", "true");
    await openFrameScreen(de.week.route, "week-screen");
    const open = part("handover-open");
    // The trigger only exists once the handover index and community choices are ready.
    await open.waitForDisplayed();
    await open.scrollIntoView({ block: "center" });
    await open.waitForStable();
    await open.waitForClickable();
    await open.click();
    await part("handover-form").waitForDisplayed();

    await part("handover-add-focus").click();
    await (await focusField("matter", 0)).selectByAttribute("value", MATTER);
    await (await focusField("text", 0)).setValue(LINKED_FOCUS);
    await part("handover-add-focus").click();
    await (await focusField("community", 1)).selectByAttribute("value", TG.id);
    await (await focusField("text", 1)).setValue(NEW_FOCUS);
    await part("handover-context").setValue(CONTEXT);
    await expect(part("handover-confirm")).not.toHaveAttribute("aria-disabled", "true");
    await part("handover-confirm").click();
    await expect(part("handover-form")).not.toExist();

    const panel = part("last-handover");
    const overall = part("handover-show-overall");
    await overall.waitForClickable();
    await overall.click();
    await expect(panel).toHaveText(expect.stringContaining(LINKED_FOCUS));
    await expect(panel).toHaveText(expect.stringContaining(NEW_FOCUS));
    await expect(panel).toHaveText(expect.stringContaining(CONTEXT));
    const files = await filesIn(HANDOVERS);
    expect(files).toHaveLength(2);
    const createdPath = files.find((path) => path !== PREVIOUS_PATH);
    if (createdPath === undefined) throw new Error("handover note is missing");
    const created = (await fileText(createdPath)) ?? "";
    expect(created).toContain("schema: weg-manager.handover/v1");
    expect(created).toContain("confirmed_at:");
    expect(created).toContain(`focus_1_matter_id: ${MATTER}`);
    expect(created).toContain(`focus_2_community_id: ${TG.id}`);
    expect(await fileText(PREVIOUS_PATH)).toBe(old);
    expect(await fileText(MATTER_PATH)).toBe(matterBefore);

    await openFrameScreen(de.overview.route, "overview-screen");
    await panel.waitForDisplayed();
    await expect(panel).toHaveText(expect.stringContaining(LINKED_FOCUS));
    await expect(panel).not.toHaveText(expect.stringContaining(NEW_FOCUS));
    await expect(panel).not.toHaveText(expect.stringContaining(CONTEXT));
    await part("handover-show-overall").click();
    await expect(panel).toHaveText(expect.stringContaining(NEW_FOCUS));
    await expect(panel).toHaveText(expect.stringContaining(CONTEXT));
    expect(await pluginProblems()).toEqual([]);
  });
});
