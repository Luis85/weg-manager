import { useForm } from "@tanstack/vue-form";
import { computed, onScopeDispose, shallowRef, watch } from "vue";
import type { AppError } from "../../application/errors";
import {
  canMove,
  describeSourceIssue,
  endSourceCapture,
  plannedPaths,
  resumeSourceCapture,
  sourceList,
  sourceListChanges,
  startSourceCapture,
  type Capture,
  type Matter,
  type SourceCaptureProgress,
} from "../../application/matters";
import type { Note, PickedFile } from "../../application/notes";
import type { UserMessage } from "../../application/shell";
import {
  SOURCE_KINDS,
  validateSource,
  type SourceInput,
  type SourceKind,
} from "../../domain/matters";
import { useCommand, useMessages, useQuery, useStream } from "../shell";
import { whenWritten } from "./use-history";

/** What the capture form holds besides the files. */
type Values = {
  subject: string;
  kind: SourceKind;
  received_on: string;
  origin: string;
  message_ref: string;
  link: string;
  text: string;
  move: boolean;
};
type Field = "subject" | "kind" | "received_on" | "origin" | "message_ref" | "link";
type CaptureAction =
  { readonly kind: "start"; readonly capture: Capture } | { readonly kind: "resume" | "end" };

/** Reads the files the user picked: name, content and the `File` itself for a move. */
const readPicked = (files: FileList | null): Promise<PickedFile[] | undefined> =>
  Promise.all(
    [...(files ?? [])].map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      handle: file,
    })),
  ).catch(() => undefined);

/**
 * The capture of a source for `matter` (PBI-11): TanStack Form whose validators call
 * `validateSource`; the picked files, whether they can be moved, and the vault paths they will
 * get, read again whenever subject, kind, day or files change. `done` runs once it is written.
 */
export const useSourceForm = (
  matter: () => Matter,
  today: string,
  recovery: () => SourceCaptureProgress | undefined,
  done: () => void,
) => {
  const catalog = useMessages();
  const t = catalog.matters.sources;
  const command = useCommand<[id: string, action: CaptureAction], Note | void, AppError>(
    (id, action) => {
      if (action.kind === "start") return startSourceCapture(id, action.capture);
      return action.kind === "resume" ? resumeSourceCapture(id) : endSourceCapture(id);
    },
  );
  const write = async (action: CaptureAction) => {
    const id = matter().id;
    if (id === undefined || command.pending.value) return;
    whenWritten(done)(await command.run(id, action));
  };
  const recover = (kind: "resume" | "end") => {
    if (recovery()?.running === false) void write({ kind });
  };
  const files = shallowRef<PickedFile[]>([]);
  const selecting = shallowRef(false);
  const fileNotice = shallowRef<UserMessage>();
  const message = computed(() => fileNotice.value ?? command.message.value);
  const blocked = computed(
    () => command.pending.value || selecting.value || fileNotice.value !== undefined,
  );
  let selection = 0;
  onScopeDispose(() => {
    selection += 1;
  });
  const movable = useQuery(canMove);
  const targets = useQuery(plannedPaths);
  const input = (values: Values): SourceInput => ({
    subject: values.subject,
    kind: values.kind,
    community_id: matter().values.community_id ?? "",
    matter_ids: matter().id === undefined ? [] : [matter().id ?? ""],
    received_on: values.received_on,
    origin: values.origin,
    message_ref: values.message_ref,
    link: values.link,
    files: [],
  });
  const defaults: Values = {
    subject: "",
    kind: "mail",
    received_on: today,
    origin: "",
    message_ref: "",
    link: "",
    text: "",
    move: false,
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: async ({ value }) => {
      if (blocked.value || recovery() !== undefined) return;
      await write({
        kind: "start",
        capture: {
          input: input(value),
          text: value.text,
          files: files.value,
          move: value.move && movable.value.value === true,
        },
      });
    },
  });
  const filing = form.useSelector((state) => ({
    community_id: matter().values.community_id ?? "",
    kind: state.values.kind,
    subject: state.values.subject,
    received_on: state.values.received_on,
  }));
  watch(
    [() => filing.value.kind, () => filing.value.subject, () => filing.value.received_on, files],
    () => void targets.run(filing.value, files.value),
    { immediate: true },
  );
  const pick = async (list: FileList | null) => {
    if (command.pending.value) return;
    const revision = ++selection;
    selecting.value = true;
    fileNotice.value = undefined;
    files.value = [];
    form.setFieldValue("move", false);
    const picked = await readPicked(list);
    if (revision !== selection) return;
    if (picked === undefined) {
      selecting.value = false;
      fileNotice.value = { severity: "warning", ...t.form.fileReadError };
      return;
    }
    if (picked.length > 0) await movable.run(picked);
    if (revision !== selection) return;
    files.value = picked;
    selecting.value = false;
  };
  const issueOf =
    (key: Field) =>
    ({ value }: { value: string }) => {
      const issue = validateSource(input({ ...form.state.values, [key]: value }), {
        matterCommunities: new Map(),
      }).find((each) => each.key === key);
      return issue === undefined ? undefined : describeSourceIssue(issue, catalog);
    };
  const validators = (key: Field) => ({ onSubmit: issueOf(key) });
  const kinds = SOURCE_KINDS.map((kind) => ({ value: kind, label: t.kinds[kind] }));
  const canMoveFiles = computed(() => files.value.length > 0 && movable.value.value === true);
  return {
    t,
    form,
    command,
    validators,
    kinds,
    files,
    pick,
    canMoveFiles,
    targets,
    recover,
    blocked,
    selecting,
    message,
  };
};

/** The sources of `matter`, newest first (PBI-11 criterion 6). */
export const useMatterSources = (matter: () => Matter) => {
  const list = useStream(sourceList, sourceListChanges);
  return computed(() => {
    const { id, values } = matter();
    if (id === undefined || values.community_id === undefined) return [];
    return list.value.records.filter(
      (source) =>
        source.values.community_id === values.community_id &&
        source.values.matter_ids?.includes(id),
    );
  });
};

/** Selectable proof of this reaction is an identified source in the matter's own community. */
export const useReactionSources = (matter: () => Matter) => {
  const linked = useMatterSources(matter);
  return computed(() => {
    const community = matter().values.community_id;
    if (community === undefined) return [];
    return linked.value.filter(
      (source) =>
        source.editable &&
        source.id !== undefined &&
        source.values.origin !== undefined &&
        source.values.community_id === community,
    );
  });
};
