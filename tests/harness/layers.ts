import { Effect, Layer } from "effect";
import type { AppServices } from "../../src/application/app-services";
import { appServicesLayer } from "../../src/application/app-services-layer";
import { AppEvent } from "../../src/application/events";
import { NoteStore } from "../../src/application/notes";
import {
  Clipboard,
  ClipboardError,
  EventBus,
  HostInfo,
  Notifier,
  SettingsStore,
  VaultReadError,
  type Language,
  type UserMessage,
} from "../../src/application/shell";
import {
  memoryLocalFiles,
  memoryNoteStore,
  memoryVaultFiles,
  sequentialIdGenerator,
} from "../../src/infrastructure/memory/notes";
import { localDay } from "../../src/domain/shell";
import { addDays } from "../../src/domain/week";
import { deviceStoreInMemory, memoryToday } from "../../src/infrastructure/memory/shell";
import { consoleSinkLayer } from "../../src/infrastructure/logging/console-sink";
import { incidentsLayer } from "../../src/infrastructure/logging/incidents";

/**
 * The states the harness can show (`?scenario=`): two communities, none, notes that break the
 * file contract, a note of a newer schema version, and the note index failing until a retry.
 */
export const SCENARIOS = ["loaded", "empty", "invalid", "readonly", "failure"] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** `?scenario=` value → scenario; anything unknown is `loaded`. */
export const parseScenario = (value: string | null | undefined): Scenario =>
  SCENARIOS.find((scenario) => scenario === value) ?? "loaded";

export type HarnessOptions = {
  /** Where notices go (the harness page renders them). */
  readonly notify?: (message: UserMessage) => void;
  /** Clipboard writer; defaults to one that fails, as outside a secure context. */
  readonly writeClipboard?: (text: string) => Promise<void>;
  /** UI language (`?lang=`); German by default. */
  readonly language?: Language;
};

const HARNESS_FOLDER = "WEG Manager/Gemeinschaften";

/** A community note as the harness seeds it; `n` picks its id. */
const community = (n: number, values: Readonly<Record<string, unknown>>) => ({
  schema: "weg-manager.community/v1",
  id: `community-00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`,
  ...values,
});

const AHORNWEG_VALUES = {
  name: "Ahornweg 12",
  short_code: "AW",
  color: "teal",
  kind: "WEG",
  unit_label: "Einheiten",
};
const TIEFGARAGE_VALUES = {
  name: "Tiefgarage Ahornweg",
  short_code: "TG",
  color: "violet",
  kind: "Tiefgarage",
  unit_label: "Stellplätze",
};
const AHORNWEG = community(101, AHORNWEG_VALUES);
const TIEFGARAGE = community(102, TIEFGARAGE_VALUES);

type Memory = ReturnType<typeof memoryNoteStore>;

const seedOverviewExample = (notes: Memory, day: string) => {
  const manager = "contact-00000000-0000-4000-8000-0000000000c9";
  const matter = "matter-00000000-0000-4000-8000-000000000001";
  notes.seed("WEG Manager/Kontakte/Verwaltung.md", {
    schema: "weg-manager.contact/v1",
    id: manager,
    name: "Verwaltung",
    kind: "company",
    roles: [`${AHORNWEG.id}:manager`],
  });
  notes.seed(
    "WEG Manager/Vorgänge/Beleuchtung.md",
    {
      schema: "weg-manager.matter/v1",
      id: matter,
      number: 1,
      community_id: AHORNWEG.id,
      kind: "manager_promise",
      topic: "Beleuchtung",
      outcome: "Treppenhausleuchte ersetzen",
      responsible_id: manager,
      due_on: day,
      due_kind: "promise",
      due_checked: "confirmed",
      status: "open",
      source: "Portal",
      next_step: "Termin prüfen",
    },
    `## Verlauf\n\n- ${day} Termin aus dem Portal erfasst. [kind:: note] [actor:: board] [recorded:: ${day}] [id:: 1b2c3d4e]\n`,
  );
  notes.seed("WEG Manager/Quellen/Terminnachricht.md", {
    schema: "weg-manager.source/v1",
    id: "source-00000000-0000-4000-8000-000000000002",
    subject: "Terminnachricht im Portal",
    kind: "portal",
    community_id: AHORNWEG.id,
    matter_ids: [matter],
    received_on: day,
    origin: "Verwaltung",
  });
  const endedOn = addDays(day, -1);
  notes.seed(
    "WEG Manager/Übergaben/Beispiel.md",
    {
      schema: "weg-manager.handover/v1",
      id: "handover-00000000-0000-4000-8000-000000000001",
      title: "Übergabe zur Beleuchtung",
      ended_on: endedOn,
      confirmed_at: `${endedOn}T12:00:00.000Z`,
      flow: "week",
      confirmed: true,
      community_ids: [AHORNWEG.id],
      focus_1: "Termin für den Austausch der Leuchte prüfen",
      focus_1_community_id: AHORNWEG.id,
      focus_1_matter_id: matter,
    },
    "Die Terminnachricht steht im Vorgang.\n",
  );
};

