<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { shallowRef } from "vue";
import { copyGoogleLink, type GoogleAttempt } from "../../../application/google";
import { ErrorNotice, useCommand, useMessages } from "../../shell";

const props = defineProps<{ attempt: GoogleAttempt }>();
const t = useMessages().google;
const copy = useCommand(copyGoogleLink);
const copied = shallowRef(false);
const copyLink = async (link: string | undefined) => {
  if (link === undefined) return;
  copied.value = false;
  const result = await copy.run(props.attempt, link);
  copied.value = result._tag === "success";
};
</script>

<template>
  <ul class="wm:flex wm:flex-col wm:items-start wm:gap-2">
    <li v-for="(file, index) in attempt.files" :key="index" class="wm:min-w-0 wm:text-sm">
      <p v-if="file.target">
        {{ t.targetFolder }} · {{ t.transferStatus[file.target.status] }}
        <code>{{ file.target.reference }}</code>
      </p>
      <p>
        {{ file.name }} · {{ t.upload }} · {{ t.transferStatus[file.upload] }}
        <code>{{ file.reference }}</code>
      </p>
      <ul>
        <li v-for="permission in file.permissions" :key="permission.recipient">
          {{ permission.recipient }} · {{ t.transferStatus[permission.status] }}
        </li>
      </ul>
      <UButton
        v-if="file.link"
        type="button"
        variant="outline"
        :label="t.copy"
        :loading="copy.pending.value"
        data-testid="google-copy-link"
        @click="copyLink(file.link)"
      />
    </li>
  </ul>
  <ErrorNotice v-if="copy.message.value" :message="copy.message.value" />
  <p v-if="copied" role="status" class="wm:text-sm">{{ t.copied }}</p>
</template>
