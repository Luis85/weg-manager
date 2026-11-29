<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef } from "vue";
import type { Community } from "../../../application/communities";
import {
  ownerInformationList,
  ownerInformationListChanges,
  type OwnerInformation,
} from "../../../application/outbox";
import { ownerInformationType } from "../../../domain/outbox";
import { RecordSheet, cardKey, useRecordScreen } from "../../notes";
import { ErrorNotice, useMessages, useStream } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import OwnerInformationCard from "./OwnerInformationCard.vue";
import OwnerInformationForm from "./OwnerInformationForm.vue";

const props = defineProps<{ communities: readonly Community[] }>();
const emit = defineEmits<{ dispatch: [intent: DispatchIntent] }>();
const t = useMessages().outbox;
const root = useTemplateRef<HTMLElement>("root");
const list = useStream(ownerInformationList, ownerInformationListChanges);
const dirty = shallowRef(false);
const screen = useRecordScreen({
  type: ownerInformationType,
  list: () => list.value,
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const { create, edit, editing, empty, failure, retry, close, saved } = screen;
const title = computed(() => (editing.value?.record === undefined ? t.owner.add : t.owner.edit));
const community = (draft: OwnerInformation) => {
  const row = props.communities.find(({ id }) => id === draft.values.community_id);
  return row?.values.name ?? row?.fileName ?? t.unknownCommunity;
};
</script>

<template>
  <section ref="root" class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.owner.section">
    <div class="wm:flex wm:flex-wrap wm:items-center wm:justify-between wm:gap-2">
      <h3 class="wm:text-base wm:font-semibold">{{ t.owner.section }}</h3>
      <UButton
        type="button"
        size="sm"
        color="neutral"
        variant="outline"
        :label="t.owner.add"
        data-focus="add"
        data-testid="outbox-owner-add"
        @click="create"
      />
    </div>
    <ErrorNotice v-if="failure" :message="failure" :handlers="{ retry }" />
    <p v-if="empty" class="wm:text-sm wm:text-muted">{{ t.owner.empty }}</p>
    <ul class="wm:flex wm:flex-col wm:gap-2">
      <OwnerInformationCard
        v-for="draft in list.records"
        :key="cardKey(draft)"
        :draft="draft"
        :community="community(draft)"
        :data-card-key="cardKey(draft)"
        @edit="edit"
        @dispatch="emit('dispatch', $event)"
      />
    </ul>
    <RecordSheet :title="title" :state="screen">
      <template #body>
        <OwnerInformationForm
          v-if="editing"
          :draft="editing.record"
          :communities="communities"
          @saved="saved"
          @cancel="close"
          @dirty="dirty = $event"
        />
      </template>
    </RecordSheet>
  </section>
</template>
