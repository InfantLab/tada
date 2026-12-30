<script setup lang="ts">
import {
  useGoogleSignIn,
  type GoogleStatus,
} from "~/composables/useGoogleSignIn";

/** Account settings: plan, email, Google, password, log out */
interface SettingsUser {
  id: string;
  username: string;
  timezone: string;
  email?: string;
  emailVerified?: boolean;
}

const currentUser = defineModel<SettingsUser>("user", { required: true });

const { success: showSuccess, error: showError } = useToast();
const isCloudMode = useRuntimeConfig().public.isCloudMode;

const googleStatus = ref<GoogleStatus | null>(null);
const { loadStatus } = useGoogleSignIn();
onMounted(async () => {
  googleStatus.value = await loadStatus();
});

// People who joined through Google have no password until they set one
const needsFirstPassword = computed(
  () => !!googleStatus.value?.connected && !googleStatus.value.hasPassword,
);

const isLoggingOut = ref(false);
const showPasswordForm = ref(false);

// Password change state
const passwordForm = ref({
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});
const isChangingPassword = ref(false);
const passwordError = ref<string | null>(null);
const passwordSuccess = ref(false);

// Email state
const emailForm = ref({
  email: "",
});
const isUpdatingEmail = ref(false);
const emailError = ref<string | null>(null);
const emailSuccess = ref(false);

watch(
  () => currentUser.value.email,
  (email) => {
    if (email) emailForm.value.email = email;
  },
  { immediate: true },
);

// Change password function
async function changePassword() {
  passwordError.value = null;
  passwordSuccess.value = false;

  if (!needsFirstPassword.value && !passwordForm.value.currentPassword) {
    passwordError.value = "Current password is required";
    return;
  }

  if (!passwordForm.value.newPassword) {
    passwordError.value = "New password is required";
    return;
  }

  if (passwordForm.value.newPassword.length < 8) {
    passwordError.value = "New password must be at least 8 characters";
    return;
  }

  if (passwordForm.value.newPassword !== passwordForm.value.confirmPassword) {
    passwordError.value = "Passwords do not match";
    return;
  }

  isChangingPassword.value = true;

  try {
    await $fetch<unknown>("/api/auth/change-password", {
      method: "POST",
      body: {
        currentPassword: passwordForm.value.currentPassword || undefined,
        newPassword: passwordForm.value.newPassword,
      },
    });

    passwordSuccess.value = true;
    if (googleStatus.value) googleStatus.value.hasPassword = true;
    passwordForm.value = {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    };
  } catch (err: unknown) {
    console.error("Password change failed:", err);
    if (err && typeof err === "object" && "data" in err) {
      const errorData = err.data as { statusMessage?: string };
      passwordError.value = errorData.statusMessage || "Password change failed";
    } else {
      passwordError.value = "Password change failed. Please try again.";
    }
  } finally {
    isChangingPassword.value = false;
  }
}

// Update email function
async function updateEmail() {
  emailError.value = null;
  emailSuccess.value = false;

  const email = emailForm.value.email?.trim();
  if (!email) {
    emailError.value = "Email is required";
    return;
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    emailError.value = "Please enter a valid email address";
    return;
  }

  isUpdatingEmail.value = true;

  try {
    const result = await $fetch<{
      success: boolean;
      message: string;
      emailVerified: boolean;
    }>("/api/auth/update-email", {
      method: "POST",
      body: { email },
    });

    emailSuccess.value = true;

    // Update current user state
    if (currentUser.value) {
      currentUser.value.email = email;
      currentUser.value.emailVerified = result.emailVerified;
    }

    showSuccess(result.message);
  } catch (err: unknown) {
    console.error("Email update failed:", err);
    if (err && typeof err === "object" && "data" in err) {
      const errorData = err.data as { statusMessage?: string };
      emailError.value = errorData.statusMessage || "Email update failed";
    } else {
      emailError.value = "Email update failed. Please try again.";
    }
  } finally {
    isUpdatingEmail.value = false;
  }
}

// Logout function
async function logout() {
  if (!confirm("Are you sure you want to log out?")) {
    return;
  }

  isLoggingOut.value = true;
  try {
    await $fetch<unknown>("/api/auth/logout", { method: "POST" });
    navigateTo("/login");
  } catch (error: unknown) {
    console.error("Logout failed:", error);
    showError("Failed to log out. Please try again.");
  } finally {
    isLoggingOut.value = false;
  }
}
</script>

