<script setup lang="ts">
import {
  GOOGLE_MESSAGES,
  useGoogleSignIn,
  type GoogleStatus,
} from "~/composables/useGoogleSignIn";

/** Settings → Account: connect or disconnect Google */
const status = defineModel<GoogleStatus | null>("status", { required: true });

const { loadStatus, continueWithGoogle } = useGoogleSignIn();
const { success: showSuccess, error: showError } = useToast();
const route = useRoute();
const isBusy = ref(false);

async function report(result: string) {
  if (result === "connected") {
    showSuccess("Google connected. You can log in with it from now on.");
    status.value = await loadStatus();
  } else if (GOOGLE_MESSAGES[result]) {
    showError(GOOGLE_MESSAGES[result]);
  }
}

// Back from Google on the website
onMounted(async () => {
  const result = route.query["google"];
  if (typeof result !== "string") return;
  await report(result);
  await navigateTo(
    { path: route.path, hash: route.hash, query: {} },
    { replace: true },
  );
});

async function connect() {
  if (!status.value?.clientId) return;
  isBusy.value = true;
  const result = await continueWithGoogle(status.value.clientId, "connect");
  if (result === "leaving") return;
  await report(result);
  isBusy.value = false;
}

async function disconnect() {
  isBusy.value = true;
  try {
    await $fetch<unknown>("/api/auth/google", { method: "DELETE" });
    status.value = await loadStatus();
    showSuccess("Google disconnected.");
  } catch {
    showError("Couldn't disconnect Google. Please try again.");
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <div v-if="status?.enabled" class="p-4">
    <p class="text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
      Google
    </p>
    <template v-if="status.connected">
      <p class="text-sm text-stone-600 dark:text-stone-400">
        Connected<template v-if="status.connectedEmail">
          as {{ status.connectedEmail }}</template>.
      </p>
      <button
        v-if="status.hasPassword"
        type="button"
        :disabled="isBusy"
        class="mt-2 text-sm underline text-stone-600 dark:text-stone-400 disabled:opacity-50"
        @click="disconnect"
      >
        Disconnect Google
      </button>
      <p v-else class="mt-1 text-xs text-stone-500 dark:text-stone-400">
        To disconnect it, set a password first.
      </p>
    </template>
    <template v-else>
      <p class="text-xs text-stone-500 dark:text-stone-400 mb-3">
        Log in with Google instead of your password. Ta-Da! sees your name and
        email address, nothing else.
      </p>
      <GoogleButton label="Connect Google" :busy="isBusy" @click="connect" />
    </template>
  </div>
</template>
