import { computed, shallowRef, watch } from "vue";
import {
  escalationDecisionState,
  readEscalationApprovalBasis,
  type EscalationApprovalBasis,
  type EscalationCase,
  type EscalationDecision,
  type ReviewedEscalation,
} from "../../application/outbox";
import { assessEscalation } from "../../domain/outbox";
import type { CalendarDay } from "../../domain/shell";
import { useQuery } from "../shell";

type Context = {
  readonly entry: EscalationCase;
  readonly decisions: readonly EscalationDecision[];
  readonly checked: boolean;
  readonly revision: number;
  readonly weekOf: CalendarDay;
};

export const useEscalationBasis = (context: Context) => {
  const query = useQuery(readEscalationApprovalBasis);
  const basis = shallowRef<EscalationApprovalBasis>();
  const state = computed(() =>
    escalationDecisionState(context.entry, context.decisions, basis.value),
  );
  const paused = computed(() => state.value.kind === "paused");
  const proposal = computed(() => assessEscalation(context.entry.evidence, true));
  const previouslyApproved = computed(() =>
    context.decisions.some((decision) => decision.values.action !== "pause"),
  );
  const needsBasis = computed(
    () =>
      !paused.value &&
      proposal.value.kind === "suggest" &&
      (context.checked || previouslyApproved.value),
  );
  let version = 0;
  watch(
    [() => context.entry.evidenceKey, () => context.revision, () => context.weekOf, needsBasis],
    async () => {
      const requested = ++version;
      basis.value = undefined;
      if (!needsBasis.value) return;
      const result = await query.run(context.entry);
      if (requested !== version || result._tag !== "success") return;
      if (result.value.weekOf === context.weekOf) basis.value = result.value;
    },
    { immediate: true },
  );
  const reviewed = computed<ReviewedEscalation | undefined>(() => {
    const current = basis.value;
    if (
      !context.checked ||
      current === undefined ||
      paused.value ||
      state.value.kind === "approved"
    )
      return undefined;
    if (proposal.value.kind !== "suggest" || proposal.value.stage !== current.stage)
      return undefined;
    return { entry: context.entry, basis: current, sourceReviewed: true };
  });
  return {
    state,
    paused,
    reviewed,
    pending: computed(() => needsBasis.value && query.pending.value),
    message: computed(() =>
      needsBasis.value && context.checked ? query.message.value : undefined,
    ),
  };
};
