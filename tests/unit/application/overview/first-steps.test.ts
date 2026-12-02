import { Effect, Stream } from "effect";
import { describe, expect, it } from "vitest";
import { communityList, communityListChanges } from "../../../../src/application/communities";
import { contactList } from "../../../../src/application/contacts";
import { matterList } from "../../../../src/application/matters";
import { firstStepsProgress } from "../../../../src/application/overview/first-steps";
import {
  AW,
  FOLDER,
  communityId,
  communityNote,
  contactNote,
  matterNote,
} from "../../../support/matters/fixture";
import { testRuntime } from "../../../support/runtime";

describe("first steps progress (PBI-76)", () => {
  it("counts a matter and manager across the vault while using the selected community for the next action", async () => {
    const host = testRuntime();
    const other = communityId(102);
    host.notes.seed("Gemeinschaften/A.md", communityNote(101, { short_code: "AW" }));
    host.notes.seed(
      "Gemeinschaften/B.md",
      communityNote(102, { short_code: "BG", color: "violet" }),
    );
    host.notes.seed("Kontakte/Verwaltung.md", contactNote(201, AW, { roles: [`${AW}:manager`] }));
    host.notes.seed(
      "Kontakte/Inaktiv.md",
      contactNote(202, other, { inactive: true, roles: [`${other}:manager`] }),
    );
    host.notes.seed(`${FOLDER}/Ein Vorgang.md`, matterNote(5));
    try {
      await host.vaultReady();
      await host.runtime.runPromise(
        Stream.runHead(Stream.filter(communityListChanges, (list) => list.ready)),
      );
      const inputs = await host.runtime.runPromise(
        Effect.all({ communities: communityList, contacts: contactList, matters: matterList }),
      );
      expect(firstStepsProgress(inputs, other)).toEqual({
        community: other,
        matterDone: true,
        managerDone: true,
        selectedManager: false,
      });
    } finally {
      await host.runtime.dispose();
    }
  });
});