/** The notes each scenario starts with, as Sync or a person put them into the vault. */
const seedFor = (scenario: Scenario, notes: Memory, day: string) => {
  const seed = (name: string, frontmatter: Parameters<Memory["seed"]>[1]) =>
    notes.seed(`${HARNESS_FOLDER}/${name}.md`, frontmatter);
  switch (scenario) {
    case "empty":
      return;
    case "invalid":
      seed("Ahornweg 12", AHORNWEG);
      seed(
        "Birkenallee",
        community(103, {
          ...AHORNWEG_VALUES,
          name: "Birkenallee",
          short_code: "BA",
          color: "cyan",
        }),
      );
      seed("Doppelt", community(104, { ...TIEFGARAGE_VALUES, name: "Doppelt", short_code: "AW" }));
      seed("Kaputt", "broken");
      notes.seed("Notizen/Fremd.md", { schema: "weg-manager.punkt" });
      return;
    case "readonly":
      seed("Ahornweg 12", AHORNWEG);
      seed("Aus der Zukunft", { ...TIEFGARAGE, schema: "weg-manager.community/v2" });
      return;
    case "failure":
    case "loaded":
      seed("Ahornweg 12", AHORNWEG);
      seed("Tiefgarage Ahornweg", TIEFGARAGE);
      seedOverviewExample(notes, day);
  }
};

/** In `failure`, the store's first `list` fails, so the index's first build fails until a retry. */
const failingOnce = (scenario: Scenario) =>
  Layer.effect(
    NoteStore,
    NoteStore.useSync((store) => {
      let failures = scenario === "failure" ? 1 : 0;
      return NoteStore.of({
        ...store,
        list: Effect.suspend(() => {
          if (failures === 0) return store.list;
          failures -= 1;
          return Effect.fail(
            new VaultReadError({ cause: new Error("harness: vault unavailable") }),
          );
        }),
      });
    }),
  );

/** Settings kept in memory, starting from the defaults. */
const settingsStore = () => {
  let data: unknown;
  return Layer.succeed(SettingsStore)({
    load: Effect.sync(() => data),
    save: (next: unknown) =>
      Effect.sync(() => {
        data = next;
      }),
  });
};

/**
 * Every application service for the harness: the real application Layers with browser
 * adapters instead of Obsidian's (Twelve-Factor X).
 */
export const harnessLayer = (
  scenario: Scenario,
  options: HarnessOptions = {},
): Layer.Layer<AppServices> => {
  const notifier = Layer.succeed(Notifier)({
    notify: (message: UserMessage) => Effect.sync(() => options.notify?.(message)),
  });
  const write =
    options.writeClipboard ?? (() => Promise.reject(new Error("harness: no clipboard")));
  const memory = memoryNoteStore();
  const day = localDay(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
  seedFor(scenario, memory, day);
  return appServicesLayer(
    {
      settingsStore: settingsStore(),
      notifier,
      clipboard: Layer.succeed(Clipboard)({
        write: (text: string) =>
          Effect.tryPromise({
            try: () => write(text),
            catch: (cause) => new ClipboardError({ cause }),
          }),
      }),
      hostInfo: Layer.succeed(HostInfo)({
        pluginVersion: "harness",
        apiVersion: "none",
        platform: "browser",
      }),
      deviceStore: deviceStoreInMemory(),
      incidents: incidentsLayer,
      logSink: consoleSinkLayer,
      // The browser's day when the page loads; the harness has no view open overnight.
      today: memoryToday(day).layer,
      noteStore: failingOnce(scenario).pipe(Layer.provideMerge(memory.layer)),
      idGenerator: sequentialIdGenerator().layer,
      noteOpener: memory.opener,
      vaultFiles: memoryVaultFiles().layer,
      localFiles: memoryLocalFiles().layer,
      // As the host event adapter is in the plugin: the browser has no metadata cache to wait
      // for, so the vault is ready at once and the index builds from the in-memory notes.
      hostEvents: vaultReadyAtOnce,
    },
    { language: options.language ?? "de", developmentMode: true },
  );
};

const vaultReadyAtOnce = Layer.effectDiscard(
  EventBus.use((bus) =>
    Effect.andThen(bus.publish(AppEvent.LayoutReady()), bus.publish(AppEvent.VaultReady())),
  ),
);
