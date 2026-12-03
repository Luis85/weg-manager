import { defineComponent, h, useTemplateRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeviceStore } from "../../../../src/application/shell";
import AreaHint from "../../../../src/presentation/shell/components/AreaHint.vue";
import WeekHint from "../../../../src/presentation/shell/components/WeekHint.vue";
import { closeAll, openSettings } from "../../../support/communities/screen";
import { preloadSurface } from "../../../support/preload";
import { testRuntime } from "../../../support/runtime";
import { mountApp } from "../../../support/surface";

await preloadSurface({ name: "settings", section: "help" });

afterEach(closeAll);

describe("contextual area hints (PBI-77)", () => {
  it.each(["Escape", "Verstanden"] as const)(
    "returns focus after dismissing with %s",
    async (action) => {
      const root = document.createElement("div");
      const before = document.createElement("button");
      document.body.append(before, root);
      before.focus();
      const { runtime } = testRuntime();
      const Content = defineComponent({
        setup() {
          const anchor = useTemplateRef<HTMLButtonElement>("anchor");
          return () => [
            h("button", { ref: "anchor" }, "Wochenübersicht"),
            h(AreaHint, { area: "week", focusAfterDismiss: anchor.value }),
            h(WeekHint, { step: "decisions", focusAfterDismiss: anchor.value }),
          ];
        },
      });
      const close = mountApp(root, runtime, { content: Content });
      try {
        const hint = "[data-testid=area-hint-week]";
        const step = "[data-testid=week-hint-decisions]";
        await vi.waitFor(() => {
          expect(root.querySelector(hint)?.querySelector("[role=status]")?.textContent).toContain(
            "Wochenübersicht",
          );
          expect(root.querySelector(step)).toBeNull();
        });
        expect(document.activeElement).toBe(before);
        const button = root.querySelector<HTMLButtonElement>("[data-testid=area-hint-dismiss]");
        expect(button).not.toBeNull();
        button?.focus();
        if (action === "Escape")
          button?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        else button?.click();
        await vi.waitFor(() => {
          expect(root.querySelector(hint)).toBeNull();
          expect(root.querySelector(step)).not.toBeNull();
          expect(document.activeElement).toBe(root.querySelector("button"));
        });
        const stored = await runtime.runPromise(
          DeviceStore.use((store) => store.read("area-hints")),
        );
        expect(stored).toEqual(["week"]);
      } finally {
        close();
        await runtime.dispose();
      }
    },
  );

  it("resets dismissals for both hint types from Help", async () => {
    const screen = await openSettings("help", {
      device: { "area-hints": ["week"], "week-hints": ["decisions"] },
    });
    await screen.click(screen.q("help-reset-hints"));
    await screen.until(() => expect(screen.q("help-hints-status")).toBeDefined());
    const read = (key: string) =>
      screen.runtime.runPromise(DeviceStore.use((store) => store.read(key)));
    await expect(read("area-hints")).resolves.toBeUndefined();
    await expect(read("week-hints")).resolves.toBeUndefined();
    expect(screen.store.saved()).toEqual([]);
  });
});
