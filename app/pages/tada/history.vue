<script setup lang="ts">
/**
 * /tada/history — redirects directly to /tada, where the full Ta-Da! history
 * is now always visible inline beneath the capture card.
 */
definePageMeta({
  layout: "default",
});

await navigateTo("/tada", { replace: true });
</script>

<template>
  <div />
</template>
