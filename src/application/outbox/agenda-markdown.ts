import type { AgendaItem } from "./agenda-records";
import type { AgendaCatalog } from "./i18n/agenda";

type Labels = AgendaCatalog["labels"];
type Source = AgendaItem["contextSources"][number];

// User-entered text remains literal, including Obsidian embeds and block references.
const literal = (text: string) =>
  text
    .split(/\r\n?|\n/)
    .map((line) => line.trim().replace(/[\\!"#$%&'()*+,\-./:;<=>?@[\]^_`{|}~]/g, "\\$&"))
    .join("\n");

const section = (heading: string, lines: readonly string[], fallback: string) =>
  [`### ${heading}`, lines.length === 0 ? fallback : lines.join("\n\n")].join("\n\n");

const content = (...fields: readonly (string | undefined)[]) =>
  fields.flatMap((field) => (field === undefined ? [] : [literal(field)]));

const sourceLink = (source: Source, prefix: string, labels: Labels) => {
  if (source === undefined) return labels.unavailableSource;
  const path = source.path.split("/").map(encodeURIComponent).join("/");
  return `- [${literal(source.subject)}](<${prefix}${path}>)`;
};

const optionText = (option: AgendaItem["options"][number], labels: Labels) => {
  const details = content(option.detail);
  const consequences =
    option.consequences === undefined ? labels.noInformation : literal(option.consequences);
  return [
    `**${literal(option.label)}**`,
    ...details,
    `${labels.consequences}: ${consequences}`,
  ].join("\n\n");
};

const itemText = (item: AgendaItem, number: number, labels: Labels, prefix: string) => {
  const show = (name: string, lines: readonly string[]) =>
    section(name, lines, labels.noInformation);
  const sources = (entries: readonly Source[]) => [
    ...new Set(entries.map((source) => sourceLink(source, prefix, labels))),
  ];
  const context = content(item.context);
  if (item.uncertainty !== undefined)
    context.push(`${labels.uncertainty}: ${literal(item.uncertainty)}`);
  return [
    `## ${String(number)}. ${literal(item.title)}`,
    show(labels.context, context),
    show(
      labels.options,
      item.options.map((option) => optionText(option, labels)),
    ),
    show(labels.recommendation, content(item.recommendation, item.recommendationDraft)),
    show(labels.contextSources, sources(item.contextSources)),
    show(labels.recommendationSources, sources(item.recommendationSources)),
    show(labels.resolutionDraft, content(item.resolutionDraft)),
    show(labels.resolutionEvidence, sources(item.resolutionEvidence)),
  ].join("\n\n");
};

type AgendaContent = {
  readonly communityLabel: string;
  readonly items: readonly AgendaItem[];
  readonly asOf: string;
  readonly folder: string;
};

export const formatAgenda = (
  { communityLabel, items, asOf, folder }: AgendaContent,
  t: AgendaCatalog,
) => {
  const prefix = "../".repeat(folder.split("/").filter(Boolean).length);
  const intro = items
    .map(({ title }, index) => `${String(index + 1)}. ${literal(title)}`)
    .join("\n");
  return [
    `# ${t.title}`,
    `**${t.purpose}**`,
    `${t.community}: ${literal(communityLabel)}\n\n${t.labels.asOf}: ${asOf}`,
    `## ${t.labels.overview}\n\n${intro}`,
    ...items.map((item, index) => itemText(item, index + 1, t.labels, prefix)),
    "",
  ].join("\n\n");
};
