import { shallowRef, watch } from "vue";
import type { AppEvent } from "../../application/events";
import type { EscalationCase } from "../../application/outbox";
import { linkedPath } from "../../domain/matters";
import { useAppEvents } from "../shell";

const key = ({ matter }: EscalationCase): string => matter.id ?? matter.path;

const changedPaths = (event: AppEvent): readonly string[] => {
  switch (event._tag) {
    case "FileCreated":
    case "FileModified":
    case "FileDeleted":
    case "MetadataChanged":
      return [event.path];
    case "FileRenamed":
      return [event.oldPath, event.path];
    case "LayoutReady":
    case "VaultReady":
      return [];
  }
};

const pathsIn = (entry: EscalationCase) => [
  entry.matter.path,
  ...entry.assignments.map(({ path }) => path),
  ...entry.dispatches.map(({ path }) => path),
  ...entry.sources.map(({ path }) => path),
  ...entry.corrections.map(({ path }) => path),
];

const originalPaths = (entry: EscalationCase) =>
  entry.sources.flatMap(({ values }) => values.files ?? []).map(linkedPath);
const changedName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** A check lasts only for this view and this evidence, including body-only edits to its sources. */
export const useEscalationReview = (cases: () => readonly EscalationCase[]) => {
  const acknowledged = shallowRef<ReadonlyMap<string, string>>(new Map());
  const checked = (entry: EscalationCase) =>
    acknowledged.value.get(key(entry)) === entry.evidenceKey;
  const set = (entry: EscalationCase, value: boolean) => {
    const entries = new Map(acknowledged.value);
    if (value) entries.set(key(entry), entry.evidenceKey);
    else entries.delete(key(entry));
    acknowledged.value = entries;
  };
  watch(
    cases,
    (rows) => {
      if (acknowledged.value.size === 0) return;
      acknowledged.value = new Map(
        rows.filter(checked).map((entry) => [key(entry), entry.evidenceKey]),
      );
    },
    { flush: "sync" },
  );
  useAppEvents((event) => {
    if (acknowledged.value.size === 0) return;
    const paths = new Set(changedPaths(event));
    if (paths.size === 0) return;
    const names = new Set([...paths].map(changedName));
    const unaffected = cases().filter(
      (entry) =>
        checked(entry) &&
        !pathsIn(entry).some((path) => paths.has(path)) &&
        !originalPaths(entry).some((path) => paths.has(path) || names.has(changedName(path))),
    );
    acknowledged.value = new Map(unaffected.map((entry) => [key(entry), entry.evidenceKey]));
  });
  return { checked, set };
};
