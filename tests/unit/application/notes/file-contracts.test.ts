import { readFileSync, readdirSync } from "node:fs";
import { Effect } from "effect";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { appServicesLayer } from "../../../../src/application/app-services-layer";
import { saveFileContracts } from "../../../../src/application/notes";
import { testAdapters } from "../../../support/adapters";

const ROOT = "Beirat/Arbeitsbereich";
const BASE_NAME = "WEG-Manager-Dateivertraege";
const PACKAGE = `${ROOT}/Dokumentation/${BASE_NAME}.zip`;
const SOURCE = new URL("../../../../docs/", import.meta.url);

const fixture = () => {
  const { adapters, files } = testAdapters({ store: { initial: { rootFolder: ROOT } } });
  const layer = appServicesLayer(adapters, { language: "de", developmentMode: false });
  return { files, run: () => Effect.runPromise(saveFileContracts().pipe(Effect.provide(layer))) };
};

describe("file contract package", () => {
  it("writes the complete canonical contracts and guide in the configured vault folder", async () => {
    const { files, run } = fixture();
    const unrelated = "Privat/Notiz.md";
    files.seed(unrelated, Uint8Array.of(10, 11));
    await expect(run()).resolves.toEqual({ path: PACKAGE });
    expect(files.paths()).toEqual([PACKAGE, unrelated].toSorted());
    const bytes = files.bytes(PACKAGE);
    if (bytes === undefined) throw new Error("Missing file contract package.");
    const zip = unzipSync(bytes);
    const documents = readdirSync(new URL("contracts/", SOURCE))
      .filter((name) => name.endsWith(".md"))
      .map((name) => `contracts/${name}`);
    expect(Object.keys(zip).toSorted()).toEqual(["Dateivertraege.md", ...documents].toSorted());
    for (const path of documents) {
      expect(zip[path]).toEqual(Uint8Array.from(readFileSync(new URL(path, SOURCE))));
    }
    expect(zip["Dateivertraege.md"]).toEqual(
      Uint8Array.from(readFileSync(new URL("contracts-guide.md", SOURCE))),
    );
  });

  it("preserves an existing ZIP and saves a separate copy", async () => {
    const { files, run } = fixture();
    files.seed(PACKAGE, Uint8Array.of(10, 11));
    const next = `${ROOT}/Dokumentation/${BASE_NAME} (2).zip`;
    await expect(run()).resolves.toEqual({ path: next });
    expect(files.paths()).toEqual([PACKAGE, next].toSorted());
    expect(files.bytes(PACKAGE)).toEqual(Uint8Array.of(10, 11));
  });
});
