<script setup lang="ts">
import {
  GOOGLE_MESSAGES,
  useGoogleSignIn,
  type GoogleStatus,
} from "~/composables/useGoogleSignIn";

definePageMeta({
  layout: "default",
});

const username = ref("");
const email = ref("");
const password = ref("");
const confirmPassword = ref("");
const isLoading = ref(false);
const error = ref<string | null>(null);
const mode = ref<"login" | "register">("login");
const route = useRoute();

// iPhones have no install prompt, so point to the steps
const showInstallLink = ref(false);
onMounted(() => {
  const isAppleTouch =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isInstalled = window.matchMedia("(display-mode: standalone)").matches;
  showInstallLink.value = isAppleTouch && !isInstalled;
});

// Where to go after login. Only paths inside the app are followed.
function goToDestination() {
  const target = route.query["redirect"];
  const isInternalPath =
    typeof target === "string" && /^\/(?![/\\])/.test(target);
  // The browser keeps the #section through the redirect to this page
  return navigateTo(isInternalPath ? `${target}${route.hash ?? ""}` : "/");
}

// ─── Continue with Google ───────────────────────────────────────────────────
const { loadStatus, continueWithGoogle } = useGoogleSignIn();
const google = ref<GoogleStatus | null>(null);
const isGoogleBusy = ref(false);
// "choose": Google knows them, we don't. "connect": logging in to link the two.
const googleStep = ref<"none" | "choose" | "connect">("none");
const googleUsername = ref("");
const pendingEmail = computed(
  () => google.value?.pending?.email ?? "your Google account",
);

async function showGoogleResult(result: unknown) {
  if (result === "new") {
    google.value = await loadStatus();
    if (google.value?.pending) {
      googleUsername.value = google.value.pending.suggestedUsername;
      googleStep.value = "choose";
    } else {
      error.value = "That took a while. Please continue with Google again.";
    }
  } else if (typeof result === "string") {
    error.value = GOOGLE_MESSAGES[result] ?? null;
  }
}

onMounted(async () => {
  google.value = await loadStatus();
  await showGoogleResult(route.query["google"]);
});

async function startGoogle() {
  if (!google.value?.clientId) return;
  error.value = null;
  isGoogleBusy.value = true;
  const target = route.query["redirect"];
  const result = await continueWithGoogle(
    google.value.clientId,
    "login",
    typeof target === "string" ? target : "/",
  );
  if (result === "leaving") return;
  isGoogleBusy.value = false;
  if (result === "signed_in") goToDestination();
  else await showGoogleResult(result);
}

