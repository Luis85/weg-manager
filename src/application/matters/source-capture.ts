import { Context, Effect, Layer, Result, Semaphore, Stream, SubscriptionRef } from "effect";
import { linkedPath } from "../../domain/matters";
import { NoteStore, VaultFiles, type Note, type PickedFile } from "../notes";
import { SourceCaptureRecoveryError } from "./errors";
import { matterRecords } from "./list";
import { withOriginalRetentionPermit } from "./private-content-decision";
import {
  moveSourceOriginal,
  prepareSourceCapture,
  unchangedSourceCopy,
  writeSourceNote,
  type Capture,
  type PreparedSourceCapture,
} from "./sources";

type Copy = { readonly file: PickedFile; readonly path: string };

type Attempt = {
  readonly capture: PreparedSourceCapture;
  readonly copies: readonly Copy[];
  readonly note?: Note;
  readonly moved: ReadonlySet<string>;
  readonly running: boolean;
};

export type SourceCaptureProgress = {
  readonly subject: string;
  readonly text: string;
  readonly originals: readonly string[];
  readonly copied: readonly string[];
  readonly notePath?: string;
  readonly pendingMoves: readonly string[];
  readonly running: boolean;
};

type Attempts = SubscriptionRef.SubscriptionRef<ReadonlyMap<string, Attempt>>;

class SourceCaptureSession extends Context.Service<
  SourceCaptureSession,
  {
    readonly attempts: Attempts;
    readonly claimed: Set<string>;
    readonly lock: Semaphore.Semaphore;
  }
>()("weg-manager/application/SourceCaptureSession") {}

export const sourceCaptureSessionLayer = Layer.effect(
  SourceCaptureSession,
  Effect.gen(function* () {
    return {
      attempts: yield* SubscriptionRef.make<ReadonlyMap<string, Attempt>>(new Map()),
      claimed: new Set<string>(),
      lock: yield* Semaphore.make(1),
    };
  }),
);

const pendingCopies = (copies: readonly Copy[], moved: ReadonlySet<string>) =>
  copies.filter(({ path }) => !moved.has(path));

const progress = (attempt: Attempt | undefined): SourceCaptureProgress | undefined =>
  attempt === undefined
    ? undefined
    : {
        subject: attempt.capture.draft.subject ?? "",
        text: attempt.capture.text,
        originals: attempt.capture.originals.map(({ file }) => file.name),
        copied: attempt.copies.map(({ path }) => path),
        ...(attempt.note === undefined ? {} : { notePath: attempt.note.path }),
        pendingMoves: attempt.capture.move
          ? pendingCopies(attempt.copies, attempt.moved).map(({ file }) => file.name)
          : [],
        running: attempt.running,
      };

/** The submitted capture and its progress in this plugin runtime, if there is one. */
export const sourceCapture = (matterId: string) =>
  SourceCaptureSession.use(({ attempts }) =>
    Effect.map(SubscriptionRef.get(attempts), (all) => progress(all.get(matterId))),
  );

export const sourceCaptureChanges = (matterId: string) =>
  Stream.unwrap(
    SourceCaptureSession.use(({ attempts }) =>
      Effect.succeed(
        Stream.map(SubscriptionRef.changes(attempts), (all) => progress(all.get(matterId))),
      ),
    ),
  );

const save = (attempts: Attempts, id: string, attempt: Attempt) =>
  SubscriptionRef.update(attempts, (previous) => new Map(previous).set(id, attempt));

const forget = (attempts: Attempts, id: string) =>
  SubscriptionRef.update(attempts, (previous) => {
    const updated = new Map(previous);
    updated.delete(id);
    return updated;
  });

const change = (attempts: Attempts, id: string) => (patch: Partial<Attempt>) =>
  SubscriptionRef.update(attempts, (previous) => {
    const current = previous.get(id);
    return current === undefined ? previous : new Map(previous).set(id, { ...current, ...patch });
  });

const fail = (reason: SourceCaptureRecoveryError["reason"]) =>
  Effect.fail(new SourceCaptureRecoveryError({ reason }));

const assertMatter = (id: string, community: string | undefined) =>
  Effect.flatMap(matterRecords.list, ({ records }) => {
    const matter = records.find((item) => item.id === id);
    return community !== undefined && matter?.editable && matter.values.community_id === community
      ? Effect.void
      : fail("scope");
  });

/** Refuses overlap for one matter before queuing writes that can share a filing folder. */
const forMatter = <A, E, R>(id: string, work: (attempts: Attempts) => Effect.Effect<A, E, R>) =>
  SourceCaptureSession.use(({ attempts, claimed, lock }) =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        if (claimed.has(id)) return false;
        claimed.add(id);
        return true;
      }),
      (acquired): Effect.Effect<A, E | SourceCaptureRecoveryError, R> =>
        acquired ? lock.withPermit(work(attempts)) : fail("pending"),
      (acquired) =>
        Effect.sync(() => {
          if (acquired) claimed.delete(id);
        }),
    ),
  );

const stageCopies = (before: Attempt, checkpoint: ReturnType<typeof change>) =>
  Effect.gen(function* () {
    const vault = yield* VaultFiles;
    let copies = before.copies;
    for (const { file, name } of before.capture.originals.slice(copies.length)) {
      yield* Effect.uninterruptible(
        Effect.gen(function* () {
          const path = yield* vault.write(before.capture.folder, name, file.bytes);
          copies = [...copies, { file, path }];
          yield* checkpoint({ copies });
        }),
      );
    }
    return copies;
  });

