import { defineComponent, h, shallowRef } from "vue";
import { expect, it } from "vitest";
import { resetHints } from "../../../../src/application/shell";
import { appSurface } from "../../../../src/presentation/app-surface";
import { AreaHint, type AreaHintHandle } from "../../../../src/presentation/shell";
import type { SurfaceActivity } from "../../../../src/presentation/shell/host";
import { settle } from "../../../support/communities/screen";
import { testRuntime } from "../../../support/runtime";
import { mountApp } from "../../../support/surface";
import { eventually } from "../../../support/wait";

const restored = defineComponent({
  setup() {
    const hint = shallowRef<AreaHintHandle>();
    return () => [
      h(AreaHint, { area: "week", ref: hint }),
      h(
        "button",
        {
          type: "button",
          "data-testid": "use-week-area",
          onClick: () => hint.value?.markUsed(),
        },
        "Wochenübersicht benutzen",
      ),
    ];
  },
});

it("records first meaningful use even before the activated hint has rendered", async () => {
  const test = testRuntime();
  const root = document.createElement("div");
  const primary = activity(root, true);
  document.body.append(root);
  const close = mountApp(root, test.runtime, { surface, activity: primary.subscribe });
  try {
    const action = () => root.querySelector<HTMLButtonElement>("[data-testid=use-week-area]");
    await eventually(() => expect(action()).not.toBeNull());
    await settle();
    expect(hasHint(root)).toBe(false);
    // Assistive technology may activate a button without pointer or keyboard events.
    action()?.click();
    await settle();
    expect(hasHint(root)).toBe(false);
    await test.runtime.runPromise(resetHints);
    await eventually(() => expect(hasHint(root)).toBe(true));
  } finally {
    close();
    root.remove();
    await test.runtime.dispose();
  }
});
const surface = { ...appSurface, screen: () => async () => restored };

const activity = (root: HTMLElement, initial: boolean) => {
  let emit: ((active: boolean) => void) | undefined;
  const subscribe: SurfaceActivity = (notify, markUsed) => {
    emit = notify;
    notify(initial);
    root.addEventListener("click", markUsed, true);
    return () => {
      emit = undefined;
      root.removeEventListener("click", markUsed, true);
    };
  };
  return { subscribe, activate: (active: boolean) => emit?.(active) };
};

const hasHint = (root: HTMLElement) => root.querySelector("[data-testid=area-hint-week]") !== null;

const keyInFrame = (root: HTMLElement, key: string) =>
  root
    .querySelector("[data-testid=app-frame]")
    ?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

it("waits for use on restored surfaces and transfers one hint without losing it", async () => {
  const test = testRuntime();
  const main = document.createElement("div");
  const popup = document.createElement("div");
  const first = activity(main, true);
  const second = activity(popup, false);
  document.body.append(main, popup);
  const closeMain = mountApp(main, test.runtime, { surface, activity: first.subscribe });
  const closePopup = mountApp(popup, test.runtime, { surface, activity: second.subscribe });
  try {
    await settle();
    expect(hasHint(main)).toBe(false);
    expect(hasHint(popup)).toBe(false);

    keyInFrame(main, "Tab");
    await eventually(() => expect(hasHint(main)).toBe(true));
    second.activate(true);
    first.activate(false);
    await eventually(() => expect([hasHint(main), hasHint(popup)]).toEqual([false, true]));

    keyInFrame(popup, "Escape");
    await eventually(() => expect(hasHint(popup)).toBe(false));
    first.activate(true);
    second.activate(false);
    await settle();
    expect(hasHint(main)).toBe(false);
  } finally {
    closePopup();
    closeMain();
    main.remove();
    popup.remove();
    await test.runtime.dispose();
  }
});
