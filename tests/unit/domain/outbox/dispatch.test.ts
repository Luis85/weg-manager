import { describe, expect, it } from "vitest";
import {
  dispatchCorrectionType,
  dispatchType,
  validateDispatchInput,
  validDispatchCorrection,
} from "../../../../src/domain/outbox";

const today = "2026-11-29";
const input = {
  sentOn: today,
  channel: "phone",
  recipientConfirmed: true,
  recipientLabel: "",
  languages: [],
  messageRef: "",
  note: "",
};
const bundle = {
  recipient: { kind: "contact" as const },
  texts: [],
};
const owner = {
  recipient: { kind: "owner-circle" as const },
  texts: [{ language: "de" as const }, { language: "en" as const }],
};

describe("manual dispatch fields", () => {
  it("accepts a real local day, selected channel and confirmed known bundle recipient", () => {
    expect(validateDispatchInput(input, today, bundle)).toEqual([]);
    expect(
      validateDispatchInput(
        { ...input, sentOn: "2026-02-30", channel: "", recipientConfirmed: false },
        today,
        bundle,
      ),
    ).toEqual([
      { key: "sentOn", code: "date.invalid" },
      { key: "channel", code: "channel.invalid" },
      { key: "recipientConfirmed", code: "recipient.confirmation-required" },
    ]);
    expect(
      validateDispatchInput({ ...input, sentOn: "2026-11-30", languages: ["en"] }, today, bundle),
    ).toEqual([
      { key: "sentOn", code: "date.future" },
      { key: "languages", code: "versions.invalid" },
    ]);
  });

  it("requires a named owner distribution without personal addresses and allows either or both sent texts", () => {
    expect(
      validateDispatchInput(
        {
          ...input,
          recipientConfirmed: false,
          recipientLabel: "\tVerteiler Haus A ",
          languages: ["en", "de"],
        },
        today,
        owner,
      ),
    ).toEqual([]);
    expect(
      validateDispatchInput(
        { ...input, recipientLabel: "beispiel@example.test", languages: ["en", "en"] },
        today,
        owner,
      ),
    ).toEqual([
      { key: "recipientLabel", code: "recipient.invalid" },
      { key: "languages", code: "versions.invalid" },
    ]);
    expect(validDispatchCorrection(" ")).toBe(false);
    expect(validDispatchCorrection("Nachtrag zur lokalen Dokumentation.")).toBe(true);
    expect(dispatchType.type).toBe("dispatch");
    expect(dispatchCorrectionType.type).toBe("dispatch-correction");
  });

  it("requires at least one selected language and checks every selection against the preview", () => {
    const fields = { ...input, recipientLabel: "Verteiler Haus A" };
    expect(validateDispatchInput({ ...fields, languages: ["en"] }, today, owner)).toEqual([]);
    for (const languages of [[], ["en", "fr"]]) {
      expect(validateDispatchInput({ ...fields, languages }, today, owner)).toEqual([
        { key: "languages", code: "versions.invalid" },
      ]);
    }
  });
});
