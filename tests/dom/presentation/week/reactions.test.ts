import { afterEach, expect, it } from "vitest";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "week" });

afterEach(closeAll);

it("records fulfilment during a pause and returns focus to Nachhalten when the case closes", async () => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    today: "2026-11-26",
    seed: (notes) => {
      vault(["A.md", matterNote(5, { outcome: "Lampe ersetzt", promised_on: "2026-11-20" })])(
        notes,
      );
      notes.seed("WEG Manager/Eskalationsentscheidungen/Lampe.md", {
        schema: "weg-manager.escalation-decision/v1",
        id: "escalation-decision-00000000-0000-4000-8000-000000000001",
        title: "Lampe ersetzt",
        community_id: AW,
        matter_id: matterId(5),
        week_of: "2026-11-23",
        action: "pause",
        reason: "Unterlagen abwarten.",
        resume_on: "2026-12-02",
        recorded_at: "2026-11-25T10:00:00.000Z",
      });
    },
  });
  await screen.until(() => expect(screen.q("escalation-paused")).toBeDefined());
  await screen.click(screen.q("reaction-open"));
  await screen.until(() => expect(document.activeElement).toBe(screen.q("reaction-kind")));
  await choose(screen.q("reaction-kind"), "fulfilment");
  await screen.type("reaction-date", "2026-11-25");
  await screen.type("reaction-text", "Lampe eingebaut und getestet");
  await screen.type("reaction-origin", "Sichtprüfung");
  await screen.click(screen.q("reaction-confirm"));
  await screen.click(screen.q("reaction-save"));
  await screen.until(() => {
    expect(screen.q("escalation-case")).toBeUndefined();
    expect(screen.text("reaction-result")).toContain("Vorgang erledigt");
    expect(document.activeElement).toBe(screen.q("week-escalation-heading"));
  });
});