async function createWithGoogle() {
  error.value = null;
  isLoading.value = true;
  try {
    await $fetch<unknown>("/api/auth/google/register", {
      method: "POST",
      body: {
        username: googleUsername.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    });
    window.umami?.track("sign_up");
    goToDestination();
  } catch (err: unknown) {
    const data = (err as { data?: { statusMessage?: string } }).data;
    error.value = data?.statusMessage || "Couldn't create your account";
  } finally {
    isLoading.value = false;
  }
}

function connectExisting() {
  error.value = null;
  mode.value = "login";
  googleStep.value = "connect";
}

// The login itself worked, so a problem here is reported without blocking it
async function connectAfterLogin() {
  const { success: showSuccess, error: showError } = useToast();
  try {
    const { result } = await $fetch<{ result: string }>(
      "/api/auth/google/connect",
      { method: "POST" },
    );
    if (result === "connected") {
      showSuccess("Google connected. Use it to log in next time.");
    } else {
      showError(GOOGLE_MESSAGES[result] ?? "Couldn't connect Google.");
    }
  } catch {
    showError("You're logged in, but Google didn't connect. Try from Settings.");
  }
}

// Always show the toggle.
const hasUsers = ref(true);

// Resolve the API base URL the same way debug-auth does — bypasses the
// $fetch plugin so this works regardless of plugin initialisation state.
function resolveApiBase(): string {
  const cfg = useRuntimeConfig();
  const raw = String(cfg.public.apiBaseUrl ?? "");
  const baked = /^https?:\/\//.test(raw) ? raw.replace(/\/+$/, "") : "";
  const isCapacitorWebView =
    typeof window !== "undefined" &&
    window.location.hostname === "app.tada.living";
  const nativeFallback = isCapacitorWebView ? "https://tada.living" : "";
  return baked || nativeFallback || "";
}

onMounted(async () => {
  const base = resolveApiBase();
  console.log("[TADA] login mounted, api base:", base);

  // Check if already authenticated - redirect to home.
  // Use raw fetch to avoid $fetch plugin issues.
  try {
    const url = base ? `${base}/api/auth/session` : "/api/auth/session";
    const res = await fetch(url, { credentials: "include" });
    if (res.ok) {
      const session = await res.json() as { user?: { id: string } | null };
      if (session.user) {
        goToDestination();
        return;
      }
    }
  } catch {
    // Not authenticated, continue
  }
});

async function handleSubmit() {
  error.value = null;

  if (!username.value || !password.value) {
    error.value = "Please fill in all fields";
    return;
  }

  if (mode.value === "register") {
    if (password.value !== confirmPassword.value) {
      error.value = "Passwords do not match";
      return;
    }
    if (password.value.length < 8) {
      error.value = "Password must be at least 8 characters";
      return;
    }
    if (!email.value.trim()) {
      error.value = "Please add your email, so you can reset your password";
      return;
    }
  }

  isLoading.value = true;
  console.log("[TADA] login: submit", mode.value);

  try {
    const base = resolveApiBase();
    const endpoint = mode.value === "login" ? "/api/auth/login" : "/api/auth/register";
    const url = base ? `${base}${endpoint}` : endpoint;
    console.log("[TADA] login: POST →", url);

    // Use raw fetch — bypasses the $fetch plugin entirely, same approach as
    // debug-auth's round-trip test which is known to work in Capacitor.
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: username.value,
        password: password.value,
        ...(mode.value === "register" ? { email: email.value } : {}),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });

    console.log("[TADA] login: response", res.status);

    if (!res.ok) {
      let msg = "Authentication failed";
      try {
        const data = await res.json() as {
          data?: { error?: { message?: string } };
          message?: string;
          statusMessage?: string;
        };
        // statusMessage last: servers that omit it send "Server Error"
        msg =
          data.data?.error?.message ||
          data.message ||
          data.statusMessage ||
          msg;
      } catch { /* non-JSON error body */ }
      throw new Error(msg);
    }

    if (googleStep.value === "connect") await connectAfterLogin();

    console.log("[TADA] login: success, navigating");
    const redirect = useRoute().query["redirect"] as string | undefined;
    navigateTo(redirect || "/");
  } catch (err: unknown) {
    console.error("[TADA] login: error", err);
    error.value = err instanceof Error ? err.message : "Authentication failed";
  } finally {
    console.log("[TADA] login: finally");
    isLoading.value = false;
  }
}
</script>

