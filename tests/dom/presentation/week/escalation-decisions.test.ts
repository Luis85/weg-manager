import { afterEach, describe, expect, it } from "vitest";
import { AppEvent } from "../../../../src/application/events";
import { NoteStore } from "../../../../src/application/notes";
import { EventBus } from "../../../../src/application/shell";
import { openRoute } from "../../../support/communities/screen";
import { AW, contactId, contactNote, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const OTHER = contactId(202);
const SOURCE = "WEG Manager/Quellen/Protokoll.md";
const openWeek = async () => {
  const screen = await openRoute({ name: "week" }, "week-screen", {
    today: "2026-11-23",
    seed: (notes) => {
      vault(
        [
          "Dach.md",
          matterNote(1, {
            outcome: "Dach reparieren",
            promised_on: "2026-11-08",
            due_on: "2026-11-22",
            due_kind: "promise",
            due_checked: "confirmed",
          }),
        ],
        [
          "Tor.md",
          matterNote(2, {
            community_id: TG,
            responsible_id: OTHER,
            outcome: "Tor reparieren",
            promised_on: "2026-11-08",
          }),
        ],
      )(notes);
      notes.seed(
        "WEG Manager/Kontakte/Garagenverwaltung.md",
        contactNote(202, TG, {
          kind: "company",
          name: "Garagenverwaltung",
          roles: [`${TG}:manager`],
        }),
      );
      notes.seed(
        SOURCE,
        {
          schema: "weg-manager.source/v1",
          id: "source-00000000-0000-4000-8000-000000000098",
          subject: "Protokoll",
          kind: "document",
          origin: "Ablage",
          community_id: AW,
        },
        "Der Termin ist offen.",
      );
    },
  });
  await screen.until(() => expect(screen.all("escalation-case")).toHaveLength(2));
  return screen;
};

type Screen = Awaited<ReturnType<typeof openWeek>>;
const decisionNotes = (screen: Screen) =>
  screen.runtime
    .runPromise(NoteStore.use((store) => store.list))
    .then((rows) =>
      rows.filter((row) => row.frontmatter?.["schema"] === "weg-manager.escalation-decision/v1"),
    );
const group = (screen: Screen, community: string) =>
  screen.all("escalation-community").find((row) => row.textContent.includes(community));
const within = (root: HTMLElement | undefined, id: string) =>
  root?.querySelector<HTMLElement>(`[data-testid=${id}]`) ?? undefined;

const stage = async (screen: Screen, community: string) => {
  const area = group(screen, community);
  await screen.click(within(area, "escalation-check-sources"));
  await screen.until(() => expect(within(area, "escalation-select-approval")).toBeDefined());
  await screen.click(within(area, "escalation-select-approval"));
  return area;
};

describe("approving escalation actions (PBI-22)", () => {
  it("stages cases without writing and gives an explicit approval only to the chosen community", async () => {
    const screen = await openWeek();
    expect(screen.all("escalation-community")).toHaveLength(2);
    const main = await stage(screen, "Ahornweg");
    const other = await stage(screen, "Tiefgarage");
    expect(await decisionNotes(screen)).toHaveLength(0);
    await screen.click(within(main, "escalation-approve-group"));
    await screen.until(() => expect(within(main, "escalation-approval")).toBeDefined());
    expect(within(main, "escalation-approval-result")).toBeDefined();
    expect(within(other, "escalation-approval")).toBeUndefined();
    expect((within(other, "escalation-select-approval") as HTMLInputElement).checked).toBe(true);
    const [saved] = await decisionNotes(screen);
    expect(saved?.frontmatter).toMatchObject({ matter_id: matterId(1), community_id: AW });
    const source = (await screen.runtime.runPromise(NoteStore.use((store) => store.list))).find(
      (note) => note.path === SOURCE,
    );
    if (source?.frontmatter === undefined) throw new Error("Escalation source is missing");
    screen.notes.seed(SOURCE, source.frontmatter, "Der Termin wurde inzwischen zugesagt.");
    await screen.runtime.runPromise(
      EventBus.use((bus) => bus.publish(AppEvent.FileModified({ path: SOURCE, extension: "md" }))),
    );
    await screen.until(() => expect(within(main, "escalation-approval-stale")).toBeDefined());
  });

  it("can approve an acute case separately while another case is still staged", async () => {
    const screen = await openWeek();
    const main = await stage(screen, "Ahornweg");
    const other = await stage(screen, "Tiefgarage");
    await screen.click(within(main, "escalation-acute"));
    await screen.click(within(main, "escalation-acute-save"));
    expect(await decisionNotes(screen)).toHaveLength(0);
    await screen.type("escalation-acute-reason", "Die Gefahrenstelle muss gesichert werden.");
    await screen.click(within(main, "escalation-acute-save"));
    await screen.until(() => expect(within(main, "escalation-approval")).toBeDefined());
    expect((within(other, "escalation-select-approval") as HTMLInputElement).checked).toBe(true);
    expect(await decisionNotes(screen)).toHaveLength(1);
  });

  it("pauses with a reason and editable date, keeps critical dates, and requires a fresh source check at resumption", async () => {
    const screen = await openWeek();
    const main = await stage(screen, "Ahornweg");
    await screen.click(within(main, "escalation-pause"));
    expect(screen.input("escalation-resume-on").value).toBe("2026-11-30");
    await screen.type("escalation-pause-reason", "Die Unterlagen werden geprüft.");
    await screen.type("escalation-resume-on", "2026-11-24");
    await screen.click(within(main, "escalation-pause-save"));
    await screen.until(() =>
      expect(within(main, "escalation-paused")?.textContent).toContain("2026-11-24"),
    );
    expect(within(main, "escalation-critical")?.textContent).toContain("2026-11-22");
    expect(within(main, "escalation-select-approval")).toBeUndefined();
    screen.today.set("2026-11-24");
    await screen.until(() => expect(within(main, "escalation-paused")).toBeUndefined());
    expect(within(main, "escalation-proposal")).toBeUndefined();
    expect((within(main, "escalation-check-sources") as HTMLInputElement).checked).toBe(false);
    await screen.click(within(main, "escalation-check-sources"));
    expect(within(main, "escalation-proposal")?.textContent).toContain("Termin erfragen");
  });
});