<template>
  <div class="divide-y divide-stone-200 dark:divide-stone-700">
    <SettingsSubscriptionWidget />

    <div class="p-4">
      <div class="flex items-center justify-between mb-2">
        <label
          class="block text-sm font-medium text-stone-700 dark:text-stone-300"
        >
          Email Address
        </label>
        <span
          v-if="currentUser.emailVerified"
          class="px-2 py-1 text-xs font-medium rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 flex items-center gap-1"
        >
          ✓ Verified
        </span>
        <span
          v-else-if="currentUser.email"
          class="px-2 py-1 text-xs font-medium rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
        >
          Unverified
        </span>
      </div>
      <p class="text-xs text-stone-500 dark:text-stone-400 mb-3">
        <template v-if="isCloudMode">
          Required for password recovery and becoming a supporter.
        </template>
        <template v-else>
          Used for password recovery. Optional for self-hosted.
        </template>
      </p>
      <div class="flex gap-2">
        <input
          v-model="emailForm.email"
          type="email"
          placeholder="your@email.com"
          :disabled="isUpdatingEmail"
          class="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-tada-500 disabled:opacity-50 disabled:cursor-not-allowed"
          @keyup.enter="updateEmail"
        />
        <button
          :disabled="isUpdatingEmail || !emailForm.email"
          class="px-4 py-2 bg-tada-600 hover:bg-tada-700 text-stone-900 font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          @click="updateEmail"
        >
          {{ isUpdatingEmail ? "Saving..." : "Save" }}
        </button>
      </div>

      <!-- Email verification section -->
      <div
        v-if="currentUser.email && !currentUser.emailVerified"
        class="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg"
      >
        <p class="text-sm text-amber-800 dark:text-amber-200 mb-2">
          📧 Please verify your email address
        </p>
        <p class="text-xs text-amber-700 dark:text-amber-300 mb-3">
          We've sent a verification link to {{ currentUser.email }}. Click the link in the email to verify.
        </p>
        <NuxtLink
          to="/account"
          class="inline-flex items-center gap-1 text-sm font-medium text-tada-600 dark:text-tada-400 hover:underline"
        >
          Resend verification email
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
          </svg>
        </NuxtLink>
      </div>

      <p
        v-if="emailSuccess"
        class="mt-2 text-sm text-green-600 dark:text-green-400"
      >
        Email updated successfully
      </p>
      <p
        v-if="emailError"
        class="mt-2 text-sm text-red-600 dark:text-red-400"
      >
        {{ emailError }}
      </p>
    </div>

    <SettingsGoogleAccount v-model:status="googleStatus" />

    <!-- Change password: the form stays folded until asked for -->
    <div class="p-4">
      <button
        type="button"
        class="w-full flex items-center justify-between text-sm font-medium text-stone-700 dark:text-stone-300"
        :aria-expanded="showPasswordForm"
        @click="showPasswordForm = !showPasswordForm"
      >
        {{ needsFirstPassword ? "Set a password" : "Change password" }}
        <span class="text-stone-400" aria-hidden="true">{{ showPasswordForm ? "−" : "+" }}</span>
      </button>
      <form v-if="showPasswordForm" class="mt-3" @submit.prevent="changePassword">
        <div class="space-y-3">
          <input
            v-if="!needsFirstPassword"
            v-model="passwordForm.currentPassword"
            type="password"
            placeholder="Current password"
            autocomplete="current-password"
            class="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-tada-500"
          />
          <input
            v-model="passwordForm.newPassword"
            type="password"
            placeholder="New password (min 8 characters)"
            autocomplete="new-password"
            class="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-tada-500"
          />
          <input
            v-model="passwordForm.confirmPassword"
            type="password"
            placeholder="Confirm new password"
            autocomplete="new-password"
            class="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-tada-500"
          />
          <button
            type="submit"
          :disabled="isChangingPassword"
            class="w-full py-2 px-4 bg-tada-600 hover:opacity-90 text-stone-900 font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
            {{ isChangingPassword ? "Saving..." : needsFirstPassword ? "Set Password" : "Change Password" }}
          </button>
          <p
            v-if="passwordSuccess"
            class="text-sm text-green-600 dark:text-green-400"
          >
            Password saved
          </p>
          <p
            v-if="passwordError"
            class="text-sm text-red-600 dark:text-red-400"
          >
            {{ passwordError }}
          </p>
        </div>
      </form>
    </div>

    <button
      :disabled="isLoggingOut"
      class="w-full p-4 text-left text-sm font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors disabled:opacity-50"
      @click="logout"
    >
      🚪 {{ isLoggingOut ? "Logging out..." : `Log out ${currentUser.username}` }}
    </button>
  </div>
</template>
