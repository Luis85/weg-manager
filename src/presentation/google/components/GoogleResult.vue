<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, nextTick, useTemplateRef } from "vue";
import { resolveGoogleAttempt, type GoogleAttempt } from "../../../application/google";
import { ErrorNotice, useCommand, useMessages } from "../../shell";
import GoogleDriveResults from "./GoogleDriveResults.vue";

const props = defineProps<{ attempt: GoogleAttempt; community: string | undefined }>();
const emit = defineEmits<{ updated: [] }>();
const t = useMessages().google;
const resolve = useCommand(resolveGoogleAttempt);
const heading = useTemplateRef<HTMLHeadingElement>("heading");
const current = computed(() => resolve.value.value ?? props.attempt);
const isMail = computed(() => current.value.service === "gmail");
const canReconcile = computed(
  () => current.value.status === "unknown" || current.value.status === "partial",
);
const resultStatus = computed(() => {
  const { status } = current.value;
  if (isMail.value) return t.status[status];
  if (status === "manually-sent") return t.manuallyShared;
  return status === "manually-not-sent" ? t.manuallyMissing : t.status[status];
});
const guidance = computed(() => (isMail.value ? t.unknownSend : t.unknownDrive));
const found = computed(() => (isMail.value ? t.sent : t.driveShared));
const missing = computed(() => (isMail.value ? t.notSent : t.driveMissing));
const primaryReference = computed(() => current.value.messageId ?? current.value.reference);
const serviceReference = computed(() => current.value.messageId && current.value.reference);
const gmailConfirmed = computed(() => isMail.value && current.value.status === "confirmed");
const reconcile = async (resolution: "sent" | "not-sent") => {
  const result = await resolve.run(current.value, resolution);
  if (result._tag !== "success") return;
  emit("updated");
  void nextTick(() => heading.value?.focus());
};
</script>

<template>
  <section
    class="wm:flex wm:min-w-0 wm:flex-col wm:gap-2 wm:rounded-md wm:border wm:border-default wm:p-3 wm:wrap-anywhere"
    data-testid="google-result"
  >
    <h4 ref="heading" tabindex="-1" class="wm:text-sm wm:font-semibold">
      {{ current.title }} · {{ t.services[current.service] }}
    </h4>
    <p class="wm:text-sm wm:text-muted">
      {{ current.account }} · {{ community ?? current.community }} · {{ current.stamp }}
    </p>
    <p class="wm:text-sm">{{ t.recipients }} {{ current.recipients.join(", ") }}</p>
    <p role="status" class="wm:text-sm wm:font-semibold" data-testid="google-result-status">
      {{ resultStatus }}
    </p>
    <code v-if="primaryReference" class="wm:text-xs" data-testid="google-result-reference">
      {{ primaryReference }}
    </code>
    <code v-if="serviceReference" class="wm:text-xs" data-testid="google-service-reference">{{
      serviceReference
    }}</code>
    <p v-if="gmailConfirmed" class="wm:text-sm">
      {{ t.gmailConfirmed }}
    </p>
    <div v-if="canReconcile" class="wm:flex wm:flex-col wm:gap-2">
      <p class="wm:text-sm">{{ guidance }}</p>
      <div class="wm:flex wm:flex-wrap wm:gap-2">
        <UButton
          type="button"
          variant="outline"
          :label="found"
          :disabled="resolve.pending.value"
          data-testid="google-found"
          @click="reconcile('sent')"
        />
        <UButton
          type="button"
          variant="outline"
          :label="missing"
          :disabled="resolve.pending.value"
          data-testid="google-not-found"
          @click="reconcile('not-sent')"
        />
      </div>
    </div>
    <GoogleDriveResults v-if="!isMail" :attempt="current" />
    <ErrorNotice v-if="resolve.message.value" :message="resolve.message.value" />
  </section>
</template>
