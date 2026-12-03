import { afterEach, describe, expect, it } from "vitest";
import { de } from "../../../../src/application/messages";
import { DeviceStore } from "../../../../src/application/shell";
import { closeAll, openRoute } from "../../../support/communities/screen";

type Screen = Awaited<ReturnType<typeof openRoute>>;

const hint = (screen: Screen, step: string) => screen.q(`week-hint-${step}`);
const action = (screen: Screen, step: string, button: string) =>
  hint(screen, step)?.querySelector<HTMLElement>(`[data-testid="week-hint-${button}"]`) ??
  undefined;

const acknowledge = async (screen: Screen, step: string, button: string) => {
  const control = action(screen, step, button);
  control?.focus();
  await screen.click(control);
};

afterEach(closeAll);

describe("weekly hints (PBI-32)", () => {
  it("dismisses a single context, suppresses all hints on this device and shows them after reset", async () => {
    const screen = await openRoute({ name: "week" }, "week-screen");
    await screen.until(() => expect(screen.q("area-hint-week")).toBeDefined());
    expect(hint(screen, "decisions")).toBeUndefined();
    expect(hint(screen, "follow-up")).toBeUndefined();
    expect(hint(screen, "handoff")).toBeUndefined();
    expect(screen.q("briefing-edit")).toBeDefined();
    await screen.click(screen.q("area-hint-dismiss"));
    await screen.until(() => expect(hint(screen, "decisions")).toBeDefined());
    expect(hint(screen, "follow-up")).toBeDefined();
    expect(hint(screen, "handoff")).toBeDefined();

    await acknowledge(screen, "decisions", "dismiss");
    expect(hint(screen, "decisions")).toBeUndefined();
    expect(document.activeElement).toBe(screen.q("week-decisions")?.querySelector("h3"));
    expect(hint(screen, "follow-up")).toBeDefined();
    expect(
      await screen.runtime.runPromise(DeviceStore.use((store) => store.read("week-hints"))),
    ).toEqual(["decisions"]);

    await acknowledge(screen, "follow-up", "dismiss-all");
    expect(hint(screen, "handoff")).toBeUndefined();
    expect(document.activeElement).toBe(screen.q("week-escalation-heading"));
    await screen.click(screen.button(de.shell.frame.settings));
    await screen.until(() => expect(screen.button(de.shell.help.title)).toBeDefined());
    await screen.click(screen.button(de.shell.help.title));
    await screen.until(() => expect(screen.q("help-reset-hints")).toBeDefined());
    await screen.click(screen.q("help-reset-hints"));
    await screen.until(() => expect(screen.q("help-hints-status")).toBeDefined());
    await screen.click(screen.button(de.week.route));
    await screen.until(() => expect(screen.q("area-hint-week")).toBeDefined());
    expect(hint(screen, "decisions")).toBeUndefined();
    await screen.click(screen.q("area-hint-dismiss"));
    await screen.until(() => expect(hint(screen, "decisions")).toBeDefined());
    expect(hint(screen, "handoff")).toBeDefined();
    expect(
      await screen.runtime.runPromise(DeviceStore.use((store) => store.read("week-hints"))),
    ).toBeUndefined();
    expect(screen.store.saved()).toEqual([]);
  });

  it("honors the saved hint on a fresh surface while showing the remaining contexts", async () => {
    const screen = await openRoute({ name: "week" }, "week-screen", {
      device: { "week-hints": ["decisions", "unknown", 1] },
    });
    await screen.until(() => expect(screen.q("area-hint-week")).toBeDefined());
    await screen.click(screen.q("briefing-edit"));
    await screen.until(() => expect(screen.q("area-hint-week")).toBeUndefined());
    expect(screen.q("briefing-form")).toBeDefined();
    expect(hint(screen, "decisions")).toBeUndefined();
    expect(hint(screen, "follow-up")).toBeDefined();
    expect(hint(screen, "handoff")).toBeDefined();
    expect(screen.store.saved()).toEqual([]);
  });
});
