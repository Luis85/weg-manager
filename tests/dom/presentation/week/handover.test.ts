import { afterEach, expect, it } from "vitest";
import { NoteStore } from "../../../../src/application/notes";
import { openRoute } from "../../../support/communities/screen";
import { AW, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";
import { preloadSurface } from "../../../support/preload";

await preloadSurface({ name: "week" }, { name: "overview" });

afterEach(closeAll);

const openWeek = () =>
  openRoute({ name: "week" }, "week-screen", {
    today: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
      dateStyle: "short",
    }).format(),
    seed: vault(
      ["Dach.md", matterNote(1, { outcome: "Dach prüfen", due_on: "2026-11-26" })],
      ["Tor.md", matterNote(2, { community_id: TG, outcome: "Tor einstellen" })],
    ),
  });

it("confirms a handover in Week and keeps shared context out of the scoped Overview", async () => {
  const screen = await openWeek();
  await screen.until(() => expect(screen.q("handover-open")).toBeDefined());
  await screen.click(screen.q("handover-open"));
  await screen.click(screen.q("handover-add-focus"));
  await screen.type("handover-focus-text", "Dachöffnung abstimmen");
  await choose(screen.q("handover-focus-matter"), matterId(1));
  await screen.click(screen.q("handover-add-focus"));
  const text = screen.all("handover-focus-text")[1] as HTMLInputElement;
  text.value = "Angebot für das Tor vergleichen";
  text.dispatchEvent(new Event("input"));
  await choose(screen.all("handover-focus-community")[1], TG);
  await screen.type("handover-context", "Nächste Begehung vorbereiten");
  await screen.click(screen.q("handover-confirm"));
  await screen.until(() =>
    expect(screen.text("last-handover")).toContain("Nächste Begehung vorbereiten"),
  );

  const handovers = (await screen.runtime.runPromise(NoteStore.use((store) => store.list))).filter(
    (note) => note.frontmatter?.["schema"] === "weg-manager.handover/v1",
  );
  expect(handovers).toHaveLength(1);
  await screen.click(screen.button("Lage"));
  await screen.until(() => expect(screen.text("last-handover")).toContain("Dachöffnung abstimmen"));
  await screen.click(
    screen.all("community-option").find((button) => button.dataset["optionId"] === AW),
  );
  await screen.until(() => {
    expect(screen.text("overview-scope")).toBe("Ahornweg");
    expect(screen.text("last-handover")).toContain("Dachöffnung abstimmen");
    expect(screen.text("last-handover")).not.toContain("Angebot für das Tor vergleichen");
  });
  expect(screen.text("last-handover")).not.toContain("Nächste Begehung vorbereiten");
  await screen.click(screen.q("handover-show-overall"));
  await screen.until(() =>
    expect(screen.text("last-handover")).toContain("Nächste Begehung vorbereiten"),
  );
  expect(screen.text("overview-scope")).toBe("Ahornweg");
});
