<script setup lang="ts">
/** Push notifications for the Android app. Browsers have their own controls below. */
const { error: showError } = useToast();
const { isSupported, isSubscribed, isLoading, error, subscribe, unsubscribe } =
  useNativePush();

watch(error, (message) => {
  if (message) showError(message);
});

const enabled = computed({
  get: () => isSubscribed.value,
  set: (on: boolean) => {
    void (on ? subscribe() : unsubscribe());
  },
});
</script>

<template>
  <SettingsToggle
    v-if="isSupported"
    v-model="enabled"
    label="Push notifications"
    description="Rhythm reminders and messages on this phone"
    :disabled="isLoading"
  />
</template>