const stageNote = (
  capture: PreparedSourceCapture,
  copies: readonly Copy[],
  checkpoint: ReturnType<typeof change>,
) =>
  Effect.uninterruptible(
    writeSourceNote(
      capture,
      copies.map(({ path }) => path),
    ).pipe(Effect.tap((note) => checkpoint({ note }))),
  );

const belongsToSource = (note: Note, path: string) =>
  Effect.gen(function* () {
    const raw = note.frontmatter["files"];
    if (!Array.isArray(raw)) return false;
    const vault = yield* VaultFiles;
    const links = raw.filter((value: unknown): value is string => typeof value === "string");
    const targets = yield* Effect.forEach(links.map(linkedPath), (link) =>
      Effect.map(vault.resolve(link, note.path), (resolved) => resolved ?? link),
    );
    return targets.includes(path);
  });

const sameSource = (before: Note, live: Note) =>
  live.frontmatter["schema"] === before.frontmatter["schema"] &&
  live.frontmatter["id"] === before.frontmatter["id"] &&
  live.frontmatter["community_id"] === before.frontmatter["community_id"];

/** Reads the live file, since host metadata can still show links an outside edit removed. */
const checkStoredNote = (note: Note, matterId: string) =>
  Effect.gen(function* () {
    const bytes = yield* VaultFiles.use((vault) => vault.read(note.path));
    if (bytes === undefined) return yield* fail("changed-copy");
    const frontmatter = (yield* NoteStore).backupFrontmatter(bytes);
    const live = { ...note, frontmatter };
    const matters = frontmatter["matter_ids"];
    if (!sameSource(note, live) || !Array.isArray(matters) || !matters.includes(matterId))
      return yield* fail("changed-copy");
    return live;
  });

const stageMoves = (
  before: Attempt,
  matterId: string,
  note: Note,
  copies: readonly Copy[],
  checkpoint: ReturnType<typeof change>,
) =>
  Effect.gen(function* () {
    const remaining = pendingCopies(copies, before.moved);
    if (remaining.length === 0) return;
    let moved = before.moved;
    const results = yield* Effect.forEach(remaining, ({ file, path }) =>
      Effect.result(
        withOriginalRetentionPermit(
          Effect.gen(function* () {
            const current = yield* checkStoredNote(note, matterId);
            if (!(yield* belongsToSource(current, path))) return yield* fail("changed-copy");
            yield* Effect.uninterruptible(
              moveSourceOriginal(file, path).pipe(
                Effect.tap(() => {
                  moved = new Set(moved).add(path);
                  return checkpoint({ moved });
                }),
              ),
            );
          }),
        ),
      ),
    );
    const first = results.find(Result.isFailure);
    if (first !== undefined) return yield* Effect.fail(first.failure);
  });

const continueCapture = (
  before: Attempt,
  matterId: string,
  checkpoint: ReturnType<typeof change>,
) =>
  Effect.gen(function* () {
    if (before.note === undefined) {
      yield* Effect.forEach(before.copies, ({ path, file }) => unchangedSourceCopy(file, path), {
        discard: true,
      });
    }
    const copies = yield* stageCopies(before, checkpoint);
    const note = before.note ?? (yield* stageNote(before.capture, copies, checkpoint));
    if (before.capture.move) yield* stageMoves(before, matterId, note, copies, checkpoint);
    return note;
  });

const run = (attempts: Attempts, id: string, attempt: Attempt) => {
  const checkpoint = change(attempts, id);
  return Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      yield* save(attempts, id, { ...attempt, running: true });
      return yield* restore(continueCapture(attempt, id, checkpoint)).pipe(
        Effect.tap(() => forget(attempts, id)),
        Effect.ensuring(checkpoint({ running: false })),
      );
    }),
  );
};

/** Starts a new capture with the submitted form and bytes frozen for any subsequent resume. */
export const startSourceCapture = (matterId: string, capture: Capture) =>
  forMatter(matterId, (attempts) =>
    Effect.gen(function* () {
      if ((yield* SubscriptionRef.get(attempts)).has(matterId)) return yield* fail("pending");
      if (capture.input.matter_ids.length !== 1 || capture.input.matter_ids[0] !== matterId)
        return yield* fail("scope");
      yield* assertMatter(matterId, capture.input.community_id);
      const prepared = yield* prepareSourceCapture(capture);
      return yield* run(attempts, matterId, {
        capture: prepared,
        copies: [],
        moved: new Set(),
        running: false,
      });
    }),
  );

/** Reuses this submission's note and original copies, writing only outstanding steps. */
export const resumeSourceCapture = (matterId: string) =>
  forMatter(matterId, (attempts) =>
    Effect.gen(function* () {
      const attempt = (yield* SubscriptionRef.get(attempts)).get(matterId);
      if (attempt === undefined) return yield* fail("missing");
      yield* assertMatter(matterId, attempt.capture.draft.community_id);
      return yield* run(attempts, matterId, attempt);
    }),
  );

/** Abandons the in-memory submission while preserving all files already written or left outside. */
export const endSourceCapture = (matterId: string) =>
  forMatter(matterId, (attempts) =>
    Effect.flatMap(SubscriptionRef.get(attempts), (all) =>
      all.has(matterId) ? forget(attempts, matterId) : fail("missing"),
    ),
  );
