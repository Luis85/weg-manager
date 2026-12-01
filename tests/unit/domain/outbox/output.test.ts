import { describe, expect, it } from "vitest";
import {
  formatOutput,
  outputType,
  validOutputRequest,
  type OutputAudience,
} from "../../../../src/domain/outbox/output";

const MATTER = "matter-00000000-0000-4000-8000-000000000001";
const CONTACT = "contact-00000000-0000-4000-8000-000000000001";
const COMMUNITY = "community-00000000-0000-4000-8000-000000000001";
const request = {
  anchorId: MATTER,
  audience: { kind: "manager", contactId: CONTACT },
  matterIds: [MATTER],
  sectionIds: [`${MATTER}/next-step`],
  attachmentPaths: ["Quellen/Beleg.pdf"],
} as const;

describe("reviewed output (PBI-28)", () => {
  it("demands an anchor, a recipient context and distinct explicit selections", () => {
    expect(validOutputRequest(request)).toBe(true);
    expect(validOutputRequest({ ...request, matterIds: [] })).toBe(false);
    expect(validOutputRequest({ ...request, matterIds: [MATTER, MATTER] })).toBe(false);
    expect(validOutputRequest({ ...request, matterIds: [MATTER, CONTACT] })).toBe(false);
    expect(validOutputRequest({ ...request, sectionIds: [], attachmentPaths: [] })).toBe(false);
    expect(validOutputRequest({ ...request, sectionIds: [""] })).toBe(false);
    expect(validOutputRequest({ ...request, sectionIds: ["same", "same"] })).toBe(false);
    expect(validOutputRequest({ ...request, attachmentPaths: ["same", "same"] })).toBe(false);
    expect(validOutputRequest({ ...request, attachmentPaths: ["   "] })).toBe(false);
    expect(validOutputRequest({ ...request, audience: { kind: "deputy", contactId: "" } })).toBe(
      false,
    );
    expect(validOutputRequest({ ...request, audience: { kind: "owners" } })).toBe(true);
    expect(
      validOutputRequest({ ...request, audience: { kind: "deputy", contactId: CONTACT } }),
    ).toBe(true);
    const unknownAudience = { kind: "portal", contactId: CONTACT } as unknown as OutputAudience;
    expect(validOutputRequest({ ...request, audience: unknownAudience })).toBe(false);
  });

  it("keeps all user material inside a language-free Markdown fence that content cannot close", () => {
    const material = [
      "  ``````",
      "<script>alert(1)</script>",
      "![[Sensitive.png]]",
      "![remote](https://example.test/one.png)",
      "%%comments%%\rUnverändert",
      "---",
    ].join("\r\n");
    const labels = {
      title: "Output",
      community: "Community",
      recipient: "Recipient",
      asOf: "As of",
    };
    const text = formatOutput(
      {
        communityLabel: "![remote](https://example.test/zero.png)",
        recipientLabel: "<i>Management</i>",
        asOf: "2026-12-01",
        sections: [{ id: "one", label: "Next step", text: material }],
      },
      labels,
    );
    expect(text).toBe(
      [
        "```````",
        "Output",
        "Community: ![remote](https://example.test/zero.png)",
        "Recipient: <i>Management</i>",
        "As of: 2026-12-01",
        "",
        "Next step",
        "  ``````",
        "<script>alert(1)</script>",
        "![[Sensitive.png]]",
        "![remote](https://example.test/one.png)",
        "%%comments%%",
        "Unverändert",
        "---",
        "```````",
        "",
      ].join("\n"),
    );
  });

  it("declares the reviewed Markdown record and its selection fields", () => {
    expect(outputType.type).toBe("output");
    expect(outputType.keys).toEqual([
      "title",
      "community_id",
      "audience",
      "recipient_id",
      "recipient_label",
      "as_of",
      "anchor_matter_id",
      "matter_ids",
      "section_ids",
      "attachment_paths",
      "basis_hash",
      "reviewed_at",
    ]);
  });

  it("keeps the original review fingerprint and a nonempty distinct set of matters in the contract", () => {
    const hash = "a0".repeat(32);
    const saved = {
      title: "Ausgabestand",
      community_id: COMMUNITY,
      audience: "manager" as const,
      recipient_id: CONTACT,
      recipient_label: "Verwaltung",
      as_of: "2026-12-01",
      anchor_matter_id: MATTER,
      matter_ids: [MATTER],
      section_ids: request.sectionIds,
      attachment_paths: request.attachmentPaths,
      basis_hash: hash,
      reviewed_at: "2026-12-01T10:00:00.000Z",
    };
    expect(outputType.parse(saved)._tag).toBe("Success");
    for (const basis_hash of ["a", `x${hash}`, `${hash}x`, hash.toUpperCase()]) {
      expect(outputType.parse({ ...saved, basis_hash })._tag).toBe("Failure");
    }
    for (const matter_ids of [[], [MATTER, MATTER], [CONTACT]]) {
      expect(outputType.parse({ ...saved, matter_ids })._tag).toBe("Failure");
    }
  });
});
