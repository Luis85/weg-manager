import { Layer } from "effect";
import { parse as parseYaml } from "yaml";
import { originalRetentionWritesLayer } from "../../../src/application/matters/private-content-decision";
import { sourceCaptureSessionLayer } from "../../../src/application/matters/source-capture";
import { communityType } from "../../../src/domain/communities";
import { contactType } from "../../../src/domain/contacts";
import { matterType, offerType, sourceType, todoType } from "../../../src/domain/matters";
import { decisionCardType } from "../../../src/domain/week";
import {
  memoryLocalFiles,
  memoryVaultFiles,
  sequentialIdGenerator,
} from "../../../src/infrastructure/memory/notes";
import { memoryToday } from "../../../src/infrastructure/memory/shell";
import { communityId, communityNote } from "../communities/fixture";
import { contactId, contactNote } from "../contacts/fixture";
import { indexFixture } from "../notes/index-fixture";

export { indexed, ready, stored } from "../notes/record-fixture";
export { communityId, communityNote } from "../communities/fixture";
export { contactId, contactNote } from "../contacts/fixture";

/** The id of the `n`-th record `sequentialIdGenerator` makes, as a matter id. */
export const matterId = (n: number) =>
  `matter-00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export const FOLDER = "WEG Manager/Vorgänge";

/** Community 101 (AW) and contact 201 (the manager), as every matter fixture has them. */
export const AW = communityId(101);
export const MANAGER = contactId(201);

/** A valid matter note's frontmatter with number `n`; `extra` overrides any key. */
export const matterNote = (n: number, extra: Record<string, unknown> = {}) => ({
  schema: "weg-manager.matter/v1",
  id: matterId(n),
  number: n,
  community_id: AW,
  kind: "manager_promise",
  topic: "Beleuchtung",
  outcome: `Ergebnis ${n}`,
  responsible_id: MANAGER,
  status: "open",
  source: "Mail",
  next_step: "Nachfragen.",
  ...extra,
});

export const TODO_FOLDER = "WEG Manager/To-dos";

/** A valid to-do note's frontmatter titled `title`; `extra` overrides any key. */
export const todoNote = (n: number, title: string, extra: Record<string, unknown> = {}) => ({
  schema: "weg-manager.todo/v1",
  id: `todo-00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`,
  title,
  community_id: AW,
  responsible: "board",
  status: "open",
  ...extra,
});

/**
 * The matters module over the note index (communities, contacts, matters), the in-memory
 * `NoteStore` and a sequential id generator, with community 101 and contact 201 in the vault.
 */
export const mattersFixture = () => {
  const index = indexFixture({
    parseYaml,
    types: [
      communityType,
      contactType,
      matterType,
      todoType,
      sourceType,
      offerType,
      decisionCardType,
    ],
  });
  index.memory.seed(
    "WEG Manager/Gemeinschaften/Ahornweg.md",
    communityNote(101, { name: "Ahornweg", short_code: "AW" }),
  );
  index.memory.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, { name: "Verwaltung", kind: "company", roles: [`${AW}:manager`] }),
  );
  const ids = sequentialIdGenerator();
  const today = memoryToday("2026-11-26");
  const files = memoryVaultFiles(index.memory.bytes);
  const local = memoryLocalFiles();
  return {
    ...index,
    files,
    local,
    layer: Layer.mergeAll(
      index.layer,
      ids.layer,
      today.layer,
      files.layer,
      local.layer,
      sourceCaptureSessionLayer,
      originalRetentionWritesLayer,
    ),
  };
};
