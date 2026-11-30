import { stringify } from "yaml";
import { communityText, writeNote, type community } from "./communities";

/** The manager's contact id every matters spec uses. */
export const MANAGER = "contact-00000000-0000-4000-8000-0000000000c9";

/** The local calendar used for matter deadlines, regardless of the runner's time zone. */
export const berlinToday = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short" }).format();

export const offsetDay = (day: string, difference: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + difference);
  return date.toISOString().slice(0, 10);
};

export const matterFixtureNote = (
  type: string,
  fields: Readonly<Record<string, string | number | boolean | readonly string[]>>,
) => `---\n${stringify({ schema: `weg-manager.${type}/v1`, ...fields })}---\n`;

const lines = (...parts: string[]) => [...parts, ""].join("\n");

/** Writes the community `aw` and the manager with its role there, as every matters spec starts. */
export const writeCommunityAndManager = async (aw: ReturnType<typeof community>) => {
  await writeNote("WEG Manager/Gemeinschaften/Ahornweg.md", communityText(aw));
  await writeNote(
    "WEG Manager/Kontakte/Verwaltung.md",
    lines(
      "---",
      "schema: weg-manager.contact/v1",
      `id: ${MANAGER}`,
      "name: Verwaltung",
      "kind: company",
      "roles:",
      `  - ${aw.id}:manager`,
      "---",
    ),
  );
};
