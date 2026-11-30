import { createHash } from "node:crypto";

type SourceIdentity = {
  readonly id: string;
  readonly community_id: string;
  readonly matter_ids?: readonly string[];
};

const digest = (value: string | Uint8Array): string =>
  createHash("sha256").update(value).digest("hex");

/** Populate the source properties for a saved classification and explicit factual review. */
export const originalClassificationHistory = (
  source: SourceIdentity,
  path: string,
  bytes = new Uint8Array([1]),
  classification: "information" | "assessment" | "private" = "information",
): readonly string[] => {
  const fingerprint = digest(
    JSON.stringify([
      source.id,
      source.community_id,
      (source.matter_ids ?? []).toSorted(),
      "original",
      path,
      digest(bytes),
    ]),
  );
  const decision = { target: "original", path, classification, fingerprint };
  const initial = JSON.stringify({
    ...decision,
    at: "2026-11-29T12:00:00.000Z",
    previous: null,
    reviewed: false,
  });
  if (classification !== "information") return [initial];
  return [
    initial,
    JSON.stringify({
      ...decision,
      at: "2026-11-29T12:01:00.000Z",
      previous: "information",
      reviewed: true,
    }),
  ];
};
