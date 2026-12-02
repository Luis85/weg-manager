import { Effect } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EventBus } from "../../../../src/application/shell";
import { HISTORY_HEADING } from "../../../../src/domain/matters";
import { openRoute } from "../../../support/communities/screen";
import { AW, FOLDER, matterId, matterNote } from "../../../support/matters/fixture";
import { TG, choose, closeAll, vault } from "../../../support/matters/screen";

afterEach(closeAll);

const event = (id: string, day: string, kind: string, caption: string, source: string) =>
  `- ${day} ${caption} [kind:: ${kind}] [actor:: board] [source:: ${source}] [recorded:: 2026-11-26] [id:: ${id}]`;
const history = (...entries: string[]) => `${HISTORY_HEADING}\n\n${entries.join("\n")}\n`;
const request = event("aaaa0001", "2026-11-01", "request", "Frage zum Hof", "Brief");
const reply = event("aaaa0003", "2026-11-05", "reply", "Sachliche Antwort", "Antwortmail");
const requestRow = (id: number, metric: string) => `${matterId(id)}-${metric}`;
const dach = (second = "2026-11-08") =>
  history(
    event("cccc0001", "2026-11-02", "request", "Frage zum Dach", "Brief"),
    event("cccc0002", "2026-11-03", "reply", "Mögliche Antwort", "Portal"),
    event("cccc0003", second, "reply", "Weitere Antwort", "Antwortmail"),
  );

const enterAnalysis = async () => {
  const screen = await openRoute({ name: "overview" }, "overview-screen", {
    today: "2026-11-26",
    seed: vault(
      [
        "Hof.md",
        matterNote(1, { outcome: "Hof klären" }),
        history(
          request,
          event("aaaa0002", "2026-11-02", "acknowledgement", "Empfangen", "Portal"),
          reply,
        ),
      ],
      [
        "Licht.md",
        matterNote(2, { outcome: "Licht klären" }),
        history(event("abba0001", "2026-10-25", "request", "Offene Frage", "Telefon")),
      ],
      ["Dach.md", matterNote(3, { outcome: "Dach klären" }), dach()],
      [
        "TG.md",
        matterNote(4, { community_id: TG, outcome: "Fremder Vorgang" }),
        history(request, reply),
      ],
      [
        "Zugang.md",
        matterNote(5, { outcome: "Zugang klären" }),
        history(event("dddd0001", "?", "request", "Anfrage ohne Datum", "Mail")),
      ],
    ),
  });
  expect(screen.q("period-analysis-open")).toBeDefined();
  await screen.click(screen.q("period-analysis-open"));
  await screen.until(() => expect(screen.q("period-analysis-screen")).toBeDefined());
  return screen;
};

type Screen = Awaited<ReturnType<typeof enterAnalysis>>;
const analyze = async (screen: Screen, community = AW) => {
  await choose(screen.q("period-analysis-community"), community);
  await screen.click(screen.q("period-analysis-run"));
  await screen.until(() => expect(screen.q("period-analysis-results")).toBeDefined());
};
const row = (screen: Screen, matter: number, metric: string) =>
  screen
    .all("period-analysis-row")
    .find((element) => element.dataset["analysisKey"] === requestRow(matter, metric));
const shownRow = (screen: Screen, matter: number, metric: string) => {
  const found = row(screen, matter, metric);
  if (found === undefined) throw new Error(`The ${metric} row for matter ${matter} is missing.`);
  return found;
};
const pairing = (screen: Screen, matter: number, metric: string) =>
  screen
    .all("period-analysis-pairing")
    .find((element) => element.dataset["analysisKey"] === requestRow(matter, metric));
const pairField = (form: HTMLElement | undefined, field: string) =>
  form?.querySelector<HTMLElement>(`[data-testid="period-analysis-${field}"]`) ?? undefined;
