// The public face of the shell's application layer (ADR 0006): other modules, other layers and the
// composition files import only this.
export {
  addAreaHint,
  dismissAreaHint,
  removeAreaHint,
  resetHints,
  setAreaHintSurfaceActive,
  visibleAreaHint,
  visibleAreaHintChanges,
  type AreaHintKind,
  type AreaHintTarget,
} from "./area-hints";
export type { CommandAction, PluginCommand } from "./commands";
export { reportDefect, reportUnexpected } from "./defects";
export { buildDiagnostics } from "./diagnostics";
export {
  ClipboardError,
  ReadOnlySettingsError,
  StorageError,
  VaultReadError,
  type UpdateSettingsError,
} from "./errors";
export { EventBus, EventBusLive } from "./event-bus";
export type { ShellEvents } from "./events";
export { ISSUES_URL, PRODUCT_NAME, type Language, type ShellCatalog } from "./i18n/catalog";
export { toLoggedError } from "./logged-error";
export { LoggerLive, type LoggerOptions } from "./logger";
export {
  Clipboard,
  DeviceStore,
  HostInfo,
  Incidents,
  LogSink,
  Logger,
  Messages,
  Notifier,
  SettingsStore,
  type DeviceValue,
  type LogEntry,
} from "./ports";
export { shellModule } from "./module";
export { historyAt, stepBack, stepForward, visit, type RouteHistory } from "./history";
export {
  HELP_SECTION,
  SETTINGS,
  routesOf,
  settingsRoute,
  type RouteLike,
  type Routes,
  type SettingsRoute,
} from "./routes";
export type { ShellServices } from "./services";
export {
  hiddenWeekHints,
  hiddenWeekHintsChanges,
  hideAllWeekHints,
  hideWeekHint,
  type WeekHintStep,
} from "./week-hints";
export { SettingsService, SettingsServiceLive, type SettingsStatus } from "./settings-service";
export { Today, makeToday, today, todayChanges } from "./today";
export {
  copyDiagnostics,
  copyDiagnosticsText,
  setLogLevel,
  setWeekSettings,
  type WeekSettingKey,
} from "./use-cases";
export {
  describeDefect,
  describeShellError,
  forClosedView,
  type UserMessage,
  type UserMessageAction,
} from "./user-messages";
