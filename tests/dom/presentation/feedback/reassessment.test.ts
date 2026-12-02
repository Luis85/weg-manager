import { afterEach, expect, it } from "vitest";
import { closeAll, openRoute } from "../../../support/communities/screen";

afterEach(closeAll);

it("keeps a new reassessment typed while an earlier one is being saved", async () => {
  const screen = await openRoute({ name: "product-feedback" }, "product-feedback-screen", {
    seed: (notes) => {
      notes.seed("WEG Manager/Produktfeedback/Woche.md", {
        schema: "weg-manager.product-feedback/v1",
        id: "product-feedback-00000000-0000-4000-8000-000000000001",
        flow: "Woche",
        observation: "Der Schritt schließt vorzeitig.",
        expectation: "Der Schritt bleibt geöffnet.",
        impact: "Erneute Eingabe nötig.",
      });
    },
  });
  const version = "feedback-reassessment-version";
  const text = "feedback-reassessment-text";
  const save = "feedback-reassessment-save";
  const history = "feedback-reassessments";
  await screen.click(screen.q("feedback-select"));
  await screen.type(version, "0.5.0");
  await screen.type(text, "Erste Beurteilung.");
  screen.notes.holdWrites();
  try {
    await screen.click(screen.q(save));
    await screen.until(() => expect(screen.notes.heldWrites()).toBe(1));
    await screen.type(version, "0.5.1");
    screen.input(text).focus();
    await screen.type(text, "Zweite Beurteilung.");
  } finally {
    screen.notes.releaseWrites();
  }
  await screen.until(() => expect(screen.text(history)).toContain("Erste Beurteilung."));
  expect(screen.text(history)).not.toContain("Zweite Beurteilung.");
  expect(screen.input(version).value).toBe("0.5.1");
  expect(screen.input(text).value).toBe("Zweite Beurteilung.");
  expect(document.activeElement).toBe(screen.input(text));

  await screen.click(screen.q(save));
  await screen.until(() => expect(screen.text(history)).toContain("Zweite Beurteilung."));
  expect(screen.input(version).value).toBe("");
  expect(screen.input(text).value).toBe("");
});
