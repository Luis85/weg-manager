import { Context, Effect, Layer, Semaphore } from "effect";
import {
  recordFileName,
  type Frontmatter,
  type NoteFields,
  type NoteType,
  type PartialValues,
  type RecordValues,
} from "../../domain/notes";
import {
  NoteStore,
  newRecordFrontmatter,
  noteSnapshot,
  readCurrentNote,
  recordFolder,
  sha256,
} from "../notes";
import { SettingsService } from "../shell";
import { invalidLedger } from "./error";

type Ref = {
  readonly path: string;
  readonly id: string;
  readonly type: string;
  readonly community: string;
};
type Pending = Map<string, Ref>;
class LedgerWrites extends Context.Service<
  LedgerWrites,
  { readonly lock: Semaphore.Semaphore; readonly pending: Pending }
>()("weg-manager/application/LedgerWrites") {}
export const ledgerWritesLayer = Layer.effect(
  LedgerWrites,
  Effect.map(Semaphore.make(1), (lock) => ({ lock, pending: new Map<string, Ref>() })),
);
export const withLedger = <A, E, R>(action: (pending: Pending) => Effect.Effect<A, E, R>) =>
  LedgerWrites.use(({ lock, pending }) => lock.withPermit(action(pending)));

const utf8 = new TextEncoder();
export const digest = (data: unknown) => sha256(utf8.encode(JSON.stringify(data)));
export type LiveRecord<F extends NoteFields> = {
  id: string;
  path: string;
  values: PartialValues<F>;
  frontmatter: Frontmatter;
  body: string;
  basis: string;
  valid: boolean;
  identified: boolean;
};

const liveRow = <F extends NoteFields>(
  type: NoteType<F>,
  ref: { path: string; valid: boolean; id: string | undefined },
  key: string,
  community: string,
) =>
  Effect.gen(function* () {
    const note = yield* readCurrentNote(ref.path).pipe(
      Effect.catchTag("NoteNotFoundError", () => Effect.succeed(undefined)),
    );
    if (note?.frontmatter[key] !== community) return undefined;
    const row = type.decode(note);
    if (row.kind === "not-this-type") return undefined;
    const identified = ref.valid && row.kind === "editable" && ref.id === row.id;
    const basis = yield* digest([note.frontmatter, note.body]);
    return {
      id: row.id ?? row.path,
      path: row.path,
      frontmatter: row.frontmatter,
      values: row.values,
      body: note.body,
      basis,
      valid: identified && row.issues.length === 0,
      identified,
    } satisfies LiveRecord<F>;
  });

const uniqueRecords = <F extends NoteFields>(rows: readonly LiveRecord<F>[]) => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { id } of rows) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return rows.map((row) =>
    duplicates.has(row.id) ? { ...row, identified: false, valid: false } : row,
  );
};

/** Include locally written files immediately and retire their paths as the index catches up. */
export const scopedRecords = <F extends NoteFields>(
  type: NoteType<F>,
  pending: Pending,
  key: string,
  community: string,
) =>
  Effect.gen(function* () {
    const index = yield* noteSnapshot(type);
    if (index.failure !== undefined) return yield* Effect.fail(index.failure);
    if (!index.ready) return yield* Effect.fail(invalidLedger("scope"));
    const refs = index.notes
      .filter((row) => row.frontmatter[key] === community)
      .map((row) => ({
        path: row.path,
        id: row.id,
        valid: row.kind === "editable",
      }));
    for (const ref of pending.values()) {
      if (ref.type !== type.type || ref.community !== community) continue;
      if (index.byId.has(ref.id)) pending.delete(ref.id);
      else refs.push({ path: ref.path, id: ref.id, valid: true });
    }
    const rows = yield* Effect.forEach(refs, (ref) => liveRow(type, ref, key, community), {
      concurrency: 4,
    });
    return uniqueRecords(rows.filter((row) => row !== undefined));
  });

export const saveNew = <F extends NoteFields>(
  pending: Pending,
  type: NoteType<F>,
  values: RecordValues<F>,
  name: string,
  community: string,
) =>
  Effect.gen(function* () {
    const { rootFolder } = yield* SettingsService.use((settings) => settings.current);
    const frontmatter = yield* newRecordFrontmatter(type, values);
    const note = yield* NoteStore.use((store) =>
      store.create({
        folder: recordFolder(rootFolder, type),
        name: recordFileName(name, type.type),
        frontmatter,
      }),
    );
    const id = frontmatter["id"];
    if (typeof id === "string")
      pending.set(id, { id, path: note.path, type: type.type, community });
    return note;
  }).pipe(Effect.uninterruptible);
