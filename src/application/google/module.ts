import { Schema } from "effect";
import { googleAttemptType } from "../../domain/google";
import { defineModule } from "../module";
import { describeGoogleError, googleErrorsDe, googleErrorsEn } from "./errors";
import { googleDe } from "./i18n/de";
import { googleEn } from "./i18n/en";
import { googleLayer } from "./session";

export const GOOGLE = { name: "google" } as const;
export const googleModule = defineModule({
  name: "google",
  catalog: {
    de: { ...googleDe, errors: googleErrorsDe },
    en: { ...googleEn, errors: googleErrorsEn },
  },
  routes: [Schema.Struct({ name: Schema.Literal(GOOGLE.name) })],
  errors: { tags: { GooglePilotError: true }, describe: describeGoogleError },
  noteTypes: [googleAttemptType],
  services: googleLayer,
});
