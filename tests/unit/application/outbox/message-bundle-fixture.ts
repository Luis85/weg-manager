import { assert } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { rebuildNoteIndex, VaultFiles } from "../../../../src/application/notes";
import {
  createMessageBundle,
  messageBundleList,
  previewMessageBundle,
} from "../../../../src/application/outbox";
import { testAdapters } from "../../../support/adapters";
import { originalClassificationHistory } from "../../../support/matters/classification";
import {
  AW,
  FOLDER,
  MANAGER,
  communityId,
  communityNote,
  contactId,
  contactNote,
  matterId,
  matterNote,
  ready,
} from "../../../support/matters/fixture";

export const COMMUNITY = "WEG Manager/Gemeinschaften/A.md";
export const ENGLISH_CLOSING = "Kind regards";
export const RELATED = "WEG Manager/Quellen/AW/Angebot.pdf";
export const OTHER_SCOPE = "WEG Manager/Quellen/TG/Plan.pdf";
const INTERNAL = "WEG Manager/Datensatz.md";
export const OTHER_MATTER = "WEG Manager/Quellen/AW/Notiz.png";
export const ORDERED = "Bitte um Rückmeldung zum ersten Vorgang.\n\nBitte um das zweite Angebot.";
export const TG = communityId(102);
const OTHER_RECIPIENT = contactId(202);
const WHEN = "2026-11-29T12:00:00.000Z";
export const SOURCE_PATH = "WEG Manager/Quellen/Angebot.md";
export const draftId = (n: number) =>
  `message-draft-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const decisionId = (n: number) =>
  `decision-card-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const draftPath = (n: number) =>
  "WEG Manager/Nachrichtenentwürfe/Entwurf " + String(n) + ".md";
export const decisionPath = (n: number) =>
  "WEG Manager/Entscheidungskarten/Karte " + String(n) + ".md";

const source = (n: number, community_id: string, matter: number, links: readonly string[]) => ({
  schema: "weg-manager.source/v1",
  id: "source-00000000-0000-4000-8000-00000000000" + String(n),
  subject: "Quelle " + String(n),
  kind: "document",
  origin: "Ablage",
  community_id,
  matter_ids: [matterId(matter)],
  files: links,
});

type FixtureOptions = {
  readonly reviewedOriginal?: boolean;
  readonly extraOriginal?: boolean;
  readonly reviewedExtraOriginal?: boolean;
  readonly additionalSourceMatter?: number;
  readonly alias?: "private" | "reviewed" | "malformed" | "invalid-identity";
};

const seedAlias = (
  notes: ReturnType<typeof testAdapters>["notes"],
  kind: NonNullable<FixtureOptions["alias"]>,
) => {
  const alias = source(4, AW, 8, ["[[Angebot.pdf|Unterlage]]"]);
  const frontmatter =
    kind === "private" || kind === "reviewed"
      ? {
          ...alias,
          classification_history: originalClassificationHistory(
            alias,
            RELATED,
            undefined,
            kind === "private" ? "private" : "information",
          ),
        }
      : {
          ...alias,
          ...(kind === "invalid-identity" ? { id: "invalid" } : {}),
          files: "[[Angebot.pdf|Unterlage]]",
        };
  notes.seed("WEG Manager/Quellen/Zweite Quelle.md", frontmatter);
};

const seedBundleSources = (
  notes: ReturnType<typeof testAdapters>["notes"],
  options: FixtureOptions,
) => {
  const links = ["[[Angebot.pdf]]", "[[Fehlt.pdf]]", "[[Plan.pdf]]", "[[" + INTERNAL + "]]"];
  if (options.extraOriginal === true) links.push(`[[${OTHER_MATTER}]]`);
  const original = source(1, AW, 5, links);
  if (options.additionalSourceMatter !== undefined) {
    original.matter_ids.push(matterId(options.additionalSourceMatter));
  }
  const originalHistory = [
    ...(options.reviewedOriginal === true ? originalClassificationHistory(original, RELATED) : []),
    ...(options.reviewedExtraOriginal === true
      ? originalClassificationHistory(original, OTHER_MATTER)
      : []),
  ];
  notes.seed(
    SOURCE_PATH,
    originalHistory.length === 0
      ? original
      : { ...original, classification_history: originalHistory },
  );
  notes.seed("WEG Manager/Quellen/Garage.md", source(2, TG, 7, ["[[" + OTHER_SCOPE + "]]"]));
  const extra = source(3, AW, 8, ["[[" + OTHER_MATTER + "]]"]);
  notes.seed(
    "WEG Manager/Quellen/Anderes.md",
    options.reviewedExtraOriginal === true
      ? { ...extra, classification_history: originalClassificationHistory(extra, OTHER_MATTER) }
      : extra,
  );
  if (options.alias !== undefined) seedAlias(notes, options.alias);
};

