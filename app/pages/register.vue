<script setup lang="ts">
import { useToast } from "~/composables/useToast";
import {
  GOOGLE_MESSAGES,
  useGoogleSignIn,
  type GoogleStatus,
} from "~/composables/useGoogleSignIn";

definePageMeta({
  layout: "default",
  auth: false,
});

const router = useRouter();
const { error: showError, success: showSuccess } = useToast();

const username = ref("");
const email = ref("");
const password = ref("");
const confirmPassword = ref("");
const isLoading = ref(false);

// Check if any users exist - if not, skip email requirement
const requireEmail = ref(true);
onMounted(async () => {
  try {
    const response = await $fetch<{ hasUsers: boolean }>("/api/auth/has-users");
    requireEmail.value = response.hasUsers;
  } catch {
    // Default to requiring email if check fails
    requireEmail.value = true;
  }
});

const { loadStatus, continueWithGoogle } = useGoogleSignIn();
const google = ref<GoogleStatus | null>(null);
const isGoogleBusy = ref(false);
onMounted(async () => {
  google.value = await loadStatus();
});

async function startGoogle() {
  if (!google.value?.clientId) return;
  isGoogleBusy.value = true;
  const result = await continueWithGoogle(google.value.clientId, "login");
  if (result === "leaving") return;
  isGoogleBusy.value = false;
  if (result === "signed_in") await navigateTo("/");
  // The login page holds the "create or connect" step
  else if (result === "new") await navigateTo("/login?google=new");
  else if (GOOGLE_MESSAGES[result]) showError(GOOGLE_MESSAGES[result]);
}

async function handleRegister() {
  // Validation
  if (!username.value || !password.value) {
    showError("Username and password are required");
    return;
  }

  if (requireEmail.value && !email.value) {
    showError("Email is required");
    return;
  }

  if (password.value !== confirmPassword.value) {
    showError("Passwords do not match");
    return;
  }

  isLoading.value = true;

  try {
    await $fetch("/api/auth/register", {
      method: "POST",
      body: {
        username: username.value,
        email: email.value || undefined,
        password: password.value,
      },
    });

    showSuccess("Account created! Redirecting...");
    if (typeof window !== "undefined" && window.umami) {
      window.umami.track("sign_up");
    }
    setTimeout(() => {
      router.push("/");
    }, 500);
  } catch (err: unknown) {
    const fetchError = err as {
      data?: { data?: { error?: { message?: string } } };
      statusMessage?: string;
    };
    const errorMessage = fetchError?.data?.data?.error?.message ?? fetchError?.statusMessage ?? "Registration failed";
    showError(errorMessage);
  } finally {
    isLoading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center px-4 py-12">
    <div class="max-w-md w-full space-y-8">
      <!-- Header -->
      <div class="text-center">
        <h1 class="text-4xl font-bold text-stone-800 dark:text-stone-100 mb-2">
          Join Ta-Da! ⚡
        </h1>
        <p class="text-stone-600 dark:text-stone-400">
          Start celebrating what you do, not chasing what you don't.
        </p>
      </div>

      <div v-if="google?.enabled">
        <GoogleButton :busy="isGoogleBusy" @click="startGoogle" />
        <p class="mt-6 text-center text-sm text-stone-500 dark:text-stone-400">
          or choose a password
        </p>
      </div>

      <!-- Registration Form -->
      <form
        class="mt-8 space-y-6 bg-white dark:bg-stone-800 p-8 rounded-xl border border-stone-200 dark:border-stone-700"
        @submit.prevent="handleRegister"
      >
        <div class="space-y-4">
          <!-- Username -->
          <div>
            <label
              for="username"
              class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1"
            >
              Username
            </label>
            <input
              id="username"
              v-model="username"
              type="text"
              autocomplete="username"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              required
              class="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg focus:ring-2 focus:ring-tada-500 focus:border-transparent bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              placeholder="your-username"
            >
          </div>

          <!-- Email -->
          <div>
            <label
              for="email"
              class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1"
            >
              Email {{ requireEmail ? '' : '(optional)' }}
            </label>
            <input
              id="email"
              v-model="email"
              type="email"
              autocomplete="email"
              :required="requireEmail"
              class="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg focus:ring-2 focus:ring-tada-500 focus:border-transparent bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              placeholder="you@example.com"
              aria-describedby="email-hint"
            >
            <p id="email-hint" class="mt-1 text-sm text-stone-600 dark:text-stone-400">
              So you can reset your password if you forget it.
            </p>
          </div>

          <!-- Password -->
          <div>
            <label
              for="password"
              class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1"
            >
              Password
            </label>
            <input
              id="password"
              v-model="password"
              type="password"
              autocomplete="new-password"
              required
              class="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg focus:ring-2 focus:ring-tada-500 focus:border-transparent bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              placeholder="••••••••"
            >
          </div>

          <!-- Confirm Password -->
          <div>
            <label
              for="confirmPassword"
              class="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1"
            >
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              required
              class="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg focus:ring-2 focus:ring-tada-500 focus:border-transparent bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              placeholder="••••••••"
            >
          </div>
        </div>

        <!-- Submit Button -->
        <button
          type="submit"
          :disabled="isLoading"
          class="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-tada-600 hover:bg-tada-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-tada-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {{ isLoading ? "Creating account..." : "Create Account" }}
        </button>

        <!-- Login Link -->
        <div class="text-center">
          <button
            type="button"
            class="text-sm text-tada-600 hover:text-tada-700 dark:text-tada-400 dark:hover:text-tada-300"
            @click="router.push('/login')"
          >
            Already have an account? Log in
          </button>
        </div>
      </form>

      <!-- Info Footer -->
      <p class="text-center text-xs text-stone-500 dark:text-stone-400">
        By creating an account, you agree to our
        <NuxtLink to="/terms" class="text-tada-600 hover:text-tada-700">Terms</NuxtLink>
        and
        <NuxtLink to="/privacy" class="text-tada-600 hover:text-tada-700">Privacy Policy</NuxtLink>
      </p>
    </div>
  </div>
</template>
