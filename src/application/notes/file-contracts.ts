import { Effect } from "effect";
import { SettingsService } from "../shell";
import { VaultFiles } from "./ports";
import { zipArchive } from "./zip-archive";

/** Saves the bundled file contracts as a standalone documentation package. */
export const saveFileContracts = () =>
  Effect.gen(function* () {
    const { fileContractEntries } = yield* Effect.promise(() => import("./file-contract-sources"));
    const archive = yield* zipArchive(fileContractEntries);
    const { rootFolder } = yield* SettingsService.use(({ current }) => current);
    const path = yield* VaultFiles.use((vault) =>
      vault.write(`${rootFolder}/Dokumentation`, "WEG-Manager-Dateivertraege.zip", archive),
    );
    return { path };
  });
