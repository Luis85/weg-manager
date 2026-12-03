import {
  computed,
  defineAsyncComponent,
  inject,
  shallowRef,
  watch,
  type App,
  type Component,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from "vue";
import type { Catalog } from "../../application/messages";
import type { Route } from "../../application/routes";
import type { RouteHistory, RouteLike } from "../../application/shell";
import type { SurfaceDefinition, ViewNavigation } from "./routing";

type CreateRoute = Extract<Route, { name: "contacts" | "matters" }>;
type CreateRequest = { readonly route: CreateRoute["name"]; readonly community: string };

/** The routing of one surface. It is typed by `RouteLike` here; the composables narrow it. */
type SurfaceRouting = {
  readonly definition: SurfaceDefinition<RouteLike>;
  readonly route: Readonly<ShallowRef<RouteLike>>;
  readonly history: Readonly<ShallowRef<RouteHistory<RouteLike>>>;
  readonly navigate: (route: RouteLike) => void;
  readonly createRequest: ShallowRef<CreateRequest | undefined>;
  readonly back: () => void;
  readonly forward: () => void;
  /** The async component of each route name, created once per surface. */
  readonly screenOf: (route: RouteLike) => Component | undefined;
  /** The settings screen's sections, each with its async components, created once per surface. */
  readonly sections: readonly SettingsSection[];
  readonly context: Component | undefined;
  readonly help: readonly Component[];
};

/** One section of the settings screen, as `SettingsScreen` shows it. */
type SettingsSection = {
  readonly id: string;
  readonly label: (catalog: Catalog) => string;
  readonly component: Component;
  readonly badge: Component | undefined;
};

/** One entry of the frame's navigation, as `AppFrame` shows it. */
export type FrameEntry = {
  readonly label: string;
  readonly icon: string;
  readonly current: boolean;
  select(): void;
};

const ROUTING_KEY: InjectionKey<SurfaceRouting> = Symbol("weg-manager/routing");

/**
 * Gives one surface its routing: route and history start at the view's and follow every change
 * the view reports. Returns the release that stops following the view.
 */
export const provideRouting = <R extends RouteLike>(
  app: App,
  definition: SurfaceDefinition<R>,
  navigation: ViewNavigation<R>,
): (() => void) => {
  const history = shallowRef<RouteHistory<R>>(navigation.history());
  const route = shallowRef<R>(history.value.current);
  const createRequest = shallowRef<CreateRequest>();
  const stop = navigation.onChange((next) => {
    if (createRequest.value?.route !== next.current.name) createRequest.value = undefined;
    history.value = next;
    route.value = next.current;
  });
  const screens = new Map<string, Component>();
  const routing: SurfaceRouting = {
    definition,
    route,
    history,
    navigate: (next) => navigation.navigate(next as R),
    createRequest,
    back: () => navigation.back(),
    forward: () => navigation.forward(),
    screenOf: (next) => {
      const loader = definition.screen(next as R);
      if (loader === undefined) return undefined;
      const known = screens.get(next.name);
      if (known !== undefined) return known;
      const screen = defineAsyncComponent(loader);
      screens.set(next.name, screen);
      return screen;
    },
    context:
      definition.context === undefined ? undefined : defineAsyncComponent(definition.context),
    help: definition.help?.map((load) => defineAsyncComponent(load)) ?? [],
    sections: Object.entries(definition.sections ?? {}).map(([id, part]) => ({
      id,
      label: part.label,
      component: defineAsyncComponent(part.component),
      badge: part.badge === undefined ? undefined : defineAsyncComponent(part.badge),
    })),
  };
  app.provide(ROUTING_KEY, routing);
  return stop;
};

/** The routing of the surface the component lives in. */
export const useRouting = (): SurfaceRouting => {
  const routing = inject(ROUTING_KEY);
  if (routing === undefined) throw new Error("useRouting() outside a mounted surface");
  return routing;
};

/** The route of the view this component is shown in; it changes on every navigation. */
export const useRoute = <R extends RouteLike = Route>(): Readonly<ShallowRef<R>> =>
  useRouting().route as Readonly<ShallowRef<R>>;

/**
 * Navigates the view this component is shown in. The view's own history records the step, unless
 * the route is the current one.
 */
export const useNavigate = <R extends RouteLike = Route>(): ((route: R) => void) =>
  useRouting().navigate;

/** Opens a form within this surface once. The request is never stored in Obsidian's view state. */
export const useOpenRecordCreate = () => {
  const routing = useRouting();
  return (route: CreateRoute, community: string) => {
    routing.createRequest.value = { route: route.name, community };
    routing.navigate(route);
  };
};

/** Receives the request once the destination has loaded the records needed by its form. */
export const useRecordCreateRequest = (
  route: CreateRequest["route"],
  ready: () => boolean,
  open: (community: string) => void,
): void => {
  const { createRequest } = useRouting();
  watch(
    [createRequest, ready],
    ([request, settled]) => {
      if (!settled || request?.route !== route) return;
      createRequest.value = undefined;
      open(request.community);
    },
    { immediate: true },
  );
};

export type ViewHistory = {
  readonly canGoBack: Readonly<Ref<boolean>>;
  readonly canGoForward: Readonly<Ref<boolean>>;
  readonly forwardRoute: Readonly<Ref<Route | undefined>>;
  back(this: void): void;
  forward(this: void): void;
};

/** The history of the view this component is shown in: kept per view, in memory. */
export const useHistory = (): ViewHistory => {
  const { history, back, forward } = useRouting();
  return {
    canGoBack: computed(() => history.value.back.length > 0),
    canGoForward: computed(() => history.value.forward.length > 0),
    forwardRoute: computed(() => history.value.forward[0] as Route | undefined),
    back,
    forward,
  };
};
