import { describe, expect, it } from "vitest";
import { SETTINGS_SECTIONS, appRoutes } from "../../../src/application/routes";

/** The composed routes every view decodes its state with (ADR 0008). */
describe("appRoutes", () => {
  it.each(["quarterly", "agenda"])("restores the %s report view", (name) => {
    expect(appRoutes.decode({ name })).toEqual({ name });
  });

  it.each(["period-analysis", "product-feedback"])("restores the %s view", (name) => {
    expect(appRoutes.decode({ name })).toEqual({ name });
  });

  it("decodes the setup route for onboarding", () => {
    expect(appRoutes.decode({ name: "setup" })).toEqual({ name: "setup" });
  });

  it("starts on the community settings", () => {
    expect(appRoutes.start).toStrictEqual({ name: "settings", section: "communities" });
  });

  it("decodes the community settings without keys the route does not have", () => {
    expect(appRoutes.decode({ name: "settings", section: "communities", extra: 1 })).toStrictEqual({
      name: "settings",
      section: "communities",
    });
  });

  it("has one settings section per module that contributes one, in the frame's order", () => {
    expect(SETTINGS_SECTIONS).toEqual(["communities", "data-issues", "backup", "help"]);
  });

  it("decodes each settings section, as a stored view state holds it", () => {
    for (const section of SETTINGS_SECTIONS) {
      expect(appRoutes.decode({ name: "settings", section })).toStrictEqual({
        name: "settings",
        section,
      });
    }
  });

  it("falls back to the start route for anything else, the old demo route included", () => {
    expect(appRoutes.decode({ name: "welcome" })).toBe(appRoutes.start);
    expect(appRoutes.decode({ name: "settings", section: "contacts" })).toBe(appRoutes.start);
    expect(appRoutes.decode("settings")).toBe(appRoutes.start);
  });

  it.each(["output", "offer-comparison", "invoice-balance"])(
    "restores %s with a valid matter anchor",
    (name) => {
      const route = { name, matterId: "matter-00000000-0000-4000-8000-000000000001" };
      expect(appRoutes.decode(route)).toEqual(route);
      expect(
        appRoutes.decode({ ...route, matterId: "contact-00000000-0000-4000-8000-000000000001" }),
      ).toBe(appRoutes.start);
    },
  );

  it("restores the matters list or its valid matter anchor", () => {
    const list = { name: "matters" };
    const uuid = "00000000-0000-4000-8000-000000000001";
    const anchored = { ...list, matterId: `matter-${uuid}` };
    expect(appRoutes.decode(list)).toEqual(list);
    expect(appRoutes.decode(anchored)).toEqual(anchored);
    expect(appRoutes.decode({ ...list, matterId: `contact-${uuid}` })).toBe(appRoutes.start);
  });

  it.each(["matter", "todo"])("restores a calendar export for a %s", (type) => {
    const uuid = "00000000-0000-4000-8000-000000000001";
    const route = { name: "calendar-export", recordId: `${type}-${uuid}` };
    expect(appRoutes.decode(route)).toEqual(route);
    expect(appRoutes.decode({ ...route, recordId: `contact-${uuid}` })).toBe(appRoutes.start);
  });
});