const chooseReplyPair = async (screen: Screen) => {
  const form = pairing(screen, 3, "reply");
  await choose(pairField(form, "pair-start"), "cccc0001");
  await choose(pairField(form, "pair-end"), "cccc0003");
  return pairField(form, "apply-pair");
};
const applyReplyPair = async (screen: Screen) => {
  await screen.click(await chooseReplyPair(screen));
  await screen.until(() =>
    expect(row(screen, 3, "reply")?.textContent).toContain("6 Kalendertage"),
  );
};
const reviseDach = (screen: Screen) =>
  screen.notes.seed(
    `${FOLDER}/Dach.md`,
    matterNote(3, { outcome: "Dach klären" }),
    dach("2026-11-11"),
  );
const freshMatchDates = async (screen: Screen) => {
  await screen.until(() => expect(screen.q("period-analysis-pairs-cleared")).toBeDefined());
  await screen.until(() => expect(pairing(screen, 3, "reply")).toBeDefined());
  expect(row(screen, 3, "reply")).toBeUndefined();
  return pairField(pairing(screen, 3, "reply"), "pair-end")?.textContent;
};

describe("period analysis (PBI-36)", () => {
  it("shows separate elapsed calendar days, evidence, and open age in a single community", async () => {
    const screen = await enterAnalysis();
    await analyze(screen);

    expect(shownRow(screen, 1, "acknowledgement").textContent).toContain("1 Kalendertag");
    const answer = shownRow(screen, 1, "reply").textContent;
    expect(answer).toContain("4 Kalendertage");
    expect(answer).toContain("2026-11-01");
    expect(answer).toContain("2026-11-05");
    expect(answer).toContain("Sachliche Antwort");
    expect(answer).toContain("Antwortmail");
    const open = shownRow(screen, 2, "reply");
    expect(open.textContent).toContain("32 Kalendertage");
    expect(open.textContent).toContain("Offen");
    expect(open.closest("[data-analysis-state]")?.getAttribute("data-analysis-state")).toBe("open");
    const unknown = shownRow(screen, 5, "reply").textContent;
    expect(unknown).toContain("Dauer unbekannt");
    expect(unknown).not.toContain("Kalendertage");
    expect(screen.text("period-analysis-results")).not.toContain("Fremder Vorgang");
    expect(screen.files.paths()).toEqual([]);
  });

  it("applies explicit event pairs and clears them after a change of community", async () => {
    const screen = await enterAnalysis();
    await analyze(screen);
    await applyReplyPair(screen);
    expect(row(screen, 3, "reply")?.textContent).toContain("Weitere Antwort");

    await choose(screen.q("period-analysis-community"), TG);
    expect(screen.q("period-analysis-results")).toBeUndefined();
    await screen.click(screen.q("period-analysis-run"));
    await screen.until(() =>
      expect(screen.text("period-analysis-results")).toContain("Fremder Vorgang"),
    );
    await analyze(screen);
    expect(pairing(screen, 3, "reply")).toBeDefined();
    expect(row(screen, 3, "reply")).toBeUndefined();
  });

  it("withdraws a manual pair when the live history changes", async () => {
    const screen = await enterAnalysis();
    await analyze(screen);
    await applyReplyPair(screen);

    reviseDach(screen);
    expect(await freshMatchDates(screen)).toContain("2026-11-11");
  });

  it("requests a fresh match when the file changed before its event arrived", async () => {
    const screen = await enterAnalysis();
    await analyze(screen);
    const apply = await chooseReplyPair(screen);
    const bus = await screen.runtime.runPromise(EventBus);
    const delayed = vi.spyOn(bus, "publish").mockReturnValue(Effect.void);
    try {
      reviseDach(screen);
    } finally {
      delayed.mockRestore();
    }

    await screen.click(apply);
    expect(await freshMatchDates(screen)).toContain("2026-11-11");
  });

  it("announces an invalid period and focuses the invalid date", async () => {
    const screen = await enterAnalysis();
    await choose(screen.q("period-analysis-community"), AW);
    await screen.type("period-analysis-end", "2026-10-31");
    await screen.click(screen.q("period-analysis-run"));
    expect(screen.input("period-analysis-end").getAttribute("aria-invalid")).toBe("true");
    expect(screen.input("period-analysis-end")).toBe(document.activeElement);
    expect(screen.q("period-analysis-results")).toBeUndefined();
  });
});
