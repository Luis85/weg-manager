import { computed, onScopeDispose, shallowRef } from "vue";
import {
  clearSetupDraft,
  confirmSetup,
  proposeSetupCommunity,
  rememberSetupDraft,
  reviewSetup,
  setupCreated,
  setupCreatedChanges,
  setupDraft,
  setupDraftChanges,
  type SetupDraft,
  type SetupReview,
  type SetupRow,
} from "../../application/communities";
import type { UserMessage } from "../../application/shell";
import type { CommunityInput, CommunityKey } from "../../domain/communities";
import { useCommand, useNavigate, useQuery, useStream } from "../shell";

type Submit = "more" | "review" | "save";
const adjustable = ["short_code", "color", "unit_label"] as const;
type Overrides = NonNullable<SetupDraft["overrides"]>;
const empty = (): CommunityInput => ({
  name: "",
  kind: "",
  short_code: "",
  color: "",
  unit_label: "",
});
const entry = (rows: readonly SetupRow[] = [], input = empty()): SetupDraft => ({
  step: "entry",
  rows,
  input,
});
const reviewing = (review: SetupReview): SetupDraft => ({
  step: "review",
  rows: review.rows,
  input: empty(),
  review,
});
export const emptySetupInput = (input: Pick<CommunityInput, "name" | "kind">) =>
  input.name.trim() === "" && input.kind.trim() === "";

const editor = (draft: SetupDraft, row: SetupRow): SetupDraft => ({
  ...draft,
  editing: row.key,
  input: row.input,
  entryInput: draft.input,
});
const rowsWithEdit = (current: SetupDraft, input: CommunityInput) =>
  current.rows.map((row) => (row.key === current.editing ? { ...row, input } : row));
const keepOverrides = (
  suggested: CommunityInput,
  input: CommunityInput,
  overrides: Overrides[number],
) => {
  const next = { ...suggested };
  for (const key of overrides) next[key] = input[key];
  return next;
};

export const useSetupDraft = () => {
  const saved = useStream(setupDraft, setupDraftChanges);
  const created = useStream(setupCreated, setupCreatedChanges);
  const draft = shallowRef<SetupDraft>(saved.value ?? entry());
  const overrides = shallowRef<Overrides>(saved.value?.overrides ?? {});
  const notice = shallowRef<UserMessage>();
  const invalidField = shallowRef<CommunityKey>();
  const remember = useCommand(rememberSetupDraft);
  const clear = useCommand(clearSetupDraft);
  const propose = useQuery(proposeSetupCommunity);
  const review = useQuery(reviewSetup);
  const create = useCommand(confirmSetup);
  const navigate = useNavigate();
  const pending = computed(
    () => propose.pending.value || review.pending.value || create.pending.value,
  );
  const editing = computed(() => draft.value.editing !== undefined);
  const reviewingRows = computed(() => draft.value.step === "review" && !editing.value);
  const createdKeys = computed(() => new Set(created.value.map(({ key }) => key)));
  const remaining = computed(() =>
    draft.value.rows.filter(({ key }) => !createdKeys.value.has(key)),
  );
  let mounted = true;
  let persisting: Promise<unknown> = Promise.resolve();
  onScopeDispose(() => {
    mounted = false;
  });

  // Commands survive closing the tab. Serialise changes so the opened tab sees the latest input.
  const update = (next: SetupDraft) => {
    const snapshot = { ...next, overrides: overrides.value };
    draft.value = snapshot;
    persisting = persisting.then(() => remember.run(snapshot));
  };
  const markOverrides = (current: SetupDraft, input: CommunityInput) => {
    const previous = current.rows.find(({ key }) => key === current.editing);
    if (previous === undefined) return;
    const kept = overrides.value[previous.key] ?? [];
    const adjusted = adjustable.filter(
      (field) => kept.includes(field) || input[field] !== previous.input[field],
    );
    overrides.value = { ...overrides.value, [previous.key]: adjusted };
  };
  const edit = (row: SetupRow) => update(editor(draft.value, row));
  const changeInput = (input: CommunityInput) => update({ ...draft.value, input });
  const back = () => {
    const current = draft.value;
    if (pending.value) return;
    invalidField.value = undefined;
    if (
      current.step === "review" &&
      current.editing !== undefined &&
      current.review !== undefined
    ) {
      update(reviewing(current.review));
      return;
    }
    update(entry(current.rows, current.entryInput ?? current.input));
  };
  const returnToEntry = () => {
    if (pending.value) return;
    const current = draft.value;
    invalidField.value = undefined;
    markOverrides(current, current.input);
    update(entry(rowsWithEdit(current, current.input), current.entryInput));
  };

  const openReview = async (rows: readonly SetupRow[]) => {
    const result = await review.run(rows);
    if (result._tag === "failure") notice.value = result.message;
    if (result._tag !== "success") return;
    const snapshot = reviewing(result.value);
    const issue = result.value.issues[0];
    const row = result.value.rows.find(({ key }) => key === issue?.key);
    invalidField.value = issue?.issue.key;
    update(row === undefined ? snapshot : editor(snapshot, row));
  };

  const add = async (input: CommunityInput, action: Submit) => {
    const rows = draft.value.rows;
    if (action === "review" && emptySetupInput(input)) return openReview(rows);
    const proposed = await propose.run(input, rows);
    if (proposed._tag === "failure") notice.value = proposed.message;
    if (proposed._tag !== "success") return;
    const key = Math.max(0, ...rows.map((row) => row.key)) + 1;
    const next = [...rows, { key, input: proposed.value }];
    update(entry(next));
    if (action === "review") await openReview(next);
  };

  const saveEntryEdit = async (current: SetupDraft, input: CommunityInput, key: number) => {
    const others = current.rows.filter((row) => row.key !== key);
    const proposed = await propose.run(input, others);
    if (proposed._tag === "failure") notice.value = proposed.message;
    if (proposed._tag !== "success") return;
    const details = keepOverrides(proposed.value, input, overrides.value[key] ?? []);
    update(entry(rowsWithEdit(current, details), current.entryInput));
  };

  const saveEdit = async (input: CommunityInput, key: number) => {
    const current = draft.value;
    if (current.step === "entry") return saveEntryEdit(current, input, key);
    markOverrides(current, input);
    await openReview(rowsWithEdit(current, input));
  };

  const submit = async (input: CommunityInput, action: Submit) => {
    if (pending.value) return;
    notice.value = undefined;
    invalidField.value = undefined;
    const key = draft.value.editing;
    if (key !== undefined) await saveEdit(input, key);
    else await add(input, action);
  };
  const remove = (row: SetupRow) => {
    if (pending.value || createdKeys.value.has(row.key)) return;
    const kept = { ...overrides.value };
    delete kept[row.key];
    overrides.value = kept;
    update(
      entry(
        draft.value.rows.filter(({ key }) => key !== row.key),
        draft.value.input,
      ),
    );
  };
  const confirm = async () => {
    const snapshot = draft.value.review;
    if (snapshot === undefined || pending.value || snapshot.issues.length > 0) return;
    notice.value = undefined;
    const result = await create.run(snapshot);
    if (result._tag === "success") {
      await persisting;
      await clear.run();
      if (mounted) navigate({ name: "overview" });
    } else if (mounted && result._tag === "failure") {
      notice.value = result.message;
      await openReview(draft.value.rows);
    }
  };

  return {
    draft,
    created,
    createdKeys,
    remaining,
    editing,
    reviewingRows,
    pending,
    creating: create.pending,
    notice,
    invalidField,
    changeInput,
    edit,
    remove,
    submit,
    back,
    returnToEntry,
    confirm,
  };
};
