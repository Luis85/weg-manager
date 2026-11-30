import { describe, expect, it } from "vitest";
import {
  parseSourceClassificationHistory,
  validateSourceClassification,
} from "../../../../src/domain/matters";

const draft = {
  target: "text",
  at: "2026-11-30T10:00:00.000Z",
  previous: null,
  classification: "information",
  reviewed: false,
  fingerprint: "1".repeat(64),
};

const parseEvents = (...events: unknown[]) =>
  parseSourceClassificationHistory(events.map((event) => JSON.stringify(event)));

describe("source classification history (PBI-26)", () => {
  it("treats a missing property as legacy and refuses a broken or orphan review chain", () => {
    expect(parseSourceClassificationHistory(undefined)).toEqual([]);
    expect(parseSourceClassificationHistory("not a list")).toBeUndefined();
    expect(parseSourceClassificationHistory([JSON.stringify(draft), "broken"])).toBeUndefined();
    const review = { ...draft, previous: "information", reviewed: true };
    expect(parseSourceClassificationHistory([JSON.stringify(review)])).toBeUndefined();
    expect(
      parseSourceClassificationHistory([draft, review].map((event) => JSON.stringify(event))),
    ).toEqual([draft, review]);
  });

  it("requires a human reason when correcting an existing classification", () => {
    expect(validateSourceClassification({ classification: "information", reason: "" })).toEqual([]);
    expect(
      validateSourceClassification({ classification: "private", reason: " \n " }, "information"),
    ).toEqual([{ key: "reason", code: "reason.required" }]);
    expect(
      validateSourceClassification(
        { classification: "private", reason: "Persönlicher Bezug" },
        "information",
      ),
    ).toEqual([]);
  });

  it("rejects unknown classes and permits an unchanged selection without a correction reason", () => {
    expect(validateSourceClassification({ classification: "other", reason: "Erklärt" })).toEqual([
      { key: "classification", code: "classification.invalid" },
    ]);
    expect(
      validateSourceClassification(
        { classification: "information", reason: " \t " },
        "information",
      ),
    ).toEqual([]);
  });

  it("keeps source text and different original paths in separate transition chains", () => {
    const original = { ...draft, target: "original", path: "Quellen/Datei.pdf" };
    const second = { ...original, path: "Quellen/Anlage.pdf", classification: "assessment" };
    const reviewed = { ...original, previous: "information", reviewed: true };
    expect(parseEvents(draft, original, second, reviewed)).toEqual([
      draft,
      original,
      second,
      reviewed,
    ]);
    expect(
      parseEvents(draft, original, { ...reviewed, path: "Quellen/Unbekannt.pdf" }),
    ).toBeUndefined();
  });

  it.each([
    ["text with a file path", { ...draft, path: "Quellen/Datei.pdf" }],
    ["an original with no path", { ...draft, target: "original" }],
    ["an original with a blank path", { ...draft, target: "original", path: " \t " }],
    ["a short fingerprint", { ...draft, fingerprint: "a".repeat(63) }],
    ["a non-hex fingerprint", { ...draft, fingerprint: "z".repeat(64) }],
  ])("rejects %s", (_case, event) => {
    expect(parseEvents(event)).toBeUndefined();
  });

  it("refuses a review that changes the classification or follows an internal assessment", () => {
    const changed = {
      ...draft,
      previous: "information",
      classification: "private",
      reviewed: true,
    };
    expect(parseEvents(draft, changed)).toBeUndefined();
    const internal = { ...draft, classification: "assessment" };
    const promoted = { ...draft, previous: "assessment", reviewed: true };
    expect(parseEvents(internal, promoted)).toBeUndefined();
  });

  it("accepts a correction only for a genuine change with a meaningful human reason", () => {
    const correction = { ...draft, previous: "information", classification: "private" };
    expect(parseEvents(draft, correction)).toBeUndefined();
    expect(parseEvents(draft, { ...correction, reason: " \t " })).toBeUndefined();
    const explained = { ...correction, reason: " Persönlicher Bezug " };
    expect(parseEvents(draft, explained)).toEqual([draft, explained]);
    expect(parseEvents(draft, { ...explained, classification: "information" })).toBeUndefined();
    expect(parseEvents(draft, { ...explained, previous: "assessment" })).toBeUndefined();
  });
});
