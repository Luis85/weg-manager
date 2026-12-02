import { Layer, Schema } from "effect";
import {
  dispatchCorrectionType,
  dispatchType,
  escalationAssignmentType,
  escalationDecisionType,
  messageBundleType,
  outputType,
  ownerInformationType,
} from "../../domain/outbox";
import { defineModule } from "../module";
import { dispatchWritesLayer } from "./dispatch-recording";
import { OUTBOX_ERROR_TAGS } from "./errors";
import { escalationWritesLayer } from "./escalation-assignments";
import { escalationDecisionWritesLayer } from "./escalation-decision-records";
import { outboxDe } from "./i18n/de";
import { outboxEn } from "./i18n/en";
import { bundleWritesLayer } from "./message-bundles";
import { outputWritesLayer } from "./output-snapshots";
import { ownerInformationWritesLayer } from "./owner-information-records";
import { AgendaRoute, OutboxRoute, OutputRoute, QuarterlyRoute } from "./routes";
import { describeOutboxError } from "./user-messages";

export const outboxModule = defineModule({
  name: "outbox",
  catalog: { de: outboxDe, en: outboxEn },
  errors: { tags: OUTBOX_ERROR_TAGS, describe: describeOutboxError },
  noteTypes: [
    messageBundleType,
    ownerInformationType,
    dispatchType,
    dispatchCorrectionType,
    escalationAssignmentType,
    escalationDecisionType,
    outputType,
  ],
  routes: [Schema.Union([OutboxRoute, OutputRoute, QuarterlyRoute, AgendaRoute])],
  services: Layer.mergeAll(
    bundleWritesLayer,
    ownerInformationWritesLayer,
    dispatchWritesLayer,
    escalationWritesLayer,
    escalationDecisionWritesLayer,
    outputWritesLayer,
  ),
});