export const fixture = (options: FixtureOptions = {}) => {
  const { adapters, clipboard, notes, files } = testAdapters();
  notes.seed(
    COMMUNITY,
    communityNote(101, {
      board_name: "Beirat",
      board_role: "Vorsitz",
      closing_de: "Mit freundlichen Grüßen",
      closing_en: ENGLISH_CLOSING,
    }),
  );
  notes.seed(
    "WEG Manager/Gemeinschaften/B.md",
    communityNote(102, { name: "Garage", short_code: "TG", color: "blue" }),
  );
  notes.seed(
    "WEG Manager/Kontakte/Verwaltung.md",
    contactNote(201, AW, {
      roles: [AW + ":manager", TG + ":manager"],
      language: "de+en",
    }),
  );
  notes.seed("WEG Manager/Kontakte/Mitglied.md", contactNote(202, AW));
  for (const n of [5, 6, 7, 8, 9]) {
    const community_id = n === 7 ? TG : AW;
    const recipient = n === 8 ? OTHER_RECIPIENT : MANAGER;
    notes.seed(FOLDER + "/Vorgang " + String(n) + ".md", matterNote(n, { community_id }));
    notes.seed(decisionPath(n), {
      schema: "weg-manager.decision-card/v1",
      id: decisionId(n),
      community_id,
      matter_ids: [matterId(n)],
      title: "Bestätigung " + String(n),
      status: n === 9 ? "open" : "decided",
      choice: "option_1",
      option_1_label: "Nachfragen",
      option_1_consequences: "Information kommt hinzu.",
      decided_at: WHEN,
    });
    const body =
      n === 5 ? "Bitte um Rückmeldung zum ersten Vorgang." : "Bitte um das zweite Angebot.";
    notes.seed(
      draftPath(n),
      {
        schema: "weg-manager.message-draft/v1",
        id: draftId(n),
        title: "Entwurf " + String(n),
        community_id,
        recipient_ids: [recipient],
        decision_card_id: decisionId(n),
        decision_choice: "option_1",
        decision_confirmed_at: WHEN,
        matter_ids: [matterId(n)],
      },
      body,
    );
  }
  seedBundleSources(notes, options);
  for (const path of [RELATED, OTHER_SCOPE, OTHER_MATTER, INTERNAL]) files.seed(path);
  let beforeFileRead: ((path: string) => void) | undefined;
  const vaultFiles = Layer.effect(
    VaultFiles,
    Effect.map(VaultFiles, (store) =>
      VaultFiles.of({
        ...store,
        read: (path) =>
          Effect.suspend(() => {
            beforeFileRead?.(path);
            return store.read(path);
          }),
      }),
    ),
  ).pipe(Layer.provide(files.layer));
  return {
    layer: appServicesLayer(
      { ...adapters, vaultFiles },
      { language: "de", developmentMode: false },
    ),
    clipboard,
    files,
    notes,
    observeFileReads: (observe: (path: string) => void) => {
      beforeFileRead = observe;
    },
  };
};

export const request = {
  communityId: AW,
  recipientId: MANAGER,
  occasion: "Unterlagen zur Prüfung",
  draftIds: [draftId(5), draftId(6)],
  language: "en",
} as const;

export const savedFixture = Effect.gen(function* () {
  yield* ready;
  const preview = yield* previewMessageBundle(request);
  const note = yield* createMessageBundle(preview, [RELATED]);
  yield* rebuildNoteIndex;
  const bundle = (yield* messageBundleList).records[0];
  assert.isDefined(bundle);
  return { preview, note, bundle };
});
