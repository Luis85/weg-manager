import { Effect } from "effect";
import { UNKNOWN_SOURCE, matterType, sourceType, type MatterStatus } from "../../domain/matters";
import type { EditableRecord } from "../../domain/notes";
import type { OutputAudience, OutputSection } from "../../domain/outbox";
import { reviewedSourceText } from "../matters";
import { noteSnapshot, readCurrentNote, type NoteSnapshot } from "../notes";
import type { OutputCatalog } from "./i18n/output";
import { requireLive } from "./live-records";

type Matter = EditableRecord<typeof matterType.fields>;
type Sources = NoteSnapshot<typeof sourceType.fields>;
type MatterIndex = NoteSnapshot<typeof matterType.fields>;
type Labels = OutputCatalog["labels"];

const matterLabel = ({ values }: Matter) => values.outcome ?? "";

const confirmedDue = ({ due_checked, due_source, due_on }: Matter["values"]) =>
  due_checked === "confirmed" && due_source !== undefined && due_source !== UNKNOWN_SOURCE
    ? due_on
    : undefined;

export const factualSections = (
  matter: Matter,
  labels: Labels,
  statuses: Readonly<Record<MatterStatus, string>>,
) => {
  const { status, next_step } = matter.values;
  const parts = [
    {
      key: "status",
      label: labels.status,
      text: status === undefined ? undefined : statuses[status],
    },
    { key: "due", label: labels.due, text: confirmedDue(matter.values) },
    { key: "next-step", label: labels.nextStep, text: next_step },
  ];
  return parts.flatMap(({ key, label, text }): OutputSection[] =>
    text === undefined
      ? []
      : [{ id: `${matter.id}/${key}`, label: `${matterLabel(matter)} · ${label}`, text }],
  );
};

type SourceContext = {
  readonly communityId: string;
  readonly audience: OutputAudience;
  readonly selected: ReadonlyMap<string, string>;
  readonly matterIndex: MatterIndex;
  readonly labels: Labels;
};

const sourceInScope = (source: EditableRecord<typeof sourceType.fields>, context: SourceContext) =>
  Effect.gen(function* () {
    if (source.values.community_id !== context.communityId) return false;
    const ids = source.values.matter_ids ?? [];
    if (!ids.some((id) => context.selected.has(id))) return false;
    if (source.issues.some(({ key }) => key === "matter_ids")) return false;
    const communities = yield* Effect.forEach(ids, (id) =>
      requireLive(matterType, context.matterIndex, id).pipe(
        Effect.map(({ values }) => values.community_id),
        Effect.catch(() => Effect.succeed(undefined)),
      ),
    );
    return communities.every((id) => id === context.communityId);
  });

const sourceFrom = (row: Sources["notes"][number]) =>
  readCurrentNote(row.path).pipe(
    Effect.map((note) => {
      const source = sourceType.decode(note);
      return source.kind === "editable" && source.id === row.id
        ? { ...source, body: note.body }
        : undefined;
    }),
    Effect.catch(() => Effect.succeed(undefined)),
  );

const sourceSectionsFor = (row: Sources["notes"][number], context: SourceContext) =>
  Effect.gen(function* () {
    const source = yield* sourceFrom(row);
    if (source === undefined || !(yield* sourceInScope(source, context))) return [];
    const reviewed = yield* reviewedSourceText(source);
    if (reviewed === undefined) return [];
    if (reviewed.classification === "assessment" && context.audience.kind !== "deputy") return [];
    const category =
      reviewed.classification === "assessment"
        ? context.labels.assessment
        : context.labels.sourceText;
    const matches = (source.values.matter_ids ?? []).flatMap(
      (id) => context.selected.get(id) ?? [],
    );
    const label = `${category} · ${matches.join(", ")}`;
    return source.body
      .replace(/\r\n?/g, "\n")
      .split(/\n[^\S\n]*\n+/)
      .flatMap((paragraph, index): OutputSection[] => {
        const text = paragraph.trim();
        return text === ""
          ? []
          : [{ id: `${source.id}/${index}`, label, text, proof: reviewed.proof }];
      });
  });

export const sourceSections = (
  communityId: string,
  audience: OutputAudience,
  matters: readonly Matter[],
  matterIndex: MatterIndex,
  labels: Labels,
) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(sourceType);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    const selected = new Map(matters.map((matter) => [matter.id, matterLabel(matter)]));
    const candidates = index.notes.filter(
      (row) => row.kind === "editable" && row.values.matter_ids?.some((id) => selected.has(id)),
    );
    const sections = yield* Effect.forEach(
      candidates,
      (row) => sourceSectionsFor(row, { communityId, audience, selected, matterIndex, labels }),
      { concurrency: 4 },
    );
    return sections.flat();
  });
