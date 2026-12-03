<script setup lang="ts">
import { PRODUCT_FEEDBACK } from "../../../application/feedback";
import { HelpRouteLink, useMessages } from "../../shell";

const t = useMessages().feedback;
</script>

<template>
  <HelpRouteLink
    :title="t.title"
    :description="t.help"
    :label="t.open"
    test-id="help-open-product-feedback"
    :route="PRODUCT_FEEDBACK"
  />
</template>