<template>
  <div
    class="min-h-screen flex items-center justify-center bg-pearl-base dark:bg-cosmic-violet px-4"
  >
    <div class="max-w-md w-full">
      <!-- Logo/Title -->
      <div class="text-center mb-8">
        <img
          src="/icons/tada-logotype.png"
          alt="TA-DA"
          class="h-24 w-auto mx-auto mb-4"
        />
        <p class="text-text-light-secondary dark:text-text-dark-secondary">
          {{
            googleStep === "choose"
              ? "Nearly there"
              : mode === "login"
                ? "Welcome back"
                : "Create your account"
          }}
        </p>
      </div>

      <!-- Auth Form -->
      <div
        class="bg-pearl-mist dark:bg-cosmic-indigo rounded-xl shadow-lg p-8 border border-text-light-muted/20 dark:border-text-dark-muted/20"
      >
        <!-- Google knows them, but no account here is connected yet -->
        <form
          v-if="googleStep === 'choose'"
          class="space-y-6"
          @submit.prevent="createWithGoogle"
        >
          <p class="text-text-light-primary dark:text-text-dark-primary">
            No Ta-Da! account is connected to
            <strong>{{ pendingEmail }}</strong> yet.
          </p>
          <button
            type="button"
            class="w-full py-3 px-4 rounded-lg border border-tada-600 text-text-light-primary dark:text-text-dark-primary font-medium"
            @click="connectExisting"
          >
            I already have an account
          </button>
          <div
            class="border-t border-text-light-muted/20 dark:border-text-dark-muted/20 pt-6"
          >
            <label
              for="google-username"
              class="block text-sm font-medium text-text-light-primary dark:text-text-dark-primary mb-2"
            >
              New here? Pick a username
            </label>
            <input
              id="google-username"
              v-model="googleUsername"
              type="text"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="31"
              required
              class="w-full px-4 py-3 rounded-lg border border-text-light-muted/30 dark:border-text-dark-muted/30 bg-pearl-base dark:bg-cosmic-void text-text-light-primary dark:text-text-dark-primary"
            />
          </div>
          <p
            v-if="error"
            role="alert"
            class="text-sm text-text-light-primary dark:text-text-dark-primary"
          >
            {{ error }}
          </p>
          <button
            type="submit"
            :disabled="isLoading"
            class="w-full py-3 px-4 bg-tada-600 hover:bg-gold-line text-text-light-primary dark:text-cosmic-void font-medium rounded-lg transition-colors disabled:opacity-50"
          >
            {{ isLoading ? "Creating..." : "Create my account" }}
          </button>
        </form>

        <p
          v-if="googleStep === 'connect'"
          class="mb-6 text-sm text-text-light-primary dark:text-text-dark-primary"
        >
          Log in as usual, and we'll connect <strong>{{ pendingEmail }}</strong>
          for next time.
        </p>

        <div v-if="googleStep === 'none' && google?.enabled" class="mb-6">
          <GoogleButton :busy="isGoogleBusy" @click="startGoogle" />
          <p
            class="mt-6 text-center text-sm text-text-light-secondary dark:text-text-dark-secondary"
          >
            or use a password
          </p>
        </div>

        <form
          v-if="googleStep !== 'choose'"
          class="space-y-6"
          @submit.prevent="handleSubmit"
        >
          <!-- Username -->
          <div>
            <label
              for="username"
              class="block text-sm font-medium text-text-light-primary dark:text-text-dark-primary mb-2"
            >
              {{ mode === "login" ? "Username or email" : "Username" }}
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
              class="w-full px-4 py-3 rounded-lg border border-text-light-muted/30 dark:border-text-dark-muted/30 bg-pearl-base dark:bg-cosmic-void text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-tada-500 dark:focus:ring-tada-500 focus:border-transparent"
              :placeholder="
                mode === 'register'
                  ? 'Choose a username'
                  : 'Enter your username or email'
              "
            />
          </div>

          <!-- Email (register only) -->
          <div v-if="mode === 'register'">
            <label
              for="email"
              class="block text-sm font-medium text-text-light-primary dark:text-text-dark-primary mb-2"
            >
              Email
            </label>
            <input
              id="email"
              v-model="email"
              type="email"
              autocomplete="email"
              required
              aria-describedby="email-hint"
              class="w-full px-4 py-3 rounded-lg border border-text-light-muted/30 dark:border-text-dark-muted/30 bg-pearl-base dark:bg-cosmic-void text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-tada-500 dark:focus:ring-tada-500 focus:border-transparent"
              placeholder="you@example.com"
            />
            <p
              id="email-hint"
              class="mt-2 text-sm text-text-light-secondary dark:text-text-dark-secondary"
            >
              So you can reset your password if you forget it.
            </p>
          </div>

          <!-- Password -->
          <div>
            <label
              for="password"
              class="block text-sm font-medium text-text-light-primary dark:text-text-dark-primary mb-2"
            >
              Password
            </label>
            <input
              id="password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              required
              class="w-full px-4 py-3 rounded-lg border border-text-light-muted/30 dark:border-text-dark-muted/30 bg-pearl-base dark:bg-cosmic-void text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-tada-500 dark:focus:ring-tada-500 focus:border-transparent"
              :placeholder="
                mode === 'register'
                  ? 'Choose a password (min 8 characters)'
                  : 'Enter your password'
              "
            />
            <div v-if="mode === 'login'" class="mt-2 text-right">
              <NuxtLink
                to="/forgot-password"
                class="text-sm text-tada-700 hover:text-gold-line dark:text-tada-300 dark:hover:text-gold-amber transition-colors"
              >
                Forgot password?
              </NuxtLink>
            </div>
          </div>

          <!-- Confirm Password (register only) -->
          <div v-if="mode === 'register'">
            <label
              for="confirmPassword"
              class="block text-sm font-medium text-text-light-primary dark:text-text-dark-primary mb-2"
            >
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              required
              class="w-full px-4 py-3 rounded-lg border border-text-light-muted/30 dark:border-text-dark-muted/30 bg-pearl-base dark:bg-cosmic-void text-text-light-primary dark:text-text-dark-primary focus:outline-none focus:ring-2 focus:ring-tada-500 dark:focus:ring-tada-500 focus:border-transparent"
              placeholder="Confirm your password"
            />
          </div>

          <!-- Error Message -->
          <div
            v-if="error"
            class="p-3 rounded-lg bg-gold-line/20 dark:bg-gold-amber/20 border border-gold-line dark:border-gold-amber"
          >
            <p
              class="text-sm text-text-light-primary dark:text-text-dark-primary"
            >
              {{ error }}
            </p>
          </div>

          <!-- Submit Button -->
          <button
            type="submit"
            :disabled="isLoading"
            class="w-full py-3 px-4 bg-tada-600 hover:bg-gold-line disabled:bg-text-light-muted dark:bg-tada-600 dark:hover:bg-gold-amber dark:disabled:bg-text-dark-muted text-text-light-primary dark:text-cosmic-void font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <span v-if="!isLoading">{{
              mode === "login" ? "Sign In" : "Create Account"
            }}</span>
            <span v-else>
              <div
                class="animate-spin rounded-full h-5 w-5 border-2 border-text-light-primary dark:border-cosmic-void border-t-transparent"
              />
            </span>
          </button>
        </form>

        <!-- Toggle Mode -->
        <div v-if="hasUsers && googleStep === 'none'" class="mt-6 text-center">
          <button
            type="button"
            class="text-sm text-tada-700 hover:text-gold-line dark:text-tada-300 dark:hover:text-gold-amber transition-colors"
            @click="mode = mode === 'login' ? 'register' : 'login'"
          >
            {{
              mode === "login"
                ? "Need an account? Register"
                : "Already have an account? Sign in"
            }}
          </button>
        </div>

        <p v-if="showInstallLink" class="mt-4 text-center text-sm">
          <NuxtLink
            to="/install"
            class="text-tada-700 dark:text-tada-300 underline"
          >
            📱 Add Ta-Da! to your iPhone home screen
          </NuxtLink>
        </p>

        <!-- First User Message -->
        <div
          v-if="!hasUsers"
          class="mt-6 p-3 rounded-lg bg-tada-100/20 dark:bg-tada-600/20 border border-gold-line dark:border-tada-600"
        >
          <p
            class="text-sm text-text-light-primary dark:text-text-dark-primary text-center"
          >
            👋 Welcome! Create your first account to get started.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
