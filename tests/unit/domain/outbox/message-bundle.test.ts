import { describe, expect, it } from "vitest";
import {
  assembleMessageBundle,
  messageBundleAttachmentText,
  messageBundleType,
  validateMessageBundleInput,
} from "../../../../src/domain/outbox";

describe("the message bundle contract (DV-09)", () => {
  it("keeps the supplied texts in selection order and applies only the output closing", () => {
    const profile = {
      board_name: "Beirat",
      board_role: "Vorsitz",
      closing_de: "Mit freundlichen Grüßen",
      closing_en: "Kind regards",
    };
    expect(
      assembleMessageBundle(["  Erste Rückfrage ", " Zweite Rückfrage\n"], profile, "en"),
    ).toBe("Erste Rückfrage\n\nZweite Rückfrage\n\nKind regards\nBeirat\nVorsitz");
    expect(assembleMessageBundle(["Nur eine Rückfrage"], {}, "de")).toBe("Nur eine Rückfrage");
    expect(messageBundleAttachmentText(["Quellen/Angebot.pdf", "Quellen/Plan.png"])).toBe(
      "Angebot.pdf\nPlan.png",
    );
  });

  it("allows one selected draft, and refuses a blank occasion or duplicate selection", () => {
    const first = "message-draft-00000000-0000-4000-8000-000000000001";
    expect(validateMessageBundleInput({ occasion: " Rückfrage ", draftIds: [first] })).toEqual({});
    expect(validateMessageBundleInput({ occasion: "", draftIds: [] })).toEqual({
      occasion: "occasion",
      draftIds: "selection",
    });
    expect(validateMessageBundleInput({ occasion: "Rückfrage", draftIds: [first, first] })).toEqual(
      { draftIds: "selection" },
    );
    expect(validateMessageBundleInput({ occasion: "Zwei\nZeilen", draftIds: [first] })).toEqual({
      occasion: "occasion",
    });
    expect(messageBundleType.type).toBe("message-bundle");
  });
});
