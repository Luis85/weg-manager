// The entry of the shell's presentation for feature components (ADR 0006). It loads Vue, so code
// that runs at plugin load imports `host.ts` instead.
export { default as AreaHint } from "./components/AreaHint.vue";
export { default as ErrorNotice } from "./components/ErrorNotice.vue";
export { default as HelpRouteLink } from "./components/HelpRouteLink.vue";
export { default as NotFoundState } from "./components/NotFoundState.vue";
export { default as SettingsScreen } from "./components/SettingsScreen.vue";
export { default as WeekHint } from "./components/WeekHint.vue";
export { mountSurface } from "./mount";
export { useSurfaceWindow } from "./surface-activity";
export {
  useHistory,
  useNavigate,
  useOpenRecordCreate,
  useRecordCreateRequest,
  useRoute,
} from "./navigation";
export { useCommand, useMessages, useQuery, type UseCaseFn } from "./runtime/use-runtime";
export { useAppEvents, useSettings, useSettingsStatus, useStream } from "./runtime/use-stream";
export { useDelayed } from "./delay";
export { useModal } from "./modal";
export type { ModuleScreens } from "./routing";
export type AreaHintHandle = { markUsed(): void };
