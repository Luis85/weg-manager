import { afterEach, describe, expect, it, vi } from "vitest";
import { closeAll, openCommunities } from "../../../support/communities/screen";

afterEach(async () => {
  await closeAll();
  vi.unstubAllGlobals();
});

describe("record sheets with the mobile keyboard (PBI-33)", () => {
  it("keeps the active form and its scroll area inside a shrunken viewport", async () => {
    const viewport = Object.assign(new EventTarget(), {
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
    });
    vi.stubGlobal("visualViewport", viewport);
    const screen = await openCommunities();
    await screen.click(screen.q("community-add"));
    await screen.until(() => expect(screen.q("field-name")).toBeDefined());
    await screen.type("field-name", "Ahornweg");
    const input = screen.input("field-name");
    input.focus();
    const sheet = screen.root.querySelector<HTMLElement>("[role=dialog]");

    viewport.height = 280;
    viewport.offsetTop = 42;
    viewport.dispatchEvent(new Event("resize"));
    await screen.until(() => {
      expect(sheet?.style.top).toBe("42px");
      expect(sheet?.style.maxHeight).toBe("280px");
    });
    viewport.offsetTop = 55;
    viewport.dispatchEvent(new Event("scroll"));
    await screen.until(() => expect(sheet?.style.top).toBe("55px"));
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("Ahornweg");

    viewport.height = window.innerHeight;
    viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event("resize"));
    await screen.until(() => {
      expect(sheet?.style.top).toBe("");
      expect(sheet?.style.maxHeight).toBe("");
    });
  });
});
