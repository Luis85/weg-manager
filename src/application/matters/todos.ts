import { Effect, Result } from "effect";
import {
  todoType,
  todoValues,
  validateTodo,
  type TodoFieldIssue,
  type TodoFields,
  type TodoInput,
  type TodoValues,
} from "../../domain/matters";
import {
  editedValues,
  formInput,
  type FormDraft,
  type Frontmatter,
  type MissingReference,
  type RecordIssue,
} from "../../domain/notes";
import { defineRecords, NoteWriteRefusedError, type RecordRow } from "../notes";
import { InvalidTodoError } from "./errors";
import { matterCommunities } from "./list";

/** An issue of a to-do field: the codec's, the rules', or a missing community or matter. */
export type TodoIssue =
  | TodoFieldIssue
  | (MissingReference & { readonly key: "community_id" | "matter_id" | "decision_card_id" });

/** An issue of a to-do note: of the note as a whole, or of one field (by key). */
export type TodoNoteIssue = RecordIssue | TodoIssue;

/** One to-do note as the screen shows it. */
export type Todo = RecordRow<TodoFields, TodoIssue>;

/** By the next date, earliest first; one without a date last, then by title. */
const byDate = (a: Todo, b: Todo): number => {
  const next = (todo: Todo) =>
    (todo.values.status === "waiting" ? todo.values.follow_up_on : todo.values.due_on) ?? "9999";
  return (
    next(a).localeCompare(next(b)) ||
    (a.values.title ?? "").localeCompare(b.values.title ?? "", "de")
  );
};

/**
 * The to-do records (ADR 0007, PBI-10): named and filed by their title, `To-do` when the title
 * leaves no usable file name, earliest date first. To-dos are never deleted; a dropped one stays.
 */
const todoRecords = defineRecords({
  type: todoType,
  title: "title",
  fallbackName: () => "To-do",
  log: "todos",
  issue: (issue): TodoIssue => issue as TodoIssue,
  between: (todos) => todos.toSorted(byDate),
});

/** The to-dos now, for `useStream`. Never suspends. */
export const todoList = todoRecords.list;

/** The to-dos: the current list first, then each change. */
export const todoListChanges = todoRecords.changes;

/** The values to save, or the issues why not. */
const checked = (input: TodoInput, draft: FormDraft<TodoFields> = todoValues(input)) =>
  Effect.gen(function* () {
    const issues = validateTodo(input, { matterCommunities: yield* matterCommunities });
    if (issues.length > 0) return yield* Effect.fail(new InvalidTodoError({ issues }));
    const values = todoType.parse(draft);
    return Result.isSuccess(values)
      ? values.success
      : yield* Effect.die(new Error("validateTodo passed values the to-do type rejects."));
  });

/**
 * Creates a to-do (PBI-10): the rules, then a note named by its title in `<rootFolder>/To-dos/`.
 * It never writes the matter it belongs to: doing a step fulfils no one's promise (criterion 3).
 */
export const createTodo = (input: TodoInput) =>
  Effect.flatMap(checked(input), (values: TodoValues) => todoRecords.create(values));

/** The week module supplies validated values for an internally prepared to-do. */
export const createFollowUpTodo = (values: TodoValues) => todoRecords.create(values);

const guardFollowUpScope = (loaded: TodoInput) => (current: Frontmatter) =>
  current["community_id"] === loaded.community_id &&
  (current["matter_id"] ?? "") === loaded.matter_id
    ? Result.succeed(undefined)
    : Result.fail(new NoteWriteRefusedError({ reason: "identity" }));

/** Saves the form of `todo` (as it was loaded) with `input`, per field as the record kit merges. */
export const updateTodo = (todo: Todo, input: TodoInput) =>
  Effect.gen(function* () {
    const loaded = formInput(todoType, todo.frontmatter);
    const form = { ...loaded, ...input };
    form.decision_card_id = loaded.decision_card_id;
    form.decision_confirmed_at = loaded.decision_confirmed_at;
    form.decision_choice = loaded.decision_choice;
    form.decision_revision = loaded.decision_revision;
    form.decision_context = loaded.decision_context;
    const generated = loaded.decision_card_id !== "";
    if (generated) {
      form.community_id = loaded.community_id;
      form.matter_id = loaded.matter_id;
    }
    const edited = editedValues(todoType, form, todoValues(form), todo.frontmatter);
    const values = yield* checked(form, edited);
    const options = generated
      ? { guard: guardFollowUpScope(loaded), recentlyWrittenPath: undefined }
      : undefined;
    return yield* todoRecords.update(todo, values, options);
  });

/** Marks `todo` done in one step; its matter stays as it is (PBI-10 criterion 3). */
export const completeTodo = (todo: Todo) =>
  Effect.gen(function* () {
    const draft = { ...todo.values, status: "done" as const };
    const values = todoType.parse(draft);
    if (Result.isFailure(values)) {
      const issues = todoType.check(draft).map((issue) => issue as TodoFieldIssue);
      return yield* Effect.fail(new InvalidTodoError({ issues }));
    }
    return yield* todoRecords.update(todo, values.success);
  });
