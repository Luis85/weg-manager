import { Effect, Result } from "effect";
import { normalizePath, parseYaml, type App, type CachedMetadata, type TFile } from "obsidian";
import type { OriginalBacklink } from "../../../application/notes";
import { bodyOfText, updateNoteText } from "../../../application/notes/adapter";
import { VaultReadError } from "../../../application/shell";

const wikiPaths = (text: string): string[] =>
  [...text.matchAll(/\[\[([^|#\]\r\n]+)(?:[|#][^\]\r\n]*)?\]\]/g)].map((match) => match[1] ?? "");

const markdownPaths = (text: string): string[] =>
  [...text.matchAll(/\]\(\s*(?:<([^>\r\n]+)>|((?:\\[^\r\n]|[^\s)\\])+))/g)].map(
    (match) => match[1] ?? match[2] ?? "",
  );

const referencePaths = (text: string): string[] =>
  [...text.matchAll(/^ {0,3}\[(?!\^)[^\]\r\n]+\]:[ \t]*(?:<([^>\r\n]+)>|([^\s]+))/gm)].map(
    (match) => match[1] ?? match[2] ?? "",
  );

const parsedPaths = (body: string, cache: CachedMetadata | null): string[] =>
  [...(cache?.links ?? []), ...(cache?.embeds ?? [])]
    .filter(({ original }) => body.includes(original))
    .map(({ link }) => link);

const decodePath = (path: string): string => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

const nameMatches = (app: App, file: TFile, target: string, entry: string) => {
  const targetText = entry.split(/(?<!\\)#/, 1)[0] ?? "";
  const path = decodePath(targetText.replace(/\\([()[\]<>#%\\])/g, "$1").trim());
  return (
    path !== "" &&
    (normalizePath(path) === target ||
      app.metadataCache.getFirstLinkpathDest(path, file.path)?.path === target)
  );
};

const childValues = (value: unknown): readonly unknown[] => {
  if (Array.isArray(value)) return value;
  return value !== null && typeof value === "object" ? Object.values(value) : [];
};

const propertyReferences = (value: unknown, matches: (entry: string) => boolean): boolean => {
  const remaining = [value];
  const seen = new Set<unknown>();
  while (remaining.length > 0) {
    const next = remaining.pop();
    if (seen.has(next)) continue;
    seen.add(next);
    if (typeof next === "string") {
      if (matches(next) || wikiPaths(next).some(matches) || markdownPaths(next).some(matches)) {
        return true;
      }
    } else {
      remaining.push(...childValues(next));
    }
  }
  return false;
};

const noteContents = (text: string) => {
  const parsed = updateNoteText(text, () => Result.succeed({}), parseYaml);
  if (Result.isFailure(parsed)) return { frontmatter: {}, body: text, unreadable: true };
  return { frontmatter: parsed.success.frontmatter, body: bodyOfText(text), unreadable: false };
};

/** A canonical saved output is one language-free fence, with all selected text inside it. */
const searchableBody = (body: string, schema: unknown): string => {
  if (schema !== "weg-manager.output/v1") return body;
  const [fence, ...lines] = body.trimEnd().split(/\r\n?|\n/);
  if (fence === undefined || !/^`{3,}$/.test(fence) || lines.pop() !== fence) return body;
  return lines.some((line) => line.includes(fence)) ? body : "";
};

const backlinksIn = (app: App, file: TFile, target: string, text: string): OriginalBacklink[] => {
  const { frontmatter, body, unreadable } = noteContents(text);
  const notePath = file.path;
  const matches = (entry: string) => nameMatches(app, file, target, entry);
  const backlinks: OriginalBacklink[] = Object.entries(frontmatter).flatMap(([property, value]) =>
    propertyReferences(value, matches) ? [{ notePath, property }] : [],
  );
  const searchable = searchableBody(body, frontmatter["schema"]);
  const cached = parsedPaths(searchable, app.metadataCache.getFileCache(file));
  const links = [
    ...cached,
    ...wikiPaths(searchable),
    ...markdownPaths(searchable),
    ...referencePaths(searchable),
  ];
  if ((unreadable && text.includes(target)) || links.some(matches)) backlinks.push({ notePath });
  return backlinks;
};

/** Read current bytes so a freshly added or removed reference need not wait for indexing. */
export const originalBacklinks = (app: App, path: string) =>
  Effect.gen(function* () {
    const target = normalizePath(path);
    const files = yield* Effect.try({
      try: () => app.vault.getMarkdownFiles(),
      catch: (cause) => new VaultReadError({ cause }),
    });
    const backlinks = yield* Effect.forEach(
      files,
      (file) =>
        Effect.tryPromise({
          try: async () => backlinksIn(app, file, target, await app.vault.read(file)),
          catch: (cause) => new VaultReadError({ cause }),
        }),
      { concurrency: 8 },
    );
    return backlinks.flat();
  });
