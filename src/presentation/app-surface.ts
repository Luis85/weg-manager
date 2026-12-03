import { APP_MODULES, type AppModuleName } from "../application/modules";
import { SETUP } from "../application/communities";
import {
  SETTINGS_SECTIONS,
  appRoutes,
  type Route,
  type SettingsSection,
} from "../application/routes";
import { calendarScreens } from "./calendar/screens";
import { communitiesScreens } from "./communities/screens";
import { contactsScreens } from "./contacts/screens";
import { feedbackScreens } from "./feedback/screens";
import { financeScreens } from "./finance/screens";
import { googleScreens } from "./google/screens";
import { mattersScreens } from "./matters/screens";
import { weekScreens } from "./week/screens";
import { notesScreens } from "./notes/screens";
import { outboxScreens } from "./outbox/screens";
import { overviewScreens } from "./overview/screens";
import type {
  ModuleScreens,
  ScreenLoader,
  SettingsSectionPart,
  SurfaceDefinition,
} from "./shell/host";
import { shellScreens } from "./shell/screens";

/**
 * The screens of every module, by its name (ADR 0006, amendment 2026-11-22): each module's
 * `screens.ts`, which loads its components lazily, so bootstrap can import this file at plugin
 * load without loading Vue. Typecheck fails until every module of `APP_MODULES` has its entry,
 * and each entry until it has a screen for each of its module's routes and a part for each of its
 * settings sections.
 */
export const MODULE_SCREENS: { readonly [Name in AppModuleName]: ModuleScreens<Name> } = {
  shell: shellScreens,
  notes: notesScreens,
  communities: communitiesScreens,
  contacts: contactsScreens,
  matters: mattersScreens,
  week: weekScreens,
  outbox: outboxScreens,
  overview: overviewScreens,
  feedback: feedbackScreens,
  finance: financeScreens,
  calendar: calendarScreens,
  google: googleScreens,
};

/** The modules' screens in module order (`APP_MODULES`). */
const parts = APP_MODULES.map(({ name }): ModuleScreens<AppModuleName> => MODULE_SCREENS[name]);

/**
 * The frame has one context area (the community switch), so at most one module may fill it. A
 * second one would otherwise be dropped without a word; this throws at plugin load instead, and
 * `tests/unit/presentation/app-surface.test.ts` fails first. The type of `ModuleScreens` cannot
 * say "only one module" without each module declaring what the others do.
 */
export const frameContextOf = (
  modules: readonly { readonly name: string; readonly context?: ScreenLoader | undefined }[],
): ScreenLoader | undefined => {
  const filling = modules.filter((module) => module.context !== undefined);
  if (filling.length > 1) {
    const names = filling.map((module) => module.name);
    throw new Error(
      `the frame has one context area, but the modules ${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""} each define \`context\` in their screens.ts`,
    );
  }
  return filling[0]?.context;
};

// Each route name and each section id belongs to one module, whose entry has its part (typed
// above); merged, they cover `Route` and `SettingsSection`. The casts only name the merge.
const screens = Object.fromEntries(parts.flatMap((part) => Object.entries(part.screens))) as {
  readonly [Name in Route["name"]]: ScreenLoader;
};
const sectionParts = Object.fromEntries(parts.flatMap((part) => Object.entries(part.sections))) as {
  readonly [Section in SettingsSection]: SettingsSectionPart;
};

/** The frame has one context area; the module that fills it (the community switch). */
const context = frameContextOf(
  APP_MODULES.map(({ name }) => ({ name, context: MODULE_SCREENS[name].context })),
);

/**
 * What every view of the plugin shows (ADR 0008): the app's routes, their screens, the settings
 * screen's sections in the order of `SETTINGS_SECTIONS`, the frame's navigation and its context
 * area, composed from the modules' parts. It holds no rule of its own.
 */
export const appSurface: SurfaceDefinition<Route> = {
  ...appRoutes,
  screen: (route) => screens[route.name],
  showNavigation: (route) => route.name !== SETUP.name,
  menu: parts.flatMap((part) => part.menu ?? []).toSorted((a, b) => a.order - b.order),
  ...(context === undefined ? {} : { context }),
  help: parts.flatMap((part) => (part.help === undefined ? [] : [part.help])),
  sections: Object.fromEntries(SETTINGS_SECTIONS.map((id) => [id, sectionParts[id]])),
};
