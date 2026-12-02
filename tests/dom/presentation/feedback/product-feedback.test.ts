import { afterEach, describe, expect, it } from "vitest";
import { openRoute } from "../../../support/communities/screen";
import { closeAll } from "../../../support/matters/screen";

const ID = "product-feedback-00000000-0000-4000-8000-000000000001";
const OTHER = "product-feedback-00000000-0000-4000-8000-000000000002";
const LOCAL = "Interner Text aus der Akte.";
const ALTERNATE = "Zweite Beobachtung zum selben Ablauf.";
const EDITED = "Ein Prüfschritt schließt vorzeitig.";

afterEach(closeAll);

describe("product feedback (PBI-37)", () => {
  it("opens from Help and keeps a later version's assessment beside the original", async () => {
    const screen = await openRoute({ name: "settings", section: "help" }, "help-screen");
    await screen.until(() => expect(screen.q("help-open-product-feedback")).toBeDefined());
    await screen.click(screen.q("help-open-product-feedback"));
    await screen.until(() => expect(screen.q("product-feedback-screen")).toBeDefined());
    await screen.click(screen.q("feedback-add"));
    await screen.until(() => expect(screen.q("feedback-flow")).toBeDefined());
    await screen.type("feedback-flow", "Wochenarbeit");
    await screen.type("feedback-observation", "Der Prüfschritt schließt vorzeitig.");
    await screen.type("feedback-expectation", "Der Prüfschritt bleibt geöffnet.");
    await screen.type("feedback-impact", "Erneute Eingabe nötig.");
    await screen.type("feedback-version", "0.4.0");
    await screen.click(screen.q("feedback-save"));
    await screen.until(() => expect(screen.q("feedback-select")).toBeDefined());
    await screen.click(screen.q("feedback-select"));
    await screen.type("feedback-reassessment-version", "0.5.0");
    await screen.type("feedback-reassessment-text", "Der Schritt bleibt jetzt offen.");
    await screen.click(screen.q("feedback-reassessment-save"));
    await screen.until(() =>
      expect(screen.text("feedback-reassessments")).toContain("Der Schritt bleibt jetzt offen."),
    );
    expect(screen.text("feedback-detail")).toContain("Der Prüfschritt schließt vorzeitig.");
    expect(screen.text("feedback-detail")).toContain("0.4.0");
    expect(screen.text("feedback-reassessments")).toContain("0.5.0");
  });

  it("clears approval on edits and opens a blank draft for another local observation", async () => {
    const screen = await openRoute({ name: "product-feedback" }, "product-feedback-screen", {
      seed: (notes) => {
        const values = {
          schema: "weg-manager.product-feedback/v1",
          flow: "Lage",
          observation: LOCAL,
          expectation: "Die Ansicht bleibt erhalten.",
          impact: "Erneute Auswahl nötig.",
        };
        notes.seed("WEG Manager/Produktfeedback/Lage.md", { ...values, id: ID });
        notes.seed("WEG Manager/Produktfeedback/Lage (2).md", {
          ...values,
          id: OTHER,
          observation: ALTERNATE,
        });
      },
    });
    const first = screen
      .all("feedback-select")
      .find((button) => button.textContent.includes(LOCAL));
    expect(first).toBeDefined();
    await screen.click(first);
    expect(screen.input("feedback-draft").value).toBe("");
    await screen.type("feedback-draft", EDITED);
    await screen.click(screen.q("feedback-preview-action"));
    await screen.until(() => expect(screen.text("feedback-preview")).toBe(EDITED));
    await screen.click(screen.q("feedback-copy"));
    expect(screen.clipboard.writes()).toEqual([]);
    await screen.click(screen.q("feedback-approve"));
    await screen.type("feedback-draft", `${EDITED} Ergänzung.`);
    expect(screen.q("feedback-preview")).toBeUndefined();
    await screen.click(screen.q("feedback-preview-action"));
    await screen.until(() => expect(screen.q("feedback-approve")).toBeDefined());
    expect(screen.input("feedback-approve").checked).toBe(false);
    await screen.click(screen.q("feedback-approve"));
    await screen.click(screen.q("feedback-copy"));
    await screen.until(() => expect(screen.clipboard.writes()).toEqual([`${EDITED} Ergänzung.`]));
    const second = screen
      .all("feedback-select")
      .find((button) => button.textContent.includes(ALTERNATE));
    await screen.click(second);
    expect(screen.input("feedback-draft").value).toBe("");
    expect(screen.q("feedback-preview")).toBeUndefined();
  });
});
