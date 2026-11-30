import { Layer } from "effect";
import {
  dispatchCorrectionType,
  dispatchType,
  escalationAssignmentType,
  escalationDecisionType,
  messageBundleType,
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
import { ownerInformationWritesLayer } from "./owner-information-records";
import { OutboxRoute } from "./routes";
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
  ],
  routes: [OutboxRoute],
  services: Layer.mergeAll(
    bundleWritesLayer,
    ownerInformationWritesLayer,
    dispatchWritesLayer,
    escalationWritesLayer,
    escalationDecisionWritesLayer,
  ),
});
