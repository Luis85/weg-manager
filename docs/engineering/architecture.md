# Architecture

The plugin is layered as ports and adapters, and dependencies point inward only. Each layer is sliced into modules. Tools enforce both, not convention (see [Enforcement](#enforcement)). Decision records: [ADR 0002](../adr/0002-architecture.md) (layers), [ADR 0006](../adr/0006-module-structure.md) (modules), [ADR 0007](../adr/0007-vault-data-access.md) (vault notes), [ADR 0008](../adr/0008-navigation-and-view-state.md) (navigation).

Read top to bottom: layers, modules, runtime and lifecycle, events, language, settings, vault notes (with the record kit), presentation (with the settings screen), the communities slice, repository layout. To add code, start with [adding-a-feature.md](adding-a-feature.md).

## Layers

```mermaid
flowchart LR
  composition["composition: main.ts, bootstrap.ts"]
  subgraph infra["src/infrastructure"]
    obs["obsidian/ (only importer of obsidian)"]
    logging["logging/ (only console use)"]
    memory["memory/ (tests and harness only)"]
  end
  subgraph pres["src/presentation (Vue + Nuxt UI)"]
    rt["shell/runtime/ (only importer of effect)"]
  end
  app["application: ports, services, use cases, errors, messages"]
  dom["domain: settings, note codec, community rules"]

  composition --> infra
  composition --> pres
  obs -->|"mounts the surface"| pres
  infra --> app
  pres --> app
  memory --> app
  app --> dom
  pres --> dom
```

| Layer | Imports | Owns |
| --- | --- | --- |
| `src/domain` | `effect` | Pure rules: `decodeSettings`, `validatePatch`, `encodeSettings`, defaults (`shell/settings.ts`, built by `shell/settings-codec.ts`); the local calendar day (`shell/local-calendar.ts`); the note codec, with references and their missing targets, what makes a note a record and a usable note name (`notes/`); the community note type and its rules (`communities/`) |
| `src/application` | `effect`, domain | Ports (`SettingsStore`, `Notifier`, `Logger`, `Incidents`, `Clipboard`, `HostInfo`, `Messages`, `NoteStore`, `NoteOpener`, `IdGenerator`, `DeviceStore`, `Today`), the service graph over the host's adapters (`appServicesLayer`), `SettingsService`, the community selection service, `EventBus` and the `AppEvent` vocabulary, routes (`routesOf`, composed in `routes.ts`), use cases, tagged errors, the German and English message catalogs (`<module>/i18n/`, composed in `messages.ts`) |
| `src/infrastructure/obsidian` | `obsidian`, application, presentation | The adapters of every port, one record per module (`shellAdapters` with `hostEventsLayer` and `todayLayer`, `notesAdapters` with the `NoteStore` and `NoteOpener` adapters), commands, ribbon, `openRoute`, settings tab, `ShellView` (all in `shell/`), `appLayer` |
| `src/infrastructure/memory` | application, domain | In-memory adapters for tests and the harness (`notes/`, `shell/`). Nothing in `src/` imports them, so they never reach `main.js` |
| `src/presentation` | `vue`, `@nuxt/ui`, `@tanstack/vue-form`, application, domain | Vue surfaces: the app frame, the route outlet and the screens (`appSurface` in `app-surface.ts` composes them). Components never see an Effect value. They run reads through `useQuery`, state changes through `useCommand` (whose `run` resolves to a `RunOutcome`: `success`, `failure`, `defect` or `interrupted`) and follow streams through `useStream` |
| `tests/harness/` | everything except `obsidian` | Browser stand-in for Obsidian with scenario Layers (see [testing.md](testing.md#browser-harness)) |

`infrastructure/obsidian` may import `presentation` only because `ShellView` mounts the surface (ADR 0002; a mount port would remove the edge). It imports only the Vue-free `presentation/shell/host` and loads `presentation/shell/mount` through `loadSurface`. Nothing that runs at plugin load may import a module that pulls in Vue (see [Lazy presentation](#lazy-presentation)).

## Modules

Each layer is sliced into module folders. The modules are `shell` (what every module needs), `notes` (vault data access, see [Vault notes](#vault-notes)) the first feature module, `communities` (see [Communities](#communities)), `contacts` (see [Contacts](#contacts)) and `matters` (see [Matters](#matters)), in this order in `APP_MODULES`: each comes after the modules whose records it refers to.

```mermaid
flowchart LR
  communities["communities (feature)"] --> notes
  notes --> shell
  communities --> shell
  root["layer root files: compose only"] -.-> communities
  root -.-> notes
  root -.-> shell
```

| Layer | Module folders | Files at the layer root (composition only) |
| --- | --- | --- |
| domain | `src/domain/<module>/` | none |
| application | `src/application/<module>/` | `modules.ts` (`APP_MODULES`, the one module list), `module.ts` (`defineModule`, the manifest's shape and the helpers that derive from a list), `errors.ts` (`AppError`), `events.ts` (`AppEvent`), `app-services.ts` (`AppServices`, `AppRuntime`), `app-services-layer.ts` (`appServicesLayer`, `AppAdapters`), `messages.ts` (`Catalog`, `de`, `en`, `catalogFor`, `languageFromCode`, `messagesLayer`), `user-messages.ts` (`describeError`), `routes.ts` (`Route`, `appRoutes`), `note-types.ts` (`appNoteTypes`), `commands.ts` (`appCommands`, `AppCommand`) |
| infrastructure | `src/infrastructure/obsidian/<module>/`, `src/infrastructure/memory/<module>/` | `obsidian/app-layer.ts` (`appLayer`: `appServicesLayer` over the Obsidian adapters), plus `logging/` and `runtime.ts`, which are not Obsidian adapters and stay where they were |
| presentation | `src/presentation/<module>/` | `app-surface.ts` (`appSurface`, from the modules' `screens.ts`) |

- **Public face.** Each module folder has an `index.ts`. Code outside the folder imports only that, also the same module from another layer (`../../../application/shell`, never `…/shell/ports`). Two modules have a second entry: `presentation/shell` has `host.ts` (see [Lazy presentation](#lazy-presentation)), and `application/notes` has `adapter.ts`, the kit of the `NoteStore` adapters (`writeCommand`, `createNote`, `asDefect`, `copyFrontmatter`, `recordNotes`, `newNoteText`, `updateNoteText`, `pathsInFolder`, `planRename`), which only `src/infrastructure/**` imports: a feature reaches the vault through `NoteStore` alone. Every presentation module also has `screens.ts`, its Vue-free screens manifest, which only `src/presentation/*.ts` imports (`app-surface.ts`). The notes `index.ts` keeps what a feature needs (the port, its errors and types, the index, the record kit `defineRecords` with `RecordRow` and `RecordList`, `describeRecordIssue` with `RecordTexts`, `editChange`, `newRecordFrontmatter`, `recordFolder`, the pure `applyPatch` and `isInFolder`). `presentation/notes/index.ts` holds what every record screen shares: `useRecordForm`, `useRecordScreen`, `cardKey`, `ConflictChoice`, `DeleteRecordDialog`, `OpenNoteButton`; its settings section `DataIssues` with `DataIssuesBadge` loads through its `screens.ts`. Tests may import a module's files directly, which is how they reach constants kept off the index (`INDEX_BATCH_QUIET`, `INDEX_BATCH_MAX` from `index-batches.ts`).
- **Direction.** feature → `notes` → `shell`. `shell` imports no other module; `notes` imports only `shell`; feature modules may import each other's index, acyclically.
- **Manifests.** A module registers itself with two plain-data entries (ADR 0006, amendment 2026-11-22):
  - `src/application/<module>/module.ts`, `defineModule({ name, catalog: { de, en }, errors: { tags, describe }, noteTypes, routes, sections, services, commands })`, exported from the module's application index; every part but `name` and `catalog` is left out when the module has none. `tags` names each member of the module's error union (typecheck fails while one is missing), `describe` is its describer, `sections` are `{ id, order }` (the settings navigation sorts by `order`: communities 100, data issues 900), `services` is the module's Layer on the services of `shell` and `notes`;
  - `src/presentation/<module>/screens.ts`, `{ screens, sections, menu?, context? } satisfies ModuleScreens<"<module>">`: a screen loader per route name of the manifest (the shell's: `settings`), a `SettingsSectionPart` per section id (typecheck fails for a missing or an unknown one), its navigation entries and the frame's context area, which one module at most may fill (`frameContextOf` throws at load, naming both, and `tests/unit/presentation/app-surface.test.ts` fails first). It is Vue-free: components come through `import()`.
- **Composition.** `APP_MODULES = [shellModule, notesModule, communitiesModule]` (`modules.ts`) is the one module list, in load order, the core modules first. A root file derives its part from it with a helper of `module.ts` and holds no rule of its own:
  - `AppError = ErrorOf<AppModule>`, the union of the describers' errors; `describeError = describerOf(APP_MODULES)` hands an error to the module whose tags name it, with that module's part of the catalog;
  - `Catalog = CatalogOf<AppModule>`, one key per module name; `de` and `en` are `catalogOf(APP_MODULES, language)`, held whole by the `Messages` service; module code reads its own part (`(yield* Messages).shell`);
  - `AppServices = ShellServices | NotesServices | ServicesOf<AppModule>`; `appServicesLayer(adapters, options)` (`app-services-layer.ts`) is the one service graph: the shell's services on the shell's ports (`SettingsService`, then `Logger` on it, `EventBus`, then the `Today` adapter on them), the notes module's on them (`NoteIndex` over the `NoteStore` adapter, for `appNoteTypes`, beside the `IdGenerator` and `NoteOpener` adapters), the feature modules' Layers folded on both in `APP_MODULES` order (`servicesLayerOf(APP_MODULES, notes)`: each module's Layer `Layer.provideMerge`d on the fold so far, so a feature service may use an earlier feature's; today `CommunitySelectionService`; PBI-71), the host event adapter last. It is typed `Layer<AppServices>`, and the fold's type keeps a service that only a later module builds among the requirements, so a feature service that needs one no module builds before it fails typecheck there (`tests/unit/application/module.test.ts` proves both). `AppAdapters` holds one adapter Layer per port; the plugin (`appLayer` = `appServicesLayer({ ...shellAdapters(plugin), ...notesAdapters(plugin) }, options)`), the harness (`tests/harness/layers.ts`) and the tests (`tests/support/adapters.ts`) supply only adapters;
  - `appNoteTypes = noteTypesOf(APP_MODULES)` (`note-types.ts`);
  - `appCommands = commandsOf(APP_MODULES)` (`commands.ts`): each command (`PluginCommand`, `src/application/shell/commands.ts`) has an `id` without the plugin id, a `name` read from its module's part of the catalog, and an action, `{ _tag: "open", route? }` (a typed `Route`; none keeps an open view's route) or `{ _tag: "run", effect }` (a use case that handles its expected failures itself). `registerCommands` (`src/infrastructure/obsidian/shell/commands.ts`) adds each, without hotkeys; only the shell has commands yet;
  - `SETTINGS_SECTIONS = sectionsOf(APP_MODULES)` (`["communities", "data-issues"]`) and `Route`, the type of `Schema.Union([settingsRoute(SETTINGS_SECTIONS), ...routeSchemasOf(APP_MODULES)])` (`routes.ts`, ADR 0008, amendment 22.11.2026); `appRoutes` starts on `COMMUNITY_SETTINGS`;
  - `appSurface` (`app-surface.ts`) takes each module's `screens.ts` from `MODULE_SCREENS`, a map typed `{ [Name in AppModuleName]: ModuleScreens<Name> }`: a module of the list without its entry does not compile. It merges the screens, orders the section parts by `SETTINGS_SECTIONS`, joins the modules' navigation entries in module order (none yet) and takes the one context area (the community switch). The frame's settings entry is the shell's (`frameMenu`, ADR 0008, amendment 2026-11-22): after the modules' entries, on the first section of `sections`, whenever there is one.

  `AppEvent = Data.TaggedEnum<ShellEvents>` (`events.ts`) is still composed by hand: no feature has domain events yet.
- **`describeError`** hands an error to its module's describer with that module's part of the catalog, found by the manifests' `tags`. A module's error without a tag, or without a case in its describer, does not compile; `tests/unit/application/modules.test.ts` checks that no tag belongs to two modules.
- **Type-only edges to the root.** `EventBus` and `Messages` live in the shell but carry the composed types, so `src/application/shell/` imports `AppEvent` and `Catalog` from the root as types only. Runtime imports go the other way only, so there is no runtime cycle.

### Enforcement

| Rule | Tool |
| --- | --- |
| Layers (which packages and layers a folder may import) | oxlint `no-restricted-imports` overrides in `.oxlintrc.json`, path-based; fallow zone rules in `configs/fallow.json` |
| Import a module only through its `index.ts` (and `presentation/shell` also through `host.ts`; each presentation module's `screens.ts` only from `src/presentation/*.ts`) | ESLint `no-restricted-imports` (`eslint.config.mjs`, every file in `src/`); fallow `publicFiles: ["index.ts"]` on every discovered module zone (presentation zones also `screens.ts`), and an explicit `presentation/shell` zone with `index.ts`, `host.ts` and `screens.ts` |
| `application/notes/adapter.ts` only from `src/infrastructure/**` | ESLint (`kitOutside` everywhere but the infrastructure, `kitElsewhere` there); fallow: the kit (`adapter.ts`, `command.ts`, `frontmatter.ts`, `note-text.ts`, `paths.ts`) is the explicit zone `application/notes-adapter` with `adapter.ts` as its only public file, and only the rules `adapters`, `adapters/notes` and `memory` allow it; the kit imports the rest of the module through its `index.ts`, and the module's other files never import the kit |
| Code at plugin load never imports a Vue-loading presentation `index.ts` (the shell's or a feature's), except as types | ESLint `@typescript-eslint/no-restricted-imports` on `main.ts`, `bootstrap.ts`, `src/infrastructure/**` and `src/presentation/*.ts`, built from the module list, and on `src/presentation/*/screens.ts` (no Vue, `.vue` file or presentation index as a value); fallow lets the adapters import only `presentation/shell`; `tests/dom/lazy-presentation.test.ts` at runtime; `tests/unit/presentation/shell/host.test.ts` fails if `host.ts` evaluates Vue |
| Direction between modules | ESLint, from the module list `APP_MODULES` read by `scripts/modules.mjs` (the core modules `shell`, `notes` first, then the features); fallow rules keep each `shell` zone to the shell and each `notes` zone to `notes` and `shell`; features may import each other's index (fallow's cycle check keeps that acyclic) |
| In-memory adapters stay out of the plugin | ESLint rejects a `memory/` import anywhere in `src/`; no fallow rule allows a `src/` zone to import `memory`; `npm run check:dist` rejects a `main.js` that holds the marker every made-up failure of those adapters carries (`TEST_ONLY_MARKER`) |
| Every `src/` file belongs to a zone | fallow `boundaries.coverage.requireAllFiles` |
| The module list names every module folder, each module has its two manifests, and the tools read the same list | `tests/unit/application/modules.test.ts`; `npm run analyze` fails while `configs/fallow.json` differs from what `npm run fallow:config` writes |

- **Why the module rules live in ESLint, not oxlint.** An oxlint override replaces the `no-restricted-imports` options of an earlier matching override instead of adding to them, so a module rule there would switch off the layer rule for the same files. The ESLint block comes after `oxlint.buildFromOxlintConfigFile`, which turns the rule off in ESLint.
- **fallow configuration.** fallow reads only JSON and knows no placeholder for "every module", so `configs/fallow.json` is generated: `configs/fallow.config.mjs` is its source, `scripts/fallow-config.mjs` writes it from the module list and the module folders on disk (Prettier-formatted, the same input gives the same text). Edit the source and run `npm run fallow:config`; `npm run analyze` runs the same script with `--check` first and stops with one line while the file is stale.
- **fallow zones.** One zone per module and layer is discovered (`autoDiscover`): `domain/<module>`, `application/<module>`, `adapters/<module>` (`src/infrastructure/obsidian/<module>/`), `memory/<module>` (`src/infrastructure/memory/<module>/`), `presentation/<module>`. `presentation/shell` is declared by hand before the discovered zones, because it has two public files; so is `application/notes-adapter`, which takes the kit files out of the discovered `application/notes` zone. The application root files are the zone `application-composition`, the presentation root files `presentation-composition`; `logging/`, `runtime.ts` and `app-layer.ts` are the zone `infrastructure`. `user-messages.ts` (`describeError`) is a zone of its own, `application-describe-error`, because `presentation/shell` calls it at runtime while it may import the other root files only as types (`allowTypeOnly`), as `application/shell`, `application/notes` and `adapters/notes` do: those root files pull in the feature modules. A discovered zone may not import a sibling zone unless a rule names it, and a rule cannot name its own group as a whole, so the generated layer rules list every module that has a folder in that layer (`<layer>/shell`, `<layer>/notes`, `<layer>/communities`), and `shell` and `notes` have rules of their own. `src/application/module.ts` is the zone `application-module`: every application zone may import it, and it imports the modules as types only. `presentation/notes` (22.11.2026) may import `presentation/shell`, `application/notes`, `application/shell`, `application-describe-error`, `domain/notes` and `domain/shell`, and the composition as types only.
- **Adding a module** needs no edit of `eslint.config.mjs` or `configs/fallow.config.mjs`: its manifest in `APP_MODULES`, then `npm run fallow:config` (step 0 of [adding-a-feature.md](adding-a-feature.md)).
- **Proofs.** Each rule was proved with planted violations, each of which failed the tools and was then removed (all on 2026-11-21):
  - the module structure: an import of `../shell/ports` from a throwaway module folder (ESLint and fallow), `obsidian` in `src/application/shell/` (oxlint), `effect` in a component (oxlint), presentation → infrastructure (oxlint and fallow), `shell` → `notes` (ESLint and fallow), and one plant per oxlint override;
  - `notes` added: `shell` → `notes` in application and in the adapters, `notes` → `../shell/services` past the index (ESLint and fallow each); `notes` → `../shell` through the index passes both. `src/infrastructure/obsidian/app-layer.ts` and `src/application/notes/` importing the in-memory adapter fail ESLint and fallow, and with the import in `appLayer` the built `main.js` fails `check:dist`;
  - `communities` added: `application/communities` importing `../notes/ports`, `../shell/ports` and `../../infrastructure/memory/shell` (ESLint and fallow each); `application/notes`, `application/shell` and `domain/notes` importing `../communities` (ESLint and fallow each); `presentation/communities` importing `effect` (oxlint) and `../shell/runtime/use-runtime` (ESLint and fallow). The module's real imports of `../notes` and `../shell` through their indexes pass;
  - the rules aligned with ADR 0006 (2026-11-21): a throwaway feature folder importing `../communities` through its index in domain, application and presentation failed fallow before and passes after; `application/notes` importing `../note-types` and `../user-messages`, `adapters/notes` and `presentation/shell` importing `appRoutes` as values passed every tool before and fail fallow after (type-only imports of the root files pass); `adapters/communities` importing `presentation/communities` passed before and fails fallow after (as a type too) and ESLint (as a value), and `bootstrap.ts` importing it as a value fails ESLint; two features importing each other fail fallow's cycle check.
  - `presentation/notes` added (22.11.2026): `presentation/notes` importing `../communities` fails ESLint (`notes` never imports a feature) and fallow, `presentation/communities` importing `../notes/use-record-form` past the index fails ESLint and fallow, while the communities module's import of `../notes` through its index passes both.
  - the module manifest (2026-11-22), with the lists generated: `application/notes` importing `../communities` fails ESLint (from the list) and fallow; `presentation/communities` importing `../notes/screens` fails ESLint; `presentation/communities/screens.ts` importing a `.vue` file as a value fails ESLint and `tests/dom/lazy-presentation.test.ts`. A throwaway module `points` (see [adding-a-feature.md](adding-a-feature.md#worked-example-a-second-feature-module)) proved the generated rules for a new module.
  - the adapter kit (22.11.2026): `application/communities` importing `writeCommand` from `../notes` passed ESLint and fallow before; after, the same import from `../notes/adapter` fails ESLint and fallow, as do `presentation/communities` importing `pathsInFolder` from `../../application/notes/adapter` and `application/notes` itself importing `./adapter` (fallow), while the import from `../notes` no longer typechecks. The two `NoteStore` adapters' imports of `notes/adapter` pass both.

## Runtime and lifecycle

One `ManagedRuntime` exists per plugin load (`makeRuntime(appLayer(plugin, options))`). Every surface, command and settings control runs effects through it. It builds its Layers when it is first used, which is in `mirrorSettings`. Module-level mutable state is not allowed in `src/**`; state belongs to the runtime or is persisted in `data.json`.

```mermaid
sequenceDiagram
  participant O as Obsidian
  participant M as main.ts
  participant B as bootstrap
  participant R as ManagedRuntime
  participant V as ShellView
  O->>M: onload
  M->>B: bootstrap(plugin, { signal })
  B->>R: makeRuntime(appLayer), nothing is built yet
  B->>R: mirrorSettings, the first use builds the Layers
  Note over R: shell services (SettingsService loads data.json), then the notes index and the community selection, last the host event adapter
  R->>O: adapter registers its listeners and onLayoutReady
  Note over B: aborted? dispose and return an inert handle
  B->>O: commands, ribbon, settings tab, registerView
  O->>R: layout ready, adapter publishes LayoutReady
  O->>R: metadata cache complete, adapter publishes VaultReady
  Note over R: the index reads NoteStore.list once and publishes its first snapshots
  O->>V: onOpen
  V->>V: contentEl.empty(), loadSurface() = import("presentation/shell/mount")
  Note over V: closed meanwhile? do not mount
  V->>V: mountSurface(contentEl, runtime, { surface: appSurface, navigation, elements })
  O->>V: setState(saved state), the surface follows the route
  O->>M: onExternalSettingsChange (data.json changed on disk)
  M->>B: reloadSettings()
  B->>R: SettingsService.reload (views follow its streams)
  B->>O: settings tab update()
  O->>M: onunload
  M->>B: abort, then dispose()
  B->>V: close every open surface
  B->>O: stop mirror (Obsidian removes ribbon icon and commands)
  B->>R: runtime.dispose()
```

The ready edges can come before or after `registerView`: in an app that is already running they come while the runtime is built (the adapter's `onLayoutReady` fires at once); at Obsidian's start `LayoutReady` comes after `onload`, and on a cold vault `VaultReady` later still (see [Events](#events)). A view opened before `VaultReady` shows loading until the index is ready.

- `dispose` undoes in reverse order. Closing every surface runs first, so no Vue app outlives the runtime.
- If a registration throws, bootstrap undoes what it created, reports the defect and rethrows. Only then does it remove its commands (`registerCommands` returns the undo, and removes what it added itself when one `addCommand` throws; `tests/dom/lifecycle.test.ts` covers both); on a normal unload Obsidian removes them, and removing by id could hit those of a quick re-enable.
- The ribbon icon comes after the commands, right before `addSettingTab` and `registerView`. Obsidian removes it on a normal unload but not after a failed `onload`, and there is no public API to remove it, so a bootstrap that fails earlier must not have added it. Its title is the product name in every language, because Obsidian keys the entry by `<plugin id>:<title>`.
- `registerView` and `addSettingTab` run last, because Obsidian cannot unregister them one by one.
- `onExternalSettingsChange` waits for a load still in progress, then reloads; after an unload or a failed load it does nothing. Obsidian calls it itself: its file watcher reports `data.json`, and Obsidian compares the file's modification time with the plugin's last `loadData`/`saveData` before it calls the method and then the tab's `update()`.

## Events

Decision record: [ADR 0004](../adr/0004-event-system.md).

- `AppEvent` (`src/application/events.ts`) is one tagged union of plain data for host and domain events, built from the modules' event records (the shell's are in `src/application/shell/events.ts`). Switch on `_tag`.
- `EventBus` (`src/application/shell/event-bus.ts`) publishes them through an unbounded PubSub: `subscribe` subscribes at once and returns the stream of every later event, for forked consumers.
- `hostEventsLayer` (`src/infrastructure/obsidian/shell/events.ts`) maps Obsidian's `vault` and `metadataCache` events at the edge (and waits for `workspace.onLayoutReady`). It publishes nothing until the layout is ready, then `LayoutReady`, then file events. Folders are not published.
- Its listeners and the PubSub belong to the runtime: `runtime.dispose()` removes every listener with `offref` and ends every stream, also after a failed or aborted bootstrap. Each listener is also passed to `plugin.registerEvent`, so Obsidian detaches it synchronously in `unload()`, before the asynchronous dispose has finished. Obsidian's `offref` removes a ref by identity and ignores one that is gone, so the second release does nothing.

**`VaultReady`** means: the metadata cache holds the frontmatter of every Markdown file the vault has at this moment, so records read now are complete; or, when a file never gets an entry, that the cache has been silent for `VAULT_READY_DEADLINE` and the index builds with what it holds (see below). It is published once per plugin load, always after `LayoutReady`. The file list is complete after `LayoutReady`; frontmatter is read after `VaultReady`.

| Situation | Obsidian (measured on the F-21 reference vault) | `VaultReady` |
| --- | --- | --- |
| Cold start (a vault Obsidian has never indexed) | The layout is ready after about 0.25 s, with 1 of 2,200 notes cached. Obsidian then indexes one note after the other (about 2 s more in this container) and fires `changed`, `resolve` and `resolved` for each. `resolved` fires about 2,150 times, the first one before the layout is ready. | on the `resolved` after the last note is indexed |
| Warm restart (same vault, cache built) | Every note is cached when the layout is ready. No `changed`; `resolve` for every note and one `resolved` about 25 ms later. | right after `LayoutReady` |
| Plugin enabled in a running app | Layout ready and cache complete; Obsidian fires nothing. | right after `LayoutReady` |
| A Markdown file that Obsidian never indexes (none was found in 1.15.1; a safety net) | The cache stays incomplete, `resolved` stops. | `VAULT_READY_DEADLINE` (10 s) after the layout, or after the last `resolved`; one warning is logged |

- **The signal.** `resolved` alone is not one: on a cold start it fires while most notes still wait, and in a running app it never comes. Obsidian has no public "resolved" state either. So the adapter asks the cache itself through the public API (`cacheCompleteness`, `src/infrastructure/obsidian/shell/cache-completeness.ts`): every Markdown file of `vault.getMarkdownFiles()` has a `metadataCache.getFileCache(file)` entry. It checks when the layout is ready and on every `resolved`, which Obsidian fires after every file it indexes and after a delete. A check costs a few lookups, not a scan: it remembers the files still waiting and goes on from the first one. A file deleted meanwhile no longer counts; a file created meanwhile is found by one last scan.
- **The deadline.** If one file never gets an entry, the cache is never complete and every view would wait for the index for good. So `hostEventsLayer` also runs a fiber on its scope: it waits for a sign of life, the layout being ready or a `resolved` with files still missing, and if `VAULT_READY_DEADLINE` (10 s) passes without the next one it publishes `VaultReady` anyway and logs `vault.ready.fallback` (`warn`) once, with `data: { missing }`, the number of Markdown files without an entry, never a path. The deadline is counted from the layout and from the last `resolved`, not from the start, because a cold start fires a `resolved` about every millisecond (2,200 notes in about 2.6 s on the reference vault), so a vault that is still being indexed never reaches it however large; only silence does. Firing too early would cost little, since the index follows the `MetadataChanged` of every note it missed; firing too late costs a view that waits. `VaultReady` stays once per load: a file Obsidian indexes after the fallback fires `changed`, so `MetadataChanged`, and the index reads it (checked on the double and in `vault-ready-fallback.e2e.ts`). The fiber belongs to the runtime's scope, so unloading, or a failed or aborted bootstrap, ends it with the listeners; a fallback that cannot read the cache reports a defect once and does not retry (a later `resolved` still publishes the event if the cache completes).
- **Using it.** A consumer that builds state from the vault (the index) subscribes while the runtime is built, so it sees both edges, and follows one rule:
  1. It builds its state from a read at `VaultReady`, not at `LayoutReady`.
  2. It drops every event it received before `VaultReady`. The adapter publishes in Obsidian's order and `VaultReady` last, so the read already holds their effect. On a cold start that is one `MetadataChanged` per Markdown file.
  3. It applies every event after `VaultReady` as an idempotent update keyed by path that reads the note's current state: `FileCreated` and `MetadataChanged` read the note and replace what is held for its path, `FileDeleted` removes it, `FileRenamed` removes the old path and reads the new one. Never a delta such as a counter, because an event published between `VaultReady` and the read is both in the read and in the stream.
- **Limits.** A note that the index missed at the fallback is not listed until Obsidian indexes it, and the unreadable-notes check may miss it until then. Not measured: a note edited while Obsidian was closed may hold its old metadata at a warm `VaultReady`; when Obsidian re-indexes it, `MetadataChanged` brings the new state (rule 3).

## UI language

Decision record: [ADR 0005](../adr/0005-ui-language.md).

- `hostLanguage()` (`src/infrastructure/obsidian/shell/language.ts`) reads Obsidian's `getLanguage()` once per load: `de` and `de-*` give German, everything else English (`languageFromCode`, `src/application/messages.ts`).
- `appServicesLayer` provides the `Messages` service, the catalog of the language its host passes (`hostLanguage()` in the plugin). Use cases take it with `yield* Messages`, bootstrap for commands and settings tab, components with `useMessages()`. Nuxt UI's locale follows it.
- The domain returns issue codes; the catalogs word them (`describeIssue` for the settings, `describeNoteIssue` and `describeCommunityIssue` for notes). The diagnostics report stays German.

## Settings

Decode, patch validation and encode are driven by one declaration per setting (`FIELDS` in `src/domain/shell/settings.ts`). `makeSettingsCodec` (`settings-codec.ts`) turns the declarations, a version and a migration table into `decode`, `encode` and `validatePatch`; the shell's settings are one instance, tests build others.

- **A declaration** has four parts: the Effect Schema that reads a raw JSON value into the in-memory one (trimming and legacy values live in the schema), the default, the issue a rejected value produces, and `omitWhenDefault`. Example:

  ```ts
  rootFolder: {
    schema: RootFolder,
    default: DEFAULT_ROOT_FOLDER,
    issue: { code: "rootFolder.invalid", max: ROOT_FOLDER_MAX_LENGTH },
    omitWhenDefault: true,
  },
  ```

  A new setting also needs its key in `Settings`, its issue code in `SettingsIssue` with a text in both catalogs, and unit tests with the exact issues. The type `SettingsFields<EditableSettings, …>` fails typecheck for a missing or misspelled declaration.
- **Decode never throws.** A missing or `null` file gives defaults without an issue, a non-object gives `file.invalid`. A field the schema rejects falls back to its default alone and reports its issue; the other fields keep their values. Unknown keys are dropped, so the demo greeting of versions before the communities slice is dropped without an issue and the next save leaves it out. A newer `schemaVersion` gives defaults, `schema.newer` and a read-only status; a version that is not a positive integer gives `schema.invalid` and decoding goes on; a missing version counts as current.
- **Encode** writes the version and every declared field except a default that is marked `omitWhenDefault`. The root folder stays out of the file while it is the default, so an older plugin version on another device reads the file without an issue.
- **Migrations.** `MIGRATIONS` is a table `{ [fromVersion]: (raw) => raw }`; entry `n` lifts a file from version `n` to `n + 1`. Decode applies the steps in order from the file's version up to `SETTINGS_VERSION` (`runMigrations`, which the note codec shares), before the field decode, and only in memory: the file is rewritten by the next save and not by loading it, because an older plugin on another device would otherwise see a file it takes for newer ([ADR 0005](../adr/0005-ui-language.md)). A version without an entry needs no change. A step that throws or returns something other than an object gives defaults and the issue `migration.failed` with the step's version, and the file becomes read-only (`readOnlyReason: "unreadable"`): its old values stay on disk until a fixed version reads them, and no save replaces them with defaults. Today `SETTINGS_VERSION` is 1 and the table is empty. To bump the version, raise `SETTINGS_VERSION`, add the step for the old version, and test it with real-shaped old files; a bump that older versions cannot read makes them treat the file as newer and go read-only, so prefer a change that needs no bump.
- **Root folder.** `rootFolder` is the vault-relative folder of the plugin's notes (default `WEG Manager`, [ADR 0007](../adr/0007-vault-data-access.md)). It has no interface: it is decoded, validated and encoded, and read through `SettingsService.current` and `changes`. Stored normalised: trimmed, no leading or trailing slash, `/` between names, at most 100 characters; no empty name, no name that starts with a dot (Obsidian does not index hidden folders, so notes there would never be listed; this covers `.`, `..` and the config folder, whose override Obsidian also requires to start with a dot), none of `* " \ < > : | ?` and no control character in a name. A broken value reports `rootFolder.invalid`.
- `SettingsService` holds the settings and their status (writable, issues, read-only reason) in two `SubscriptionRef`s: `changes` and `statusChanges` emit the current value, then every change.
- `reload` reads `data.json` again and decodes it as on load: a newer or unreadable file switches to read-only and is never written, a valid one switches back. Unchanged values publish nothing, and a notice appears only when the status changes. Reloads and updates are serialised.
- `plugin.saveData` cannot be cancelled, so an update that has started its save always sets the settings too, even when interrupted. A reload, once it has read the file, sets status, notice and settings together. Waiting for an earlier update or reload stays interruptible.
- `useSettings` and `useSettingsStatus` follow both streams in a surface through `useStream`. The settings tab reads a mirror of both (`mirrorSettings`), because Obsidian reads control values synchronously. The tab holds only the log level; one setting has one place to edit it ([PBI-49](../requirements/PBI-49%20-%20Eine%20Einstellung%20hat%20genau%20einen%20Bearbeitungsort.md)).

## Vault notes

Module `notes` gives every feature one way to the vault: the `NoteStore` port (`src/application/notes/ports.ts`). It speaks plain data, never `TFile`.

| Call | Does |
| --- | --- |
| `list` | Every record: a Markdown note whose frontmatter `schema` starts with `weg-manager.`, anywhere in the vault, sorted by path. Read from the metadata cache, no file contents. |
| `read(path)` | One note; `{}` for a note without frontmatter or with broken YAML. |
| `unreadable(folder)` | The paths of the Markdown notes in `folder` or below whose frontmatter block cannot be read, sorted by path. `list` leaves them out and `read` gives `{}`, so the index finds them only this way. |
| `create({ folder, name, frontmatter, body? })` | Creates missing folders and the note in one `vault.create`; a taken name gets ` (2)`, ` (3)`, … up to 100 tries (see name clashes below). |
| `update(path, change)` | `change` gets the current frontmatter inside the atomic write (`vault.process`) and returns a patch (`set`, `remove`) or a typed failure that aborts the write. Only the lines of the keys the patch changes are rewritten; every other byte stays (see [Line edits](#line-edits)). A patch that changes nothing writes nothing. What `change` throws is a defect. |
| `trash(path)` | `fileManager.trashFile`, so the user's *Deleted files* setting applies. A failed move is `NoteTrashError` (`trashCommand`, in the adapters' kit `notes/adapter`), so the user reads "not deleted", not "not saved": a rejection, and a `trashFile` that resolves `false`, which Obsidian 1.15.1 does without rejecting when the system trash fails (it shows its own notice too). Only `false` counts; Obsidian resolves `true` on success, the d.ts promises `void`. |
| `rename(path, newName)` | `fileManager.renameFile` in the same folder, so Obsidian updates links. Another note's name is `NotePathTakenError`; the note's own name in another case is allowed. Obsidian runs the move as a link update, one at a time and after its metadata cache has indexed every earlier write (measured, `orderScenario`). A rename asked for while another link update moves its files joins that update: its promise resolves before the move, and if the move fails, the other caller's promise rejects. The adapter then returns the note at the path it still has, as a success; a fix needs an Obsidian internal or a timer (open, PBI-68). |

- **A note is `{ path, frontmatter }`.** The frontmatter is also how a caller detects a change: the per-field merge of ADR 0007 compares values, and a body edit or a sync that only touches the file's time is no change to the record. An mtime or revision was not added: it changes on body edits and needs a clock in the in-memory adapter.
- **Unreadable frontmatter.** Measured in Obsidian 1.15.1 (`vaultFacts`, `tests/support/notes/fidelity.ts`): a block of broken YAML, or of YAML that is no map, leaves the cache without `frontmatter` and without `frontmatterPosition`, exactly like a note without a block. Only `sections` tells them apart: the block stays a section of type `yaml` (lines 0 to its closing fence), and a note without a block has none. A note whose cache has a `yaml` section but no `frontmatter` is a candidate, unless the section is just the two fences (`---` and `---`), which hold nothing to read. The cache shows a block of only comments or blank lines the same way (`tests/support/notes/difficult-fidelity.ts`), so the adapter reads each candidate's text as `update` reads it and reports the note only when that fails: what `update` can write into is not unreadable. It reads the disk (`vault.read`), not `cachedRead`: Obsidian keeps the text of every Markdown file up to 64 KiB that it has read, and its metadata cache reads every file it indexes, so for an indexed note deleted outside `cachedRead` still gives the old text while `read` rejects with `ENOENT` (measured, `vanishedScenario`). A candidate deleted outside while the vault still lists it is therefore left out (`note-vanished.e2e.ts` checks it in the app with the listing held); any other failed read is a `VaultReadError`. The cost is one disk read per candidate, and candidates are only the notes whose block the cache could not read. The in-memory store reports the notes seeded as `"broken"`.
- **The metadata cache lags.** Obsidian indexes a write a moment after it (a few milliseconds), then fires `changed`. Right after `create`, `getFileCache` is `null`; right after an update it still holds the old frontmatter. So every write returns the note as written, and `list`/`read` show what the cache holds. `rename` returns its frontmatter as the cache holds it after the move: Obsidian moves only once the cache has indexed earlier writes (measured, `orderScenario`), so a write just before is in it, except for a rename that joined another one (see `rename` above). The index follows `MetadataChanged` (see [The index](#the-index)).
- **Name clashes** follow Windows and macOS, the product's platforms, whatever the disk does: two names clash when their `clashKey` (`src/domain/notes`) is equal, `name.normalize("NFC").toLowerCase()`. NFC first, because macOS writes umlauts decomposed (NFD) and the others composed; `toLowerCase`, not `toLocaleLowerCase` or `localeCompare`, because it is Unicode's default case mapping and gives the same key in every locale and engine, while collation also equates characters that file systems keep apart. The store compares a candidate with every file and folder in the target folder (`TFolder.children`), because Obsidian's lookups by path are case-sensitive and a Linux disk would take both names. Windows itself keeps NFC and NFD names apart; the store refuses them anyway, so Sync between devices never has to merge two such files.
- **Writes are commands.** `writeCommand` (`src/application/notes/command.ts`, in the adapters' kit `notes/adapter`) runs the vault calls in `Effect.uninterruptible`: once started they complete, also when the caller is interrupted, as `SettingsService` does for `saveData`. Checks that write nothing (name, free path, note exists) run before it. Components run writes through `useCommand`.
- **Errors** (`src/application/notes/errors.ts`): `NoteNotFoundError` (also for a note deleted between the lookup and the write), `NotePathTakenError`, `InvalidNoteNameError` (issue `empty`, `forbidden-character`, `leading-dot`), `NoteUnreadableError` (broken YAML on update), `NoteWriteError` (the vault call failed; never for a throw of the plugin's own code, which `asDefect` turns into a defect), `NoteTrashError` (the move to the trash failed), `NoteOpenError` (Obsidian could not open the note in a tab), and the codec's `NoteEditConflictError` and `NoteWriteRefusedError` (see [The note codec](#the-note-codec); its reason `layout` comes from the adapter's [line edit](#line-edits)), and the index's `NoteIndexReadError`; reads fail with the shell's `VaultReadError`. None carries a path; only the conflict carries note content, for the form, and neither its text nor its message uses it. Texts are in `notes/i18n/`.
- **Adapters.** `src/infrastructure/obsidian/notes/note-store.ts` is the only code that changes vault files: `vault.create`, `vault.createFolder`, `vault.process`, `fileManager.trashFile`, `fileManager.renameFile`, every path through `normalizePath`. It no longer calls `fileManager.processFrontMatter`, which rewrites the whole block (ADR 0007, second amendment). `src/infrastructure/memory/notes/` keeps notes in memory for tests and the harness, as data: byte fidelity is the Obsidian adapter's concern. Both pass the same contract suite (see [testing.md](testing.md)).
- **Body changes** are not offered yet: ADR 0007 lets the plugin change a body only where a type's contract defines a section, and no type does so far. An update's `vault.process` leaves the body as it is.
- **Opening a note.** The `NoteOpener` port (`open(path)`, use case `openNote`) opens a Markdown note for the user in a new Obsidian tab (`workspace.getLeaf("tab").openFile(file, { active: true })`, `src/infrastructure/obsidian/notes/note-opener.ts`), so the plugin's fixed tab stays open beside it; a path without a Markdown note is `NoteNotFoundError`, and so is an `openFile` that rejects after the note left the vault or with ENOENT; any other rejection is `NoteOpenError` ("Notiz nicht geöffnet", retry), a failure of Obsidian and no defect. It is not a vault access, so it is a port of its own beside `NoteStore`: one field of `AppAdapters` (`noteOpener`), which `notesAdapters(plugin)` fills with the Obsidian adapter and the harness and `testAdapters` with the in-memory store's `opener`, which records the paths (`opened()`); both adapters pass `tests/support/notes/contract-opener.ts`. `OpenNoteButton` (`src/presentation/notes/`) offers it as „In Obsidian öffnen“ on every read-only community and on every note of the settings section „Datenprobleme“, so a note the plugin cannot write can be repaired by hand.

### Records

What every record type needs beyond the codec is in `notes`, so a feature declares its type, its rules, its texts and its layout (ADR 0006, amendment 22.11.2026).

- **Domain** (`src/domain/notes/`): `recordFileName(title, fallback)` (the title with each run of `\ / : * ? " < > | # ^ [ ]` and control characters replaced by one hyphen, white space collapsed, leading and trailing dots and spaces dropped, `fallback` when nothing is left) and `followsTitle(fileName, title, fallback)` (the file still carries that name, also with a clash suffix ` (n)`, compared by `clashKey`); `lineOfText(max)` and `isControlCharacter` for text fields; the form's values per field kind (PBI-71, ADR 0007 amendment 2026-11-22): `toInput`/`fromInput` per kind (text for `text`, `date` and `reference`; a number or nothing; a flag; a list of text for `list` and `references`), `formInput(type, frontmatter)` and `draftValues(type, input)` for every field, `FormInput<F>` and `FormDraft<F>` typed by the kind, `trimmedValues` for plain text, and `editedValues(type, input, draft, loaded)` (a field whose form value is still the loaded value mapped the same way, compared with `Equal.equals`, keeps the note's valid value as written: surrounding spaces, a list's order, a number's form, an id to a missing record; the line edit then leaves its bytes); the codec's `parse(values)` gives the type's values once its field rules hold, so a use case needs no cast; a type's optional `folder` below the root folder; `MAX_NAME_ATTEMPTS`, one limit for a create's and a rename's clash names.
- **The record kit** (`defineRecords`, `src/application/notes/record-kit.ts`, rows in `record-list.ts`): from `{ type, title, fallbackName, log, issue?, between? }` it gives `list`/`changes` (`RecordList` of `RecordRow`s: path, file name, id, `editable`, valid values, issues, frontmatter; sorted by title with German collation and numbers by value, path second; `issue` adds the data a sentence needs, `between` the issues between records), `toList`, `shownName` (the title, else the file name), `names` and `nameChanges` (the shown name of each record by its id through the snapshot's `byId`, the pair `useStream` takes, for references to this type in cards and conflicts; `shownReference(names, id)` falls back to the id, the name the `reference.missing` sentence uses too), and the writes:
  - `create(values)`: an id from `IdGenerator`, the note in `recordFolder(rootFolder, type)` named by `recordFileName`; a taken name gets ` (2)`;
  - `update(row, values)`: `NoteStore.update(path, editChange(type, row.frontmatter, values))`, then the file follows the title while `followsTitle` holds for the old one (a name the user gave the file stays), up to ` (100)`; save and rename run uninterruptibly as one command; a rename that fails keeps the saved note and logs `<log>.rename.failed` (`warn`, no data);
  - `remove(row)`: `NoteStore.trash`.

  Update and remove find a note renamed meanwhile by its id, through the snapshot's `byId`; while another note carries the same id, both are read-only and the write fails with `NoteWriteRefusedError { reason: "duplicate-id" }`. A record with a reference field gets `reference.missing` in its row's issues from the index, with no rule of the feature's own (see [References](#references)). Every write that succeeded is confirmed by a notice from the notes catalog (`notices.created`, `saved`, `deleted`, by the title).
- **Texts**: `describeRecordIssue(issue, notes, texts)` words a feature's issues from its `RecordTexts` (`fields`, optional `missing`, `issues: IssueSentences<Issue>`); record issues, field kinds' codes and `reference.missing` are the notes catalog's.
- **Presentation** (`src/presentation/notes/`): `useRecordForm` (TanStack Form over a type with the feature's rules, describer, labels and use cases: each field loaded in the form of its kind (`formInput`), validators, the use case's issues at their fields, the failed-submit summary and focus, the note's own issue until a field changes (also `reference.missing`, which never blocks a save), the conflict loop against the note's current values, where `show` gives each value by its kind (`shownValue` in `conflict.ts`: a flag as yes or no, a list's entries, a referenced record by its name from the optional `references` option) and "theirs" sets the form value through `formInput`, Save's `blocked`; no cast on the form's data: field errors go through the form's own field names, "theirs" through the form's store), `useRecordScreen` (folder, delayed loading, failure with retry, empty state, the sheet and the delete dialog with `useModal` and `useFocusAfter`, and the question before unsaved input is discarded, see below), `RecordSheet` (the sheet with that question), `ConflictChoice`, `DeleteRecordDialog`, `DiscardInputDialog`, `OpenNoteButton`, and the settings section „Datenprobleme“ (`DataIssues`, `DataIssuesBadge`).

### Line edits

An update changes only the lines of the top-level keys it sets or removes (DV-01). The Obsidian adapter runs `updateNoteText(text, change, parseYaml)` (`src/application/notes/note-text.ts`) inside `vault.process`, on the text Obsidian has in the file at that moment. The text work is pure and has no YAML parser: `src/domain/notes/note-text.ts` (`splitNoteText`, `editNoteText`, `newNoteText`) and `yaml-text.ts` (`yamlEntry`, the one serialiser, also for `create`).

1. **Split** where Obsidian's metadata cache does (measured in 1.15.1): after one BOM, a first line `---` (LF or CRLF), up to the next line that starts with `---`. No such line, or `--- ` with spaces, is no block. A closing `----` or `---  `, a first line `----`, lone carriage returns: Obsidian's readers disagree, so `layout`.
2. **Read** the block with `parseYaml`: broken YAML or YAML that is no map is `NoteUnreadableError`; no block or an empty one is `{}`. Then `change` decides on a copy.
3. **Edit** lines: each top-level key line (plain, `"quoted"` or `'quoted'`) and the lines that continue it (indented lines, block lists also at column 0, block scalars, blank and comment lines between them). A set key's lines are replaced in place, a new key is appended before the closing fence, a removed key's lines go, and a block left without any line goes with its fences, as Obsidian does. New lines take the opening fence's line break (or the file's first one). A key set to the value it has is left alone. Any other top-level line (a flow mapping, `? key`, `&anchor key`) is `layout`, and so are keys found by line that differ from the keys YAML read.
4. **Check** the edited text with `parseYaml`: it must read exactly what `applyPatch` makes of the frontmatter before, key order included, every value equal by `Object.is`. Otherwise nothing is written: `NoteWriteRefusedError`, reason `layout`.

The serialiser writes text plain only where YAML 1.2 (Obsidian) and YAML 1.1 (older tools an agent may use) read it back as that text; `01067`, `1.10`, `yes`, `12:30`, `""` and text with `: `, ` #`, an indicator first or spaces around are double-quoted, and characters that are not printable or that some reader takes as a line break (NEL, LS, PS, BOM) are escaped. Dates stay plain, as Obsidian writes them. A nested map or `undefined` is a defect: no record holds one.

### The note codec

One declaration per note type drives reading and writing, as `FIELDS` drives the settings (`src/domain/notes/`, ADR 0007). `defineNoteType` turns it into `decode`, `check`, `newFrontmatter` and `merge`. Everything is pure; nothing touches the vault.

- **The marker.** `schema: weg-manager.<type>/v<n>`: `<type>` is kebab-case letters, `<n>` a positive integer without a leading zero. `parseSchemaMarker` says `none` (no string with the prefix), `malformed` (the prefix, but not this form) or `record` with type and version. `isRecordFrontmatter` is "not `none`", so `list` also returns a note with a broken marker, to be shown with `schema.malformed`.
- **The id.** `<type>-<uuid>`, the UUID in lower case, any UUID version. `recordIdIssue(type, value)` gives `id.missing` (no value or `null`), `id.malformed` or `id.other-type`. A new id comes from the `IdGenerator` port: `crypto.randomUUID()` in the plugin (`src/infrastructure/obsidian/notes/id-generator.ts`, supplied by `notesAdapters`), `sequentialIdGenerator()` in tests and the harness (`src/infrastructure/memory/notes/`).
- **A declaration** names the type, the current version, the fields in the order a new note writes them, and the migration table:

  ```ts
  const testItem = defineNoteType({
    type: "test-item",
    version: 3,
    fields: {
      title: required(text()),
      short_code: text({
        schema: Schema.String.check(Schema.isMaxLength(5)),
        issue: "short-code.length",
      }),
      count: number(),
      done: checkbox(),
      due: date(),
      tags: list(),
    },
    migrations: {
      1: ({ name, ...rest }) => ({ ...rest, title: name }),
      2: (frontmatter) => ({ ...frontmatter, count: Number(frontmatter["count"]) }),
    },
  });
  ```

  This is the test-only type (`tests/support/notes/test-note-type.ts`, whose real step 2 also keeps a number). The real example is `communityType` (see [Communities](#communities)). Field kinds are what Obsidian's properties panel edits: `text`, `number` (finite), `checkbox`, `date` (a real day as `YYYY-MM-DD` text) and `list` (of text), and the two kinds that hold record ids, `reference(type)` and `references(type)` (see [References](#references)). Each reports `field.<kind>` for a value of the wrong kind; a narrower schema may bring its own code, which the feature words. `required` makes a missing value `field.missing`. An empty property (`null`, as Obsidian writes it) counts as unset.
- **Keys.** The record uses the file's keys, English snake_case (`short_code`). There is no mapping to camelCase: one name in the file, the contract page and the code, and nothing to keep in step.
- **Migrations** run in memory only, through `runMigrations` (shared with the settings codec): `migrations[n]` lifts version `n` to `n + 1`, an entry at or beyond the current version never runs, and a step that throws or returns no object fails with its version. The note on disk keeps its version until the user saves it.

`decode({ path, frontmatter })` never throws. Its outcomes:

| `kind` | When | Holds |
| --- | --- | --- |
| `not-this-type` | no `schema`, another type, or a malformed marker | the parsed `marker`; the index reports `malformed` as `schema.malformed` |
| `read-only` | a newer version (`schema.newer` with the version), a step that failed (`migration.failed` with its version), no valid id of this type (`id.*`), or a duplicate id (`id.duplicate`, added by `markDuplicateIds`) | `id` when valid; `values` of the valid fields, empty for a newer or unmigratable note, whose fields are not interpreted |
| `editable` | everything else, also with broken fields | `id`, the valid `values`, one `issues` entry per broken or missing field with its `code` and `key` |

Every outcome also holds `path` and the `frontmatter` as read; a record holds the file's `version` too. A note without identity is read-only, because a write could not be matched to the record it belongs to, and another device or a copy may carry the real one. A note with broken fields stays editable: the form marks each field named in `issues`, can show the raw value from `frontmatter`, and saving repairs it.

`markDuplicateIds(notes)` takes decoded notes of any types and turns every note that shares its id with another into a read-only one with `id.duplicate`, whose `other` names the path of the first other note with that id (shown in the UI, never logged). `check(values)` runs form values against the type's field rules, so a form's validators and the use cases share one rule. Issue texts come from `describeNoteIssue(issue, messages.notes, label)` (`src/application/notes/i18n/describe.ts`): `label(key)` is the field's label from the feature's catalog.

**Writing.**

- `newRecordFrontmatter(type, values)` (application) draws an id from `IdGenerator` and builds the frontmatter for `NoteStore.create`: `schema`, `id`, then each set field in declaration order.
- `NoteStore.update(path, editChange(type, base, edited))` saves a form: `base` is the frontmatter the form loaded, `edited` every field as saved (`undefined` for a cleared one). Inside the atomic write, `type.merge(base, edited, current)` decides per field (ADR 0007):
  - a field the user did not change keeps the note's current value;
  - a field the user changed is written while the note still has the loaded value (`undefined` removes the key);
  - a field both sides changed to different values is a `NoteEditConflictError` listing each such field with `key`, `base`, `edited` and `current`, and nothing is written; both sides changing it to the same value is no conflict.
- Values compare structurally (lists, dates as text), and `null` equals unset. A broken value the user did not touch stays as it is. Unknown keys are never written.
- **Guards.** The write is refused with `NoteWriteRefusedError` when `current` is no longer a record of this type (`other-type`), is of a newer version (`newer-version`), has no valid id or another id than `base` (`identity`), or cannot be migrated (`migration-failed`). A feature refuses with `duplicate-id` itself when another note carries the record's id, because it cannot tell which one the form loaded. The Obsidian adapter adds `layout` for a note it cannot edit line by line (see [Line edits](#line-edits)).
- **An older version** is written in the current one by the same patch: `schema` and whatever the migration changed in `current`, then the user's fields on top. Both sides are compared after migration, so a conflict shows values in the current form.

### References

A record refers to another by its `id` (ADR 0007, amendment 2026-11-22, PBI-61). The note type says which type it refers to:

```ts
fields: {
  community_id: required(reference("community")), // one record
  community_ids: references("community"), // a list of records, a contact's communities
},
```

- **Well-formed** is the codec's question: a `reference` holds one `<type>-<uuid>` of the named type (lower-case UUID, as `id`), a `references` field a list of them, empty for none, an id twice kept as written. Anything else is the field's issue, `field.reference` or `field.references` (one bad entry makes the whole list one), and the value is left out of `values`, as for every kind. The keys follow ADR 0007: `<type>_id` for one, `<type>_ids` for a list.
- **A missing target** is the index's question, because the codec reads one note: `markMissingReferences` (`src/domain/notes/references.ts`) runs in `contentsOf` after `markDuplicateIds`, over the records of every type, and adds `{ code: "reference.missing", key, id }` for each id that a record's valid reference values name and no indexed record carries: one issue per missing id and field, in field order, then list order, an id a list names twice once. A target counts whatever its state (read-only, newer, duplicated); a note without an id of its own is none. So a list with one missing target keeps its whole value, shows one issue for that id, and the others resolve. The record keeps its kind: an editable one stays editable, because Sync may bring the target back, and nothing blocks a save (a form offers existing records to choose from). The issue names the missing id, the only name left of a record that is gone; it is shown in the UI and, like every issue, never logged.
- **Types.** `ReferenceIssue<F>` is `MissingReference` for a type with a reference field and `never` for one without, and `RecordFieldIssue<F>` adds it to the field issues: a record row, `RowRules.issue` and the record kit's default issue type carry it only where it can occur, so `communities` is unchanged. `IssueSentences` leaves the code out: `describeRecordIssue` words it from the notes catalog (`referenceIssues`) with the feature's label.
- **Registration.** A reference to a type no module registers is a defect when the index is built (`The field <key> of <type> refers to the note type <target>, which is not registered.`), as a type registered twice is. `IndexedType` therefore holds the type's `fields` beside `type` and `decode`.
- **Finding the target** is `noteSnapshot(targetType)` and its `byId` (see [The index](#the-index)).

### The index

Decision record: [ADR 0007](../adr/0007-vault-data-access.md), section *The index*. `NoteIndex` (`src/application/notes/note-index.ts`) holds the decoded records of every registered note type, built from the notes alone. Nothing is persisted.

```mermaid
flowchart LR
  host["host event adapter"] -->|"VaultReady, then file events"| bus["EventBus"]
  bus --> worker["index worker: queue, batches"]
  worker -->|"VaultReady: list, unreadable. After events: read(path)"| store["NoteStore"]
  store --> cache["Obsidian metadata cache"]
  worker -->|"decode, mark duplicate ids"| types["note types from appNoteTypes"]
  worker -->|"snapshots, only on change"| snaps["noteSnapshot(type), unindexedSnapshot"]
  snaps -->|"useStream"| views["views and the community selection"]
  views -->|"rebuildNoteIndex"| worker
```

- **Registry.** `notes` may not import a feature module, so the application root composes the types: `appNoteTypes` in `src/application/note-types.ts`, from the `noteTypes` of the modules' manifests. `appServicesLayer` builds the index for it over the host's `NoteStore` adapter (tests may pass other types). A registry entry is any `defineNoteType` result (`IndexedType`: `type`, `fields` and `decode`). One type name twice is a defect at build, and so is a reference to a type the registry does not hold. The registry holds `communityType`.
- **What it holds.** Per type, the `editable` and `read-only` outcomes of the codec with their issues, keyed by path, after `markDuplicateIds` and `markMissingReferences` over the records of every type (an id is unique across types, and a reference may name any type; see [References](#references)). Beside them, the notes that belong to no registered type but must be shown (`UnindexedNote`, issue `UnindexedIssue` from `src/domain/notes`):

  | Issue | When | Where |
  | --- | --- | --- |
  | `schema.malformed` | `schema` has the `weg-manager.` prefix but not the form `<type>/v<n>` | anywhere |
  | `schema.unknown-type` (with `type`) | a valid marker of a type no feature registered | anywhere |
  | `frontmatter.unreadable` | the frontmatter block cannot be parsed (`NoteStore.unreadable`) | under the `rootFolder` setting only |

  `describeUnindexedIssue(issue, messages.notes)` words them in both languages.
- **Reading.** For a type: `noteSnapshot(type)` (now, never suspends) and `noteChanges(type)` (the current snapshot first, then each change), the pair `useStream` takes. `unindexedSnapshot` and `unindexedChanges` do the same for the other notes. A snapshot is `{ ready, failure, notes, byId }`: `ready` turns true once `VaultReady` was seen and a build succeeded, so a view shows loading until then; `notes` are sorted by path in code-unit order; `byId` holds the same notes by their id (ADR 0007, amendment 2026-11-22), so a route such as `item/<id>` or a reference finds its record without a scan. It is built once when the snapshot is published (`notesById`, `index-state.ts`) and is the same object for as long as the snapshot is; a note without a valid id is only in `notes`; an id several notes carry gives the first of them by path, which like each of them is read-only with `id.duplicate`, so a write through it is refused. The record kit's `toList` takes a snapshot without `byId`. A snapshot whose status and notes did not change is not published again: an unchanged note keeps its object, so the comparison is by reference except for duplicates, which compare structurally. A type that is not registered is a defect.
- **Build.** The index subscribes to the bus while the runtime is built. `appServicesLayer` builds the other modules' services after the shell's and before the host event adapter, which may publish `LayoutReady` and `VaultReady` while it is built itself. At `VaultReady` the index reads `NoteStore.list` and `NoteStore.unreadable(rootFolder)` once, decodes, marks duplicates and publishes. Every command before `VaultReady` is dropped: the read holds its effect (rule 2 of [Events](#events)).
- **Follow.** After the build, a worker fiber takes the file events from a queue as paths to read again. `MetadataChanged` and `FileDeleted` of a Markdown file ask for their path, `FileRenamed` for both paths. `FileCreated` and `FileModified` ask for nothing: they come before the metadata cache holds the new state, and `MetadataChanged` follows each. Each path is re-read through `NoteStore.read`: a record replaces the note tracked there (`TrackedNote`, `index-state.ts`), a note that is gone (`NoteNotFoundError`) or no record loses it, and a path under the root folder that reads as no record is checked against `unreadable`. Never a delta, so an event that is also in the build's read changes nothing.
- **Batches.** A batch closes when the vault has been quiet for `INDEX_BATCH_QUIET` (100 ms) or `INDEX_BATCH_MAX` (1 s) after its first event (`src/application/notes/index-batches.ts`). A burst, such as a sync of many files, becomes one publish; a long sync still shows progress once a second. Duplicates are re-marked after each batch. The delay is set against B-NFR-04's 300 ms for an interaction: a write reaches its view after the cache catches up (about 3 ms measured) plus 100 ms plus the batch's work (2 to 5 ms for one note in 2,000).
- **The writer's own write.** The store's writes do not notify the index; the writer's view waits for the event, like every other view. One path for own writes and outside edits, and no stale read can overwrite a written note: the read happens after `MetadataChanged`, when the cache holds what was written. A form uses the note the write returned meanwhile; for a save whose file follows the title, the record kit returns the frontmatter the update wrote at the path of the rename, never the frontmatter the rename read (`NoteStore.rename` gives what the store reads after the move, which a rename that joined another one returns before the cache has indexed the save). The in-memory store publishes the same file events for its writes and seeds when it is built where an `EventBus` is (`tests/support/notes/store-events.ts`), so tests and the harness follow it the same way.
- **Rebuild.** `rebuildNoteIndex` reads everything again and resolves once the new snapshots are published; a rebuild asked before `VaultReady` waits for the first build. A change of `rootFolder` rebuilds too. A rebuild ends the batch that is collecting, because it reads every note anyway.
- **Failure.** A failing `list`, `read` or `unreadable` (`VaultReadError`) never stops the index. The snapshot keeps the notes read last and sets `failure` to `NoteIndexReadError`; only a rebuild that succeeds clears it. A failed first build is `ready: false` with `failure` set and no notes. A view renders the failure with `ErrorNotice` and `describeError`; its `retry` action runs `rebuildNoteIndex` (see `tests/dom/presentation/notes/index-failure.test.ts`). The texts are `errors.indexRead` in the notes catalog. A defect in a build or a batch goes to `reportDefect` once, and the index goes on with the next batch.
- **Lifecycle.** The queue, the fibers and the subscription live in the runtime's scope. `runtime.dispose()` stops them: nothing is read or published after, a pending rebuild is interrupted, and a later one returns at once.
- **Logs.** `notes.index.built` (`info`, `records`, `unindexed`), `notes.index.build.failed` (`warn`) and `notes.index.read.failed` (`warn`, `notes`): counts only.
- **Budgets** (B-NFR-04, F-21 reference vault). The budget is counted work, not time, because a time bound fails on a loaded machine. `tests/unit/application/notes/note-index-budget.test.ts` builds the 2,000 records over the in-memory store and asserts reads and decodes: a build decodes each record once and reads no file twice, a rebuild reads and decodes nothing unchanged, and each of five single edits costs one read and one decode. `tests/e2e/specs/note-index.e2e.ts` runs the index in Obsidian through the probe plugin and bounds only the outside edit (1 s from the edit to the snapshot); the first build after `VaultReady` on a cold start and on a warm restart is recorded, not asserted. Measured in this container over three runs, Obsidian 1.15.1: 40 to 49 ms from `VaultReady` to the first build on a cold start (`VaultReady` itself after 2.8 to 3.4 s), 29 to 46 ms on a warm restart, and 106 to 124 ms for an outside edit, most of it the batch delay. The one bound is generous because this container is not the reference machine; the numbers land in `reports/e2e/note-index-timings.json`.

### Workspace backup and restore

PBI-30 adds a local ZIP through the notes module's Backup section. The use case builds its preview from `VaultFiles.listPaths`, the configured folder and the properties taken directly from Markdown bytes by the `NoteStore` adapter. Attachment fields add resolved originals, including files moved outside the workspace folder. Missing references are visible before save and recorded in the manifest. The save reads raw bytes through `VaultFiles.read`, checks the managed note bytes against those used to derive the selection, rechecks the selection and writes a new ZIP under `Sicherungen`. The archive contains an ordinal payload and the exact vault paths in its manifest ([DV-17](../contracts/DV-17%20-%20Arbeitsbereichssicherung%20v1.md)).

Workspace restore verifies the archive and each payload before showing a preview. The use case checks the configured folder, verifies any existing destination files by SHA-256, and takes a fresh snapshot at confirmation. One restore runs at a time in each plugin runtime. The `VaultFiles` adapter creates files at their exact vault-relative paths. If a write fails, a new preview can resume from the files already created.
## Presentation

### Lazy presentation

- Vue, Nuxt UI, reka-ui, VueUse and TanStack Form are evaluated on the first `import("presentation/shell/mount")`, which `ShellView.onOpen` starts through `loadSurface` (`src/presentation/shell/surface.ts`), not in `onload`. `bootstrap` imports only the Vue-free `presentation/shell/host` and `presentation/app-surface.ts`, whose screens are `import()` calls too: a screen's module is evaluated the first time a view shows its route.
- The bundle stays one CommonJS file (`codeSplitting: false`): rolldown wraps the dynamically imported modules in a lazy init function inside `main.js`.
- Measured on 2026-11-21 in Node 24 on the built `main.js` with a stubbed `obsidian` and `document` (41 alternating runs each, compile included; not an Obsidian startup number): Vue's runtime-dom no longer runs at `require` but when the view opens, and the median `require` time fell from 43 ms to 38 ms. The init wrappers grew `main.js` from 541 KB to 550 KB.
- **Two entries** ([ADR 0006](../adr/0006-module-structure.md), amendment). `presentation/shell` has two public files because it serves two kinds of caller:
  - `index.ts` is the interface for feature components and loads Vue: `useQuery`, `useCommand`, `useStream`, `useSettings`, `useSettingsStatus`, `useAppEvents`, `useMessages`, `useRoute`, `useNavigate`, `useHistory`, `useModal`, `useDelayed`, `ErrorNotice`, `NotFoundState` and `mountSurface`.
  - `host.ts` is Vue-free, for code at plugin load (`bootstrap`, the Obsidian adapters, `app-surface.ts`): `releaseAll`, `loadSurface`, `memoryNavigation` and the types `SurfaceDefinition`, `ViewNavigation`, `MemoryNavigation`, `ModuleScreens`, `ScreenLoader`, `SurfaceLoader`. The shell's own `screens.ts` (the settings screen) is a third Vue-free file, for `app-surface.ts`.

### A surface

`mountSurface(root, runtime, { surface, navigation, elements })` creates one Vue app per view. `surface` is a `SurfaceDefinition` (`appSurface` in the plugin), `navigation` the view's route (see [Navigation](#navigation)); tests pass `content` to mount a single component instead of the frame.

- The app mounts into an element appended to `root`, beside a portal element for modals and popovers. Both live in `root.ownerDocument`, so a pop-out window keeps its dialogs. The caller makes them (`elements: { host, portal }`): `ShellView` with Obsidian's `contentEl.createDiv()`, the tests and the harness with `createElement`. Presentation creates no DOM element itself, because the directory's scan flags `createElement` (`obsidianmd/prefer-create-el`) and refuses a disable comment for that rule.
- `bindHostTheme(root)` mirrors `theme-dark`/`theme-light` from the owner document's body to `dark`/`light` on `root`.
- `app.config.errorHandler` routes render errors to `reportDefect`.
- The returned close is idempotent. It runs every release even if one throws, then rethrows the first error.

### Navigation

Decision record: [ADR 0008](../adr/0008-navigation-and-view-state.md). One registered view type; each open view has its own Vue app and its own route.

```mermaid
sequenceDiagram
  participant O as Obsidian
  participant V as ShellView
  participant N as MemoryNavigation
  participant S as Surface
  O->>V: onOpen, the surface mounts on the start route
  O->>V: setState(state), a restored layout or openRoute
  V->>N: first state: reset(route). Later states: navigate(route)
  N-->>S: onChange, the screen switches in the same task
  S->>N: navigate, back or forward from the frame or a screen
  N-->>V: onChange
  V->>O: requestSaveLayout
  O->>V: getState()
  V-->>O: { route } for workspace.json
```

- **Routes are data.** A route is a plain object with a `name` and the parameters its screen needs. The shell owns the settings route, `settingsRoute(sections)` (`src/application/shell/routes.ts`): `{ name: "settings", section }` with one of the sections the modules contribute (`COMMUNITIES_SECTION` in `src/application/communities/routes.ts`, `DATA_ISSUES_SECTION` in `src/application/notes/routes.ts`); the modules' manifests list them (`sections`, with an `order`); `src/application/routes.ts` derives `SETTINGS_SECTIONS`, `Route = Schema.Union([settingsRoute(SETTINGS_SECTIONS), ...routeSchemasOf(APP_MODULES)])` and `appRoutes = routesOf(Route, start)`. A module with a screen of its own adds its route schema to its manifest's `routes`. `decode` never throws: an unknown name, a missing or broken parameter (an unknown section too) or no object at all gives the start route. `equals` compares by value. The start is `{ name: "settings", section: "communities" }` until the overview exists.
- **The surface definition.** `src/presentation/app-surface.ts` composes `appSurface` from the modules' `screens.ts` (`MODULE_SCREENS`): `appRoutes`, a screen loader per route name (`settings` loads the shell's `SettingsScreen`), the settings sections (`sections`: per `SettingsSection` its `SettingsSectionPart` with `label` from the catalog, the lazy `component` and an optional `badge`), the modules' navigation entries (label from the catalog, icon) and the frame's context area (`communitiesFrame.context`, the community switch). Each module's `screens.ts` is typed `ModuleScreens<"<module>">`, by the routes and sections of its manifest, so a route without a screen or a section without a part fails typecheck in the module. A route whose `screen` returns `undefined` shows `NotFoundState`; a screen can show it too (it is exported) when its record is gone. Tests build their own definition with test routes (`tests/support/surface.ts`).
- **The settings screen** (`SettingsScreen.vue`, ADR 0008, amendment 22.11.2026): a labelled `<nav>` (`frame.settingsSections`) with one button per section, `aria-current="page"` and a bar on the current one, each in the tab order, in a row that wraps; below it the current section. With a single section there is no navigation; a section without a part shows not-found. The route outlet keys the screen by its name, so it stays mounted across its sections and the chosen entry keeps the focus; the section remounts. The communities module contributes the community list, the notes module „Datenprobleme“ with a badge that counts its notes. The frame's entry „Einstellungen“ is the shell's (`frameMenu`): it opens the first section, today the communities, and is the current page on every section.
- **The view owns the route.** `ShellView.getState()` returns `{ route }`, so the route is in `workspace.json`; `setState()` decodes it. The surface gets a `ViewNavigation` (`current`, `history`, `navigate`, `back`, `forward`, `onChange`) and never imports `obsidian`. `useRoute()`, `useNavigate()` and `useHistory()` (`canGoBack`, `canGoForward`, `back`, `forward`) read and change it.
- **A fixed tab with its own history** ([ADR 0008](../adr/0008-navigation-and-view-state.md), amendment). `ShellView.navigation` is `false`, so a file opened while the plugin tab is active (`getLeaf(false)`, a plain click in the file explorer) opens in another tab. Obsidian's leaf history records only navigable views, so each view keeps its own history in memory: `RouteHistory` and its steps `historyAt`, `visit`, `stepBack`, `stepForward` in `src/application/shell/history.ts` (plain data, at most `HISTORY_LIMIT` = 50 steps back), held by `memoryNavigation` (`src/presentation/shell/routing.ts`). A navigation pushes the current route onto the back stack and clears the forward stack; one to the current route pushes nothing. Every change of the route asks Obsidian to save the layout. The history is not saved: a restored view starts with an empty one. Obsidian's own back and forward buttons in the view header do nothing for in-plugin navigation; the frame's controls do.
- **A route set from outside.** The first state Obsidian sets on a view (a restored layout, `openRoute` on a new view) is where its history starts. A state set later on the open view (`openRoute` on it) is a navigation, so the frame's back control returns from it.
- **Opening from outside.** `openRoute(workspace, route?)` (`src/infrastructure/obsidian/shell/open-route.ts`) sets the route in the first open view or in a new tab, and reveals it. Without a route an open view keeps its own. The `open-view` command and the ribbon use it; a feature command passes its route (`{ _tag: "open", route }` in `appCommands`).
- **Restore order.** Obsidian calls `onOpen` before `setState`, so a restored view mounts on the start route and switches to the saved one in the same task, before the next paint.
- **The frame.** `AppFrame.vue` holds a labelled `<nav>` (back and forward icon buttons named from the catalog, the context slot, one button per entry with `aria-current="page"` on the current one) and a labelled `<section>` with the route outlet. The back and forward pair shows once the view's history has a step to go back or forward to; a control with nowhere to go is `aria-disabled` and ignores a click. It is a size container: from 860 px of its own width (design handoff 07) the navigation is a sidebar, below it a row above the content. Below 480 px the route buttons sit in two columns and the navigation and content scroll together. Navigation, overview and source review use larger targets at that width (PBI-33). On touch devices, the bottom of the content can scroll clear of Obsidian's floating toolbar.
- **A specific matter from the overview.** The `matters` route accepts an optional stable `matterId`. With an id, the screen shows that record, opens its history, and focuses the title. Back to the overview uses the next route in the view's own forward history to focus the matching row action again. A missing or ambiguous record uses the existing not-found state.

### Focus, modals and waiting

WCAG 2.2 AA 2.4.3, 3.3.1 and 4.1.3, as the UX review in Obsidian 1.15.1 (22.11.2026) asked:

- **Never `disabled` under the focus.** A control that may hold the focus when it stops working (Save while it saves or a conflict is open, the delete confirmation while it runs, the conflict's apply, the frame's history, the switch's options) says `aria-disabled="true"` and ignores the click; a `disabled` control drops the focus to the page. Nuxt UI's `loading` disables its button, so these show a spinning `i-lucide-loader-circle` instead.
- **Unsaved input** (PBI-72). A record form reports TanStack's `isDirty` to the record screen around it (`useRecordForm` through `provideSheetGuard`/`useSheetGuard`, `src/presentation/notes/sheet-guard.ts`; it reports `false` when it unmounts). While it is dirty, `RecordSheet` passes `dismissible: false` to its `USlideover`, so Escape and a pointer-down (or focus) outside emit `close:prevent` instead of closing; they, the sheet's close control (`v-model:open`) and the form's cancel (`close`) all call `requestClose`, which closes at once without unsaved input and otherwise opens `DiscardInputDialog`: a `UModal` titled „Eingaben verwerfen?“, opened with the focus on „Weiter bearbeiten“ (`data-autofocus`), the safe choice that Escape and a click outside the dialog take too, and the focus then returns to the element it was on; „Verwerfen“ closes the sheet, and the focus goes where any closed sheet sends it. A successful save closes without asking. Not built: restoring input after the view or Obsidian closes (a draft store, design handoff 03), and a question when the route changes while a sheet is open.
- **Modals** (`useModal(open, afterClose)`, `src/presentation/shell/modal.ts`): its result is the `content` prop of a Nuxt UI `Slideover` or `Modal`. The content says `aria-modal="true"`; while it is open the surface's frame is `inert` (`provideModals` in `ShellApp.vue`, which Reka UI 2.11's `hideOthers` only covers with `aria-hidden`); it opens with the focus on the element marked `data-autofocus` (Name in the community sheet, "Abbrechen" in the delete dialog, "Weiter bearbeiten" in the question before discarding); on close Reka's return to the trigger is prevented and `afterClose` decides, because the trigger may be gone by then. Reka keeps the focus trap and Escape.
- **A narrow record sheet** has its own size container because its portal sits outside the frame. The sheet body scrolls within the visual viewport of its owning window when the keyboard shrinks or shifts that viewport at scale 1. The same dialog and form stay mounted while its bounds change. The normal layout applies when the viewport expands or its zoom changes.
- **Where the focus goes after a sheet or dialog** (`useFocusAfter`, `src/presentation/notes/focus-after.ts`, through `useRecordScreen`): to the saved or created card's edit button (else its name heading, `tabindex="-1"`) once the index shows the card, back to the control that opened it on cancel, and to "Gemeinschaft anlegen" once a deleted card has left the list. Cards are keyed by `cardKey` (the id, or the path for a note without an id of its own), so a card survives the rename of its file.
- **A failed submit** shows the `errors.invalid` summary (`role="alert"`) at the top of the form and moves the focus to the first field with `aria-invalid` (a colour: the chosen or first free one). A conflict moves the focus to its heading (`tabindex="-1"`).
- **Required fields** carry `aria-required="true"` (the colours: their `radiogroup`); no asterisk joins a label.
- **Waiting.** `useDelayed(source)` turns true once `source` has been true for 300 ms (`LOADING_DELAY_MS`, design handoff 02, B-NFR-04): the community list's skeleton and the switch's "Wird geladen …" appear only then.

### Device storage

`DeviceStore` (`src/application/shell/ports.ts`) keeps small JSON values per device and vault, never in `data.json`, so Sync does not carry them to another device. The community selection is the first user (see [Communities](#communities)).

- The Obsidian adapter (`src/infrastructure/obsidian/shell/device-store.ts`) uses `app.loadLocalStorage`/`saveLocalStorage` under `weg-manager/<key>`. It stores `{ value }`, because Obsidian clears a key saved with a falsy value; an entry it did not write reads as `undefined`.
- Neither call fails: Obsidian swallows its own storage errors, and a lost value only costs a choice the user makes again. A caller decodes what it reads with its schema.
- `deviceStoreInMemory()` (`src/infrastructure/memory/shell/`) serves the tests and the harness; like every in-memory adapter, nothing in `src/` imports it.

The shell keeps weekly contextual hint dismissals in the same device store. A shared runtime service updates open surfaces when a step is dismissed or Help resets the preference. The hints appear beside intake, follow-up, decisions, sending and handover controls.

PBI-77 adds area hints beside the weekly overview, the source form and the matter history. Each mounted surface registers its available anchors with the shell runtime. The Obsidian view reports activation and window focus, and a restored surface waits for interaction before showing its first hint. The active surface supplies at most one contextual hint. The source form takes precedence over the history while it is open. Step hints pause while an area hint is shown. Help and the palette command reset both device-local preferences for the current vault.

The Help settings section describes the local workflow and links to the Data Issues and Backup sections. The diagnostics preview captures the sanitized report on request. The copy action writes that exact preview to the clipboard.

The notes module contributes the file contract action to Help. It bundles the canonical Markdown contracts and the guide into a ZIP only when requested. It writes the ZIP through `VaultFiles` under the configured workspace folder. The file contracts describe the original note files and remain readable after extraction with a normal editor.

The installable plugin stores the canonical Markdown imports together in one compressed payload inside `main.js`. The lazy Help action expands them in memory. The ZIP entries reproduce the source bytes.

The external editing E2E uses the WDIO worker's Node filesystem API on a synthetic test vault. It verifies the plugin's normal note loading, conflict reconciliation and current sharing evidence against files written by that separate process.

The overview keeps the First Steps card's visibility per device and vault. Progress is derived from the vault's valid communities, matters and assigned active managers. Its actions open existing record forms through a one-time request in the surface's navigation. These requests are consumed after the destination is ready and never enter saved view state.

### Today

`Today` (`src/application/shell/today.ts`, PBI-61, [ADR 0002](../adr/0002-architecture.md), amendment 2026-11-22) is the user's local calendar day, for values derived from it such as "overdue". It is a port of the shell, one field of `AppAdapters` (`today`), built after the logger, so it is part of `ShellServices`. No feature uses it yet.

- **The value.** A `CalendarDay`, `YYYY-MM-DD` text (`src/domain/shell/local-calendar.ts`), the form of a `date` field, so "overdue" is `due < today` as text. The day is the one of Europe/Berlin (`BUSINESS_TIME_ZONE`, PBI-09 criterion 3, owner decision 2026-11-26), wherever the machine is, not UTC's: at 23:30 UTC it is already the next day in Berlin. The domain takes the zone as an IANA name (`localDay(time, zone)`, `untilNextLocalMidnight(time, zone)`, through `Intl.DateTimeFormat`), so the rule never depends on the process's `TZ`; the Obsidian adapter's clock gives Europe/Berlin (a test hands in another clock and zone). A zone `Intl` rejects (`Etc/Unknown`), or one that cannot be read, counts as the platform's default zone (`undefined` in the domain's `TimeZone`), so the first look cannot fail the runtime's Layer and with it the plugin load.
- **The service.** `current` reads the clock each time and, when it finds a new day, publishes it before it returns; `changes` emits the current day first, then each new day once (also a day back, after the clock was set back). Use cases `today` and `todayChanges` are the pair `useStream` takes. `makeToday(read)` is the rule both adapters share: a read and its publish are one step (`SubscriptionRef.modifySomeEffect`), so an older day never follows a newer one.
- **The Obsidian adapter** (`todayLayer(plugin)`, `src/infrastructure/obsidian/shell/today.ts`) keeps one window timer at a time, set to the next local midnight (`untilNextLocalMidnight`: 23 or 25 hours across a daylight saving change, 01:00 where a change skips midnight) but never more than `DAY_CHECK_MAX_MS` (one minute) away. A timer counts awake time, not the clock: after a change of the system clock or a sleep across midnight, the next look within a minute publishes the new day, and a read of `current` is right at once. The delay of up to one minute for a view that follows `changes` is accepted (owner decision, 2026-11-22); no further work. `plugin.register` clears the timer synchronously in Obsidian's `unload()`, and the scope's finalizer clears it when the runtime is disposed, also after a failed or aborted bootstrap. A defect in a look goes to `reportDefect`, also one while the next look is planned: the timer is then set for `DAY_CHECK_MAX_MS`, so it keeps running.
- **The in-memory adapter** (`memoryToday(day)`, `src/infrastructure/memory/shell/`) holds a day that `set` replaces; each service built from it publishes the new day at once. `testAdapters({ today })` starts it on a fixed day, the harness on the browser's day when the page loads.
- **Tests.** Both adapters pass `tests/support/shell/contract-today.ts`. The Obsidian adapter uses a manual clock with separate awake time (`tests/support/shell/manual-clock.ts`). Tests cover consecutive midnights, repeated polls on the same day, clock changes, a nine-hour sleep, a change of time zone while running, Berlin's daylight saving day, rejected or unreadable zones, a failed clock read that preserves the timer, unload and scope close. The default `windowClock` tests fake the machine's clock in Kiritimati and Los Angeles to catch a fallback to the machine's calendar. Calendar property tests cover five zones, including São Paulo's skipped midnight and Apia's skipped day (`tests/dom/infrastructure/shell/today.test.ts`). `tests/dom/timers.test.ts` loads and unloads the plugin twice and checks for pending window timers.

### CSS ownership

- `dist/styles.css` is scoped under `.weg-manager-root` by `scripts/scope-css.mjs`. It has no Tailwind preflight, no surviving `@layer`, and prefixed `@keyframes` and `@property` names. `check:dist` verifies all of this, and the size budgets (`main.js` 1,650,000 bytes, `styles.css` 250 KiB). See [ADR 0010](../adr/0010-offline-chat-pilot.md) and [ADR 0011](../adr/0011-contextual-area-hints-bundle-budget.md).
- Mounting adds nothing to `document.head`. Nuxt UI's runtime `colors` and `head` plugins are replaced by sha256-pinned no-ops (`scripts/no-head-plugins.mjs`); the colour roles live in `src/styles/bridge.css`.
- Tailwind scans only `src/presentation` and an explicit list of Nuxt UI component themes, `NUXT_UI_THEMES` and `NUXT_UI_COMPONENTS` in `configs/tailwind-entry.ts`. A newly used Nuxt UI component has to be added there. The file writes the Tailwind entry (`@source`, `@theme`) into `node_modules/.weg-manager/tailwind.css` when the Vite config loads, as Nuxt UI writes `node_modules/.nuxt-ui/ui.css`, and `src/styles/app.css` imports it; so no checked-in stylesheet holds a Tailwind at-rule, which Obsidian's plugin review reports as unknown (`tests/unit/scripts/tailwind-entry.test.ts`).
- **Base reset** (`src/styles/bridge.css`). Obsidian's element rules reach every element on the page. Inside the root, `ol`/`ul`, headings, `p`, `fieldset` and `legend` start from zero and buttons drop Obsidian's chrome (`button:not(svg)`, which weighs (0,1,2) once scoped: above Obsidian's button rules, below every utility). Do not raise these selectors: a utility has to keep winning.
- **Colour tokens** (`src/styles/tokens.css`, [ADR 0002](../adr/0002-architecture.md), amendment 21.11.2026). Components never use a host hue raw for text or a fill. They use Nuxt UI's roles, which `bridge.css` maps to derived tokens:

  | Token | Formula | Nuxt UI role |
  | --- | --- | --- |
  | `--wm-primary-fg`, `--wm-warn-fg`, `--wm-bad-fg`, `--wm-ok-fg` | `color-mix(in oklab, <hue> 55%, var(--text-normal))`, hue `--interactive-accent`, `--text-warning`, `--text-error`, `--text-success` | `--ui-primary`/`secondary`/`info`, `--ui-warning`, `--ui-error`, `--ui-success` |
  | `--wm-primary-fill`, `--wm-warn-fill`, `--wm-bad-fill`, `--wm-ok-fill` | `color-mix(in oklab, <hue> 60%, black)` | the same roles on an element with `wm:text-inverted` (solid variants) |
  | `--wm-on-fill` | `var(--text-on-accent)` | `--ui-text-inverted` |
  | `--wm-line-strong` | `color-mix(in oklab, var(--text-muted) 70%, var(--background-primary))` | `--ui-border-accented` (field and outline-button boundaries) |

  In Obsidian's default theme every text then reaches 4.5:1 on its background (tints and the 75 % hover of a solid button included) and a field boundary 3:1, light and dark; `tests/e2e/specs/appearance.e2e.ts` measures it. `--wm-accent` (the raw accent) is for focus outlines only. Neutral solid (`bg-inverted`) is not covered.
- **Layout.** A flex child that truncates needs `min-w-0` up its chain; long user text wraps (`wrap-break-word`, `hyphens-auto`; the frame sets `lang` to the UI language). The selected community and the current page are marked by shape too (check mark, bar), and the selected community's card says "Aktuell" with a mark.
- Icons are bundled offline. Add new `lucide:*` names to `SHELL_ICONS` in `configs/vite.shared.ts`.

## Communities

The setup route is a full-width screen without a frame menu. The host chooses between setup and the overview for a new view after checking the community index. The manual activation hook can open or reveal setup. Loading the plugin at ordinary Obsidian startup never opens a view.

The community setup service holds the draft and completed writes in its runtime. Review checks the complete batch against live vault files. Confirming rechecks the reviewed values and writes exact note names. Each successful write is kept when a later row fails. Finishing selects the first created community and opens the overview.

The tracer slice (PBI-56): module `communities` in every layer. The worked example in [adding-a-feature.md](adding-a-feature.md) walks through its files.

- **The note type** (`src/domain/communities/community-type.ts`): `weg-manager.community/v1` with `name`, `short_code`, `color`, `kind`, `unit_label`, all required. Each broken value has its own issue code (`name.invalid`, `short-code.invalid`, `color.unknown`, `kind.invalid`, `unit-label.invalid`). The contract page is `docs/contracts/DV-01 - Gemeinschaft v1.md`.
- **Rules** (pure, `src/domain/communities/`): `validateCommunity(input, { others, loaded })` runs the type's field rules through the codec's `check`, then `short-code.taken` and `color.taken`; a value the record already had is not checked, so a duplicate made outside the plugin does not block a save. `duplicateShortCodes` marks such duplicates (`short-code.duplicate`, added by `toCommunityList`). `normalizeShortCode` upper-cases. `kindSuggestions` gives the built-in pairs (from the catalog) and the pairs other communities use. `selectedCommunity` is the selection rule, `selectableIds` its candidates.
- **File name.** The record kit's (see [Records](#records)), with the name as the title and the short code as the fallback: on a name change the file follows while it still carries the old name; a rename that fails logs `communities.rename.failed`.
- **Records and use cases** (`src/application/communities/list.ts`, `use-cases.ts`): `communityRecords = defineRecords({ type: communityType, title: "name", fallbackName: short code, log: "communities", issue, between })` adds an unknown colour's saved text and `short-code.duplicate`; `communityList`/`communityListChanges`, `toCommunityList` and `shownName` are the kit's. `createCommunity(input)` checks `validateCommunity` and creates into `<rootFolder>/Gemeinschaften/`; `updateCommunity(community, input)` lets the short code change like any field (PBI-78), checks the rules and hands `editedValues` to the kit's update; `deleteCommunity` is the kit's remove. Their failures are `InvalidCommunityError { issues }` and the notes module's errors.
- **Selection** (`selection.ts`): `CommunitySelectionService` with `current`, `changes` and `select(id)`; use cases `communitySelection`, `communitySelectionChanges`, `selectCommunity`. It follows the index and applies the rule to the communities without any issue (`selectableIds` over `toCommunityList`, so a duplicate short code counts; ADR 0008, amendment 22.11.2026): the stored community while it is one of them; otherwise the only one, else none, and `choiceNeeded` when two or more can be chosen. A community with an issue is listed with it but never offered or selected. It stores under `community-selection` in the `DeviceStore` the user's choice, and a community the rule selected by itself when no community's id is stored (`isCommunityChoice`), once the index read the vault without a failure, so a second community added later does not drop the selection. A stored community that is gone or has an issue now stays stored, also while the rule selects the only other one, and counts again when its note returns or is repaired (Sync re-creating the file, broken YAML for a moment); only the user's choice replaces it. Not ready until the index is.
- **Presentation** (`src/presentation/communities/`): `CommunitySettings.vue` (the section of the settings screen, on `useRecordScreen`), `CommunityForm.vue` (create and edit; its rules are `use-community-form.ts` on `useRecordForm`: `validateCommunity`, the first free colour, the kind suggestions; its buttons stay pinned at the bottom of the sheet; a conflict is the notes module's `ConflictChoice`), `CommunityCard.vue` (with "Aktuell" on the selected one and the notes module's `OpenNoteButton` on a read-only one), `CommunityBadge.vue`, `ColorField.vue` (the first free colour on create, the owner's short code on a taken one, a preview badge), the notes module's `DeleteRecordDialog` with the title „Gemeinschaft löschen“, and `CommunitySwitch.vue` in the frame's context area, whose options are `CommunityOptions.vue`: one `radiogroup` of the communities without issues, with arrow keys, Home and End and one tab stop (handoff CommunityPicker); the focus follows the checked option, never the key, so a key pressed while a choice is saved leaves both together. Colours are custom properties per theme in `src/styles/communities.css`, set by `data-community-color`.

## Contacts

Module `contacts` (PBI-02, first cut of 23.11.2026): people and companies as notes, with a role per community. It has its own screen, route `contacts`, with an entry in the frame's navigation, and no settings section.

- **The note type** (`src/domain/contacts/contact-type.ts`): `weg-manager.contact/v1` with `name`, `kind` (`person` | `company`), `organization_id` (a `reference` to a contact), `roles` (a `list` of `<community id>:<role>` entries, roles from the closed list `CONTACT_ROLES`), `email`, `phone`, `language` (`de` | `de+en`), `private` and `inactive` (checkboxes). Contract page: `docs/contracts/DV-02 - Kontakt v1.md`.
- **Rules** (`src/domain/contacts/rules.ts`): `validateContact(input, { others, communities, loaded })` runs the field rules, a name that fits a file name, then `contactRuleIssues`: at least one role (`roles.missing`), one per community (`roles.duplicate-community`), each in a community that exists (`roles.community-missing`, only with `communities`), an organisation only for a person and only a company (`organization.not-company`), and an owner marked private (`private.missing`). `contactValues` writes a flag only when it is set. `sameNameContacts` finds contacts of the same name for the hint before a save.
- **Records and use cases** (`src/application/contacts/`): `contactRecords = defineRecords({ type, title: "name", fallbackName: "Kontakt", log: "contacts", between })` marks the rules between contacts; `contactList`/`contactListChanges` add `roles.community-missing` against the communities module's list (`Stream.zipLatestWith`). `createContact(input, { newCompany })` and `updateContact(contact, input, { newCompany })` check the rules and, for a person who names a new company, create the company first (the person's roles, `owner` as `third_party`) and link it. There is no delete: a contact is marked `inactive` (owner decision).
- **Presentation** (`src/presentation/contacts/`): `ContactsScreen.vue` (on `useRecordScreen`, inactive contacts hidden behind "Nicht mehr verwendete zeigen"), `ContactCard.vue`, `ContactForm.vue` on `use-contact-form.ts` (an owner role sets `private` and keeps it on with `aria-disabled`), `RolesField.vue` with `RoleRow.vue`, and the small field components `TextField.vue`, `ChoiceField.vue` (native `select`) and `FlagField.vue` (native checkbox). Every record form sits in the notes module's `RecordForm.vue` (summary, fields in its slot, conflict choice, notice, `RecordFormFooter.vue`) and uses its field components `TextField.vue`, `ChoiceField.vue` (native `select`) and `FlagField.vue` (native checkbox).

## Matters

Module `matters` (PBI-05, first cut of 26.11.2026): a matter as a note, found again through search and filters. Its own screen, route `matters`, has an entry in the frame's navigation.

- **The note type** (`src/domain/matters/matter-type.ts`): `weg-manager.matter/v1` with `number`, `community_id` and `responsible_id` (references), `kind` and `status` (closed lists), `topic`, `outcome` (the title: it names the file), `source` (`unknown` is the visible source gap), `next_step`, the dates `promised_on`, `due_on`, `follow_up_on`, `done_on`, and `message_ref`, `link`. Contract page: `docs/contracts/DV-03 - Vorgang v1.md`.
- **Rules** (`src/domain/matters/rules.ts`): `validateMatter(input, { others, loaded })` runs the field rules, then `number.taken`, `outcome.too-long` and the rule between `status` and `done_on`. `nextNumber` is the highest number plus one (owner decision), `duplicateNumbers` finds the numbers a sync doubled. `checkMark(values, today)` computes `overdue` and `ask_for_date`, never stored. `matchesFilter` is the list's search and filter. `shownNumber` writes "AW 041".
- **Records and use cases** (`src/application/matters/`): `matterRecords` marks `number.duplicate` and sorts the newest number first. `createMatter(input)` gives the next number whatever the form held; `updateMatter` lets a number change (to repair a duplicate). There is no delete (ENT-04).
- **Due date** (PBI-09): `due_on` with `due_kind`, `due_source` and `due_checked`; `promiseAge` counts the days since `promised_on`, none when it is unknown. `changeDue` writes the new date and a `new_date` history entry with the earlier date (`previous`, `none` without one) in one write; the form shows status and due date read-only when editing, so they change only through the history panel with a reason.
- **Split and merge** (PBI-06, PBI-07): `domain/matters/lineage.ts` holds `validateSplit`, `validateMerge` and `mergeConflicts` (each field where the duplicate differs; the target's value is the default). `splitMatter` creates the parts with new numbers and `split_from_id`, then closes the source with `split_into_ids`; `mergeMatters` writes the chosen values and `merged_from_ids` to the target and closes the duplicate with `merged_into_id`. Both close the source as obsolete with a `split` or `merge` history entry whose `related` names the other matters. The history panel opens the forms (`use-lineage.ts`); the card shows the lineage by number.
- **To-dos** (PBI-10): a second note type of the `matters` module, `todoType` (`weg-manager.todo/v1`, folder `To-dos`, contract DV-04), kept in the module because the matters screen and a matter's history panel show to-dos and a to-do refers to a matter; two feature modules would import each other. `validateTodo` holds the status rules (waiting: reason and follow-up date; dropped: reason) and the same community of its matter; `todoGroup` sorts into overdue, this week (to Sunday), later and closed; `clarificationList` gives the open and unclear matters no open or waiting to-do carries. `completeTodo` writes only the to-do. The screen's segment switch shows `TodosPanel` with the quick entry (`useQuickTodo`), the clarification list and the groups.
- **Sources** (PBI-11): a third note type of the `matters` module, `sourceType` (`weg-manager.source/v1`, folder `Quellen`, contract DV-05), shown in a matter's history panel. `captureSource` writes each picked original through `VaultFiles` into `Quellen/<short code>/` by the filing rule (`filedName`), never over a file (`freePath` with the paths it plans), then the note with wikilinks to them and the text as its body, and for a move removes each original outside through `LocalFiles`. `plannedPaths` shows the targets before saving. `sourceFiles` resolves each link as Obsidian does (`VaultFiles.resolve`), since Obsidian rewrites a renamed file's link in its shortest form; a link that leads nowhere is shown as missing.
- **Week** (PBI-13): its own module `week` (domain, application, presentation), after `matters`, whose matters, to-dos and sources it reads. `weekBriefing` (domain) is a pure function of the records, the day and the settings `weekStart` and `acuteDays`: at most seven sentences as codes with the ids they name, the deadlines of the next 14 days, the open and waiting to-dos and the coverage. The view computes it with `computed` over the record streams, so it is current on opening and follows every change; nothing runs in the background (K-04). Only the week note `weg-manager.week/v1` (contract DV-06) is stored: `saveWeekText` writes the edited text into its body, refusing (`WeekChangedError`) when the body changed since the form loaded it. The four week settings are plugin-wide settings in the settings tab, each a dropdown within its range.
- **Decision selection** (PBI-14): `decisionSelection` (domain `week`) ranks every open or unclear matter: overdue ones and those due by the acute deadline or the week's end are urgent, outside the budget (`weekDecisions`) and all shown; of the rest the budget's worth over every community are selected, nearest due date first, then the oldest promise, an unknown age last and never 0; the others are the backlog. Like the briefing it is computed in the view and never stored; the regular and urgent candidates can open a decision card with options (PBI-15).
- **History** (`src/domain/matters/history.ts`, `src/application/matters/history.ts`): the section `## Verlauf` of the note's body (ADR 0007, amendment 2026-11-26). `parseHistory`, `formatEntry` and `appendEntry` read and append its list items with inline fields; `validateEntry` and `validateStatusChange` are the rules. `matterHistory` reads it with `NoteStore.readBody`; `addHistoryEntry` and `changeStatus` append through `NoteStore.update(path, change, body)`, the status change with its frontmatter patch in one write.
- **Private content removal** (PBI-27): the board selects a range in a source, manual request or manual note, or selects one linked original. Text removal compares the live note with the preview and writes the edit and the path-free `retention_history` record together. For an original, the application checks current bytes, Markdown backlinks and known attachment fields and amends supported notes before moving the file to local Obsidian trash through `VaultFiles`. The removal and Outbox commands that can create, update or copy attachment references share one permit. Related copies are shown for separate review. See [DV-03](../contracts/DV-03%20-%20Vorgang%20v1.md) and [DV-05](../contracts/DV-05%20-%20Quelle%20v1.md).
- **Reactions** (PBI-23): one matter form lets the board record an acknowledgement, reply, accepted date, partial delivery or confirmed fulfilment from Week and the matter history. The application rechecks the matter, the scope of the linked evidence and the body captured when the board selected that source before appending a history entry. Acceptance records the confirmed promise date and its acceptance day in the same note write. Confirmed fulfilment records the reviewed outcome, evidence and status change in the same write. See [DV-03](../contracts/DV-03%20-%20Vorgang%20v1.md).
- **Presentation** (`src/presentation/matters/`): `MattersScreen.vue` (on `useRecordScreen`; it follows the communities, contacts, selection and `today` streams), `MatterFilters.vue`, `MatterCard.vue` (number with short code, facts, check mark from `today`, the history under it: `MatterHistory.vue` with `HistoryList.vue`, `HistoryEntryForm.vue` and `StatusChangeForm.vue` on `use-history.ts`), `MatterForm.vue` on `use-matter-form.ts` (a new matter starts open in the selected community; its number is shown as "given on save").

### Source capture recovery

PBI-31 retains a submitted source capture per matter in the plugin runtime. The application stores each written vault path and the completed source note before allowing interruption to take effect. Creating the note writes its body and links together. Continuing an interrupted capture starts at the last confirmed step.

After the source is written, only outstanding external removals are retried. The command checks the source from live Markdown bytes, its current matter association and link, and both files. The desktop adapter confines its removals to external regular files with the reviewed bytes. An explicit end leaves all current files in place and releases the session state. The file contract is [DV-05](../contracts/DV-05%20-%20Quelle%20v1.md).

### Offer comparison

PBI-38 opens the lazy `offer-comparison` route from a matter. The matters module owns `weg-manager.offer/v1` under `<rootFolder>/Angebote/`. Each revision refers to its matter, a current third-party contact in the same community and a source assigned to the matter. The comparison keeps work scope and offer revisions distinct and exposes unavailable data. A new revision creates a note with a predecessor reference. See [DV-20](../contracts/DV-20%20-%20Angebot%20v1.md).

Offer writes are serialized locally, including revisions still awaiting publication in the note index. Creating an offer rechecks the selected source against the editor's basis. The explicit preference is an atomic patch on the matter note. It binds the chosen revision, the reason and the reviewed source and offer basis. The command checks those against the live records and compares the stored preference in the matter write. Replacing the preference takes a separate reviewed action; creating a revision preserves the earlier preference.

### Decision cards

PBI-15 adds the `decision-card` note type to the week module's application manifest. `weg-manager.decision-card/v1` lives under `<rootFolder>/Entscheidungskarten/`. The file contract is [DV-07](../contracts/DV-07%20-%20Entscheidungskarte%20v1.md). Up to four option slots use flat fields with a label, optional detail and consequences. A recommendation can name a populated slot. Context evidence, recommendation evidence and the source of an existing resolution are separate typed references. The resolution draft is editable text.

`WeekDecisions` opens the form in a record sheet on the week route. Its first save creates a card for the selected matter. The form starts with that matter's topic, outcome and next step. The record form handles outside edits and keeps input if a save fails. Closing returns focus to the button that opened the sheet. Existing cards open through their matter reference, including a read-only card that can be opened in Obsidian.

`decision-cards.ts` uses the record kit to write notes. A permit serializes card writes across open views. The runtime retains the last saved row while the index holds an earlier version, so immediate reopen and concurrent create use the latest known card. A card cannot be saved with a newly selected source from a different community or an unrelated matter. A guard checks the merged fields within the atomic note write, where an external edit can remove an option or change the card's association.

PBI-16 keeps preparation in the week view until the board member confirms the selected cards. Each card write records the explicit option, optional context note, UTC timestamp and status on the existing note. A batch processes cards independently and reports each outcome. The update checks the loaded association, action state and selected option within the atomic note write, where an external edit can invalidate what the board member reviewed.

Deferral records a local review date. The form suggests the first day of the next configured week, and the decision selection includes a deferred card again on its review date. Reopening makes a confirmed card open and retains its most recent confirmation until the next one. The slot it confirmed keeps its wording while that choice is recorded. These actions leave the related matter notes intact.

### Decision follow-up

PBI-17 stages approved follow-up previews on the existing Week route. A confirmed choice proposes a board to-do, and a message draft needs an explicit recipient and text. The preview uses the recorded option and keeps the board's context note in the to-do. The separate Markdown message draft uses `weg-manager.message-draft/v1` ([DV-08](../contracts/DV-08%20-%20Nachrichtenentwurf%20v1.md)).

The generated notes refer to the decision, confirmation revision, timestamp and option. The same revision has one to-do and at most one draft per recipient. The application compares the reviewed card and recipient at write time. It can resume a partial preparation and reuse successful writes even while metadata is still catching up.

The Week and To-do views derive the state of each generated record from its source decision. A reopened decision calls its current follow-up back for review. New confirmation or withdrawal makes earlier follow-up superseded. The note body and its history stay available.

## Outbox

PBI-26 records classification and explicit disclosure review per source text or resolved original in the source note ([DV-05](../contracts/DV-05%20-%20Quelle%20v1.md)). Disclosure proof binds the exact body or bytes to the current source scope and target. Classification corrections append an audit entry and a new factual review is explicit. The outbox builds its attachment-name clipboard payload from the explicitly chosen eligible subset after rechecking live alias claims and classification. Internal original inspection, authored text copy and historical dispatch documentation have their own existing checks.

PBI-28 adds an anchored `output` route opened from a matter's history. The Outbox module owns the `weg-manager.output/v1` note and reads the recipient, current selection and original proofs in the anchor's community. The preview and saved body use identical literal Markdown with a delimiter longer than any backtick run in the selected material. Selected original paths are stored separately as data. Saving or copying uses the live reviewed basis and the same permit as PBI-27 removal. See [DV-16](../contracts/DV-16%20-%20Ausgabestand%20v1.md).

PBI-29 packages a saved output at its original `as_of` using the same permit. It checks the complete live basis, hashes the exact selected bytes that go into the ZIP, and rechecks the reviewed output before writing through `VaultFiles`. The archive contains plain readable Markdown and only the explicitly selected originals. The shared notes archive encoder validates names and directory collisions before creating a portable ZIP.

PBI-34 and PBI-35 add two lazy routes opened from the Outbox. The quarterly overview reads dated matter history and current factual source text with a disclosure review in the selected community. The board explicitly selects events, including any carryover from before the quarter, and writes both language versions. The shared selection and the exact preview bind the two language confirmations. A save holds the original-retention permit and rechecks the selected live source proofs.

The assembly template is an internal board draft based on explicitly selected decision cards and their current source references in a single community. A short opening lists the agenda items. The Markdown distinguishes proposed resolution wording from any documented resolution evidence. The save command rechecks the selected cards and sources against the preview. Both routes write collision-safe Markdown files through `VaultFiles` under the configured root's `Berichte/` folder. See [DV-18](../contracts/DV-18%20-%20Berichte%20und%20Versammlungsvorlagen%20v1.md).

PBI-18 adds the `outbox` module and route. It groups current individual message drafts by community and recipient. The board names the occasion, chooses the individual drafts and reviews the assembled text. The attachment picker resolves the current originals of sources linked to the included matters. Each attachment is selected explicitly.

A saved `weg-manager.message-bundle/v1` note stores the chosen sources, recipient, body, attachment paths and a copy of the community's optional board profile ([DV-09](../contracts/DV-09%20-%20Sammelentwurf%20v1.md)). Creating a bundle uses the existing decision permit to check that the sources are still current, and a stable preview identity to make retry idempotent. The Clipboard port transfers the reviewed text and the selected attachment names in separate actions. The community profile is edited in the community form.

PBI-19 adds `weg-manager.owner-information/v1` on the same Outbox route ([DV-10](../contracts/DV-10%20-%20Eigent%C3%BCmerinformation%20v1.md)). An owner information draft belongs to one community and holds both editable texts, one review basis and explicitly selected originals. It has a community audience. The recipient list is handled by the board during manual handoff.

The application binds each explicit language review to the note's identity and the same SHA-256 fingerprint of its contents and selected originals. A save that changes the reviewed contents invalidates both proofs. Copying recomputes the fingerprint from live data, including the bytes read through `VaultFiles`, and requires both proofs. The Clipboard port writes exactly the approved text of the chosen language.

PBI-20 records manual dispatches on the same Outbox route. It revalidates the shown source and saves the actual choice of language editions and exact text with the date, channel and recipient in an append-only `weg-manager.dispatch/v1` note ([DV-11](../contracts/DV-11%20-%20Versandbeleg%20v1.md)). The Outbox and each linked matter read that same event. Confirmations have stable identities so their retries converge on one record. A later dispatch is an explicitly selected new event linked to the earlier receipt.

Corrections are separate `weg-manager.dispatch-correction/v1` notes linked by receipt ID and community ([DV-12](../contracts/DV-12%20-%20Versandkorrektur%20v1.md)). Both surfaces present them under the original. Recording and projecting dispatches leaves their source drafts and matter bodies intact.

### Escalation review

PBI-21 adds a review section to the Week screen for open management promises. The presentation reads the Outbox application facade, which projects scoped matter, dispatch, source and assignment records. The board can explicitly classify a receipt per matter in a `weg-manager.escalation-assignment/v1` note ([DV-13](../contracts/DV-13%20-%20Eskalationszuordnung%20v1.md)). The classification includes the actual step and, when communicated, the reply date. One receipt can carry different classifications for different linked matters.

The domain computes the next proposal from the currently applicable confirmed date and the latest eligible actual dispatch. A missing or ambiguous classification is a reason to clarify. A receipt explicitly marked as a regular communication stays visible while the assessment uses the latest remaining receipt. Actual reply dates include their last day, and a date-free stage-one dispatch is eligible for review from its seventh calendar day. For later stages the board supplies the actual reply date. Proposed 14- and 10-day dates apply to future communications. In Week, source confirmation is tied to the evidence shown for that review. Opening or checking the view leaves the notes intact.

PBI-22 records internal approvals and pauses in separate `weg-manager.escalation-decision/v1` notes ([DV-14](../contracts/DV-14%20-%20Eskalationsentscheidung%20v1.md)). Week stages reviewed proposals per community. Confirming a group assigns a shared batch ID and records each selected matter’s result. Acute approval records a reason on its individual decision. Approved steps bind the working week and the evidence digest to the confirmed proposal.

A pause records a reason and the first day for a new review. `supersedes_id` links a new decision to its predecessor. The Week projection applies the latest decision, keeps critical dates visible through a pause and asks for a fresh review at resumption. The matter history reads every scoped decision, including after the matter closes. Approval and pause use only the escalation decision note type for their writes.

PBI-23 checks a newly accepted promise date through its last day. A subsequent assessment uses actual dispatches dated after the acceptance day for its next step. Older receipts remain visible for review. The matter fields and history are part of the evidence read for an internal approval.

## Overview

PBI-24 adds the lazy `overview` route as “Lage” in the frame. The feature reads matters, recorded history and captured sources in the selected community. When the context has no selection, the view shows all communities and labels each result with its community. The next working day comes from `weekStart` and includes the configured weekday itself.

Overview shows deadline data independently of the urgency highlight. Manual urgency writes the scoped fields in [DV-03](../contracts/DV-03%20-%20Vorgang%20v1.md). Portal review compares the presented body in the same `NoteStore.update` callback that checks the current source fields before recording the local review date ([DV-05](../contracts/DV-05%20-%20Quelle%20v1.md)). Unreviewed portal sources and incomplete history reads are visible in the source coverage.

### Handover

PBI-25 confirms up to three focus items and context from the Week view into a new `weg-manager.handover/v1` note ([DV-15](../contracts/DV-15%20-%20%C3%9Cbergabe%20v1.md)). Each focus belongs to one community. A linked matter supplies that community and is checked against the current vault state. One recorded instant supplies the UTC timestamp and the Berlin calendar day. The week module projects the latest confirmed handover for the requested scope and supplies the shared read-only presentation used by Overview.

Overview anchors its activity to the local day of the latest matching confirmation. Entries recorded on that day have their own group because the matter history stores a recording day. Entries from later days appear after the handover. Before the first matching handover the window covers seven local calendar days. Week considers linked focus items in the active community scope within its shared regular decision budget. The explicit overall handover display changes the displayed card. Urgent cases keep their separate priority.

### Period analysis

PBI-36 adds the lazy `period-analysis` route from Overview. It reads the live history and scoped evidence of one community for an inclusive range of occurrence dates. The projection distinguishes acknowledgement, substantive reply, fulfilment and offer-to-resolution lead time. An unambiguous documented pair yields calendar days automatically. The board explicitly chooses an ambiguous pair or identifies documented offer and resolution milestones. The query checks both displayed events against the live dates, wording and sources. Completed pairs belong to the period of the end event. Open intervals are reported separately at the cutoff. The view derives its rows from [DV-03](../contracts/DV-03%20-%20Vorgang%20v1.md) and keeps choices in the current view.

## Offline chat pilot

The `chat` module opens a native chat screen from Help. It previews a prompt, the conversation history being carried forward and exact excerpts from selected notes of one community. The application rebuilds the preview from live notes before dispatch. One active turn per vault streams text through a runtime port. Stopping a turn preserves its partial text. The installable host reports the runtime as unavailable. Tests supply a synthetic stream through the same port.

The chat's explicit desktop runtime check uses a separate read-only port. The Obsidian adapter finds a native executable on the process PATH outside the vault and invokes only `--version` and `auth status` in a temporary directory, with bounded output and execution time. The application returns the detected version and a categorical login status. A subscription login is diagnostic evidence. Billing eligibility and runtime dispatch are separate.

An explicit save writes a Markdown snapshot through `NoteStore` under `<rootFolder>/KI-Gespräche/` ([DV-25](../contracts/DV-25%20-%20KI-Gespr%C3%A4ch%20v1.md)). Native inference, billing verification and the public integration path remain a separate proof. The chat proposes wording while factual edits use the existing record views.

### Private Windows chat pilot

The dedicated `windows-chat-pilot` build adds a second port for a synthetic, text-only request. The application reconstructs the exact reviewed excerpts from the catalog. It requires the operator's account and environment confirmations and reserves one dispatch per plugin load. A cancellation or failed check before dispatch releases the reservation. An open chat view and a view reopened after navigation read the same in-memory receipt, which keeps partial text after cancellation. Explicit download writes the reviewed request and response as literal Markdown text.

The Windows adapter checks the executable, an empty working directory outside the vault, and the login and policy environment. A fixed process invocation sends the reviewed text on standard input and reads bounded text events from standard output. The signed executable and the supported login are preflight evidence. The account holder verifies the Usage Credits setting. The default build uses the offline port and packages from `dist/`. The private bundle carries a marker that the release checker rejects.

## Product feedback

PBI-37 adds the `feedback` module. Its Help contribution opens the lazy `product-feedback` route. The record kit stores a local `weg-manager.product-feedback/v1` note without a community reference. The application appends a versioned reassessment against the current note. See [DV-19](../contracts/DV-19%20-%20Produktfeedback%20v1.md).

The board starts the external copy from an empty draft. The preview and explicit approval bind the exact current text to its feedback record. The Clipboard port handles the confirmed copy action. The note can link to the independently submitted external report.

## Documented invoice balance

The `finance` module opens the `invoice-balance` route from a matter. It uses the same live matter, supplier and source checks as offer comparison. A cost posting records one invoice basis in integer EUR cents. A corrected version references its predecessor and retains the earlier review note. See [DV-21](../contracts/DV-21%20-%20Kostenbuchung%20v1.md).

Manual bank movements record payment status, evidence status and explicit assignments separately. Each assignment identifies a posting revision and the reviewed basis. The view calculates the balance on demand. A missing payable, an unresolved collective payment or a payment awaiting review on a new basis leaves the balance unknown. Correction and cancellation preserve the earlier movement. See [DV-22](../contracts/DV-22%20-%20Kontobewegung%20v1.md).

## Calendar snapshots

PBI-40 opens a calendar preview from the matter history and the to-do card. The `calendar` module reads the selected date and its scope from the existing record. The preview uses a neutral label and an optional user-entered title addition. The export validates the reviewed fields against the live record and writes one local ICS file through `VaultFiles`. A stable opaque identifier binds the record and date kind. A previous local export for another day calls for a manual check in the destination calendar. See [DV-23](../contracts/DV-23%20-%20Kalendermomentaufnahme%20v1.md).

## Repository layout

| Where | What |
| --- | --- |
| `src/`, `tests/` | plugin code; tests (`unit`, `dom`, `e2e`, `support`) and the browser harness (`tests/harness/`) |
| `scripts/` | build, check and release scripts run by npm scripts |
| `configs/` | tool configs that take an explicit path: Vite (plugin, harness, probe, shared), Vitest (+ Stryker variant), Stryker, fallow, the scanner lint, `tsconfig.{app,node,base}.json`. Each resolves paths from the repository root. |
| `docs/` | product concept, backlog, contracts, ADRs and these guides (see `docs/README_DOCS.md`) |
| root | files a tool or Obsidian only finds there |

These files stay at the root on purpose:
- `manifest.json` and `versions.json`: Obsidian reads them there.
- `package.json` and `.npmrc`: npm reads them there.
- `.nvmrc`, `.editorconfig`, `.gitattributes`, `.gitignore`: tools and git read them there.
- `tsconfig.json`: editors look for it there. It references the configs in `configs/`.
- `eslint.config.mjs`: flat-config file patterns resolve from its own folder, and editors look for it at the root.
- `.prettierrc.json` and `.prettierignore`: editors search upward from each file.
- `.oxlintrc.json`: oxlint resolves `ignorePatterns` and per-path `overrides` relative to its config file. Moved into `configs/`, the layer import bans silently stopped applying; a planted violation passed.
