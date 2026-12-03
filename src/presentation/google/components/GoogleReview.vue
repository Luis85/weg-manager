<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { onMounted, useTemplateRef } from "vue";
import type { GooglePreview } from "../../../application/google";
import { useMessages } from "../../shell";

defineProps<{ preview: GooglePreview; busy: boolean }>();
const emit = defineEmits<{ confirm: [] }>();
const t = useMessages().google;
const heading = useTemplateRef<HTMLHeadingElement>("heading");
onMounted(() => heading.value?.focus());
</script>

<template>
  <section
    class="wm:flex wm:min-w-0 wm:flex-col wm:items-start wm:gap-3 wm:rounded-md wm:border wm:border-default wm:p-3"
    data-testid="google-preview"
  >
    <h3 ref="heading" tabindex="-1" class="wm:text-sm wm:font-semibold">{{ t.preview }}</h3>
    <dl class="wm:grid wm:grid-cols-[auto_1fr] wm:gap-x-3 wm:gap-y-1 wm:text-sm wm:wrap-anywhere">
      <dt>{{ t.account }}</dt>
      <dd>{{ preview.account }}</dd>
      <dt>{{ t.community }}</dt>
      <dd>{{ preview.community }}</dd>
      <dt>{{ t.audience }}</dt>
      <dd>{{ preview.recipientLabel }}</dd>
      <dt>{{ preview.service === "gmail" ? t.to : t.recipients }}</dt>
      <dd>{{ preview.recipients.join(", ") }}</dd>
      <template v-if="preview.cc.length">
        <dt>{{ t.cc }}</dt>
        <dd>{{ preview.cc.join(", ") }}</dd>
      </template>
      <template v-if="preview.bcc.length">
        <dt>{{ t.bcc }}</dt>
        <dd>{{ preview.bcc.join(", ") }}</dd>
      </template>
      <template v-if="preview.service === 'gmail'">
        <dt>{{ t.subject }}</dt>
        <dd>{{ preview.title }}</dd>
      </template>
    </dl>
    <pre
      v-if="preview.text"
      class="wm:whitespace-pre-wrap wm:wrap-anywhere wm:text-sm"
      v-text="preview.text"
    />
    <ul class="wm:text-sm wm:wrap-anywhere">
      <li v-for="entry in preview.files" :key="entry.path">{{ entry.name }}</li>
    </ul>
    <p v-if="preview.service === 'drive'" class="wm:text-sm">{{ t.driveTerms }}</p>
    <UButton
      type="button"
      :disabled="busy"
      :loading="busy"
      :label="preview.service === 'gmail' ? t.send : t.share"
      :data-testid="preview.service === 'gmail' ? 'google-send' : 'google-share'"
      @click="emit('confirm')"
    />
  </section>
</template>
