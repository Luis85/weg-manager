<script setup lang="ts">
import UButton from "@nuxt/ui/components/Button.vue";
import { computed, shallowRef, useTemplateRef } from "vue";
import { communityList, communityListChanges } from "../../../application/communities";
import { contactList, contactListChanges, shownName } from "../../../application/contacts";
import { GOOGLE } from "../../../application/google";
import {
  AGENDA,
  QUARTERLY,
  messageBundleList,
  messageBundleListChanges,
  outboxCandidates,
  outboxCandidatesChanges,
  type MessageBundle,
} from "../../../application/outbox";
import { messageBundleType } from "../../../domain/outbox";
import { canReceiveDecisionDraft } from "../../../domain/week";
import { RecordSheet, cardKey, useRecordScreen } from "../../notes";
import { ErrorNotice, useMessages, useNavigate, useStream } from "../../shell";
import type { DispatchIntent } from "../dispatch-intent";
import { groupDrafts, type DraftGroup } from "../group";
import OutboxBundleCard from "./OutboxBundleCard.vue";
import OutboxBundleForm from "./OutboxBundleForm.vue";
import OutboxDispatchSection from "./OutboxDispatchSection.vue";
import OutboxOwnerInformation from "./OutboxOwnerInformation.vue";
import OutboxSuggestions from "./OutboxSuggestions.vue";

const { outbox: t, google } = useMessages();
const navigate = useNavigate();
const root = useTemplateRef<HTMLElement>("root");
const candidates = useStream(outboxCandidates, outboxCandidatesChanges);
const bundles = useStream(messageBundleList, messageBundleListChanges);
const communities = useStream(communityList, communityListChanges);
const contacts = useStream(contactList, contactListChanges);
const groups = computed(() => groupDrafts(candidates.value));
const active = shallowRef<DraftGroup>();
const intent = shallowRef<DispatchIntent>();
const dirty = shallowRef(false);
const screen = useRecordScreen({
  type: messageBundleType,
  list: () => bundles.value,
  root: () => root.value ?? undefined,
  additionalDirty: () => dirty.value,
});
const { editing, failure, loadingShown, empty, retry, close, saved } = screen;
const begin = (group: DraftGroup) => {
  active.value = group;
  screen.create();
};
const community = (bundle: MessageBundle) => {
  const row = communities.value.records.find(({ id }) => id === bundle.values.community_id);
  return row?.values.name ?? row?.fileName ?? t.unknownCommunity;
};
const recipient = (bundle: MessageBundle) => {
  const row = contacts.value.records.find(({ id }) => id === bundle.values.recipient_id);
  return row?.editable === true && canReceiveDecisionDraft(row.values, bundle.values.community_id)
    ? shownName(row)
    : t.unknownRecipient;
};
</script>

<template>
  <div ref="root" class="wm:flex wm:flex-col wm:gap-4" data-testid="outbox-screen">
    <h2 class="wm:text-lg wm:font-semibold">{{ t.route }}</h2>
    <div class="wm:flex wm:flex-wrap wm:gap-2">
      <UButton variant="outline" data-testid="quarterly-open" @click="navigate(QUARTERLY)">
        {{ t.quarterly.title }}
      </UButton>
      <UButton variant="outline" data-testid="agenda-open" @click="navigate(AGENDA)">
        {{ t.agenda.title }}
      </UButton>
      <UButton variant="outline" data-testid="google-open" @click="navigate(GOOGLE)">
        {{ google.title }}
      </UButton>
    </div>
    <ErrorNotice v-if="failure" :message="failure" :handlers="{ retry }" />
    <p v-if="loadingShown" role="status" class="wm:text-sm wm:text-muted">{{ t.loading }}</p>
    <OutboxSuggestions
      :groups="groups"
      :active-key="active?.key"
      :ready="bundles.ready"
      @begin="begin"
    />
    <section class="wm:flex wm:flex-col wm:gap-2" :aria-label="t.bundles">
      <h3 class="wm:text-base wm:font-semibold">{{ t.bundles }}</h3>
      <p v-if="empty" class="wm:text-sm wm:text-muted">{{ t.noBundles }}</p>
      <ul class="wm:flex wm:flex-col wm:gap-2">
        <OutboxBundleCard
          v-for="bundle in bundles.records"
          :key="cardKey(bundle)"
          :bundle="bundle"
          :community="community(bundle)"
          :recipient="recipient(bundle)"
          :data-card-key="cardKey(bundle)"
          @dispatch="intent = $event"
        />
      </ul>
    </section>
    <OutboxOwnerInformation :communities="communities.records" @dispatch="intent = $event" />
    <OutboxDispatchSection :communities="communities.records" :intent="intent" />
    <RecordSheet :title="t.compose" :state="screen">
      <template #body>
        <OutboxBundleForm
          v-if="active && editing"
          :group="active"
          @save="saved"
          @cancel="close"
          @dirty="dirty = $event"
        />
      </template>
    </RecordSheet>
  </div>
</template>
