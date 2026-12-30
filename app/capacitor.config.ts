import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Capacitor configuration for the Ta-Da! Android app.
 *
 * `webDir` points at the `nuxi generate` output. Build the static bundle
 * with `npm run build:capacitor`, then sync to the native project with
 * `npx cap sync android` before opening Android Studio.
 *
 * Phase 3 of v0.7.0 — see docs/archive/plans/native-android.md.
 */
const config: CapacitorConfig = {
  appId: "living.tada.app",
  appName: "Ta-Da!",
  webDir: ".output/public",
  bundledWebRuntime: false,

  server: {
    // The WebView's origin for relative paths inside the static bundle.
    // Using a real https:// origin (not capacitor://) is required for
    // CapacitorHttp native routing and keeps the origin well-formed.
    androidScheme: "https",
    // Hostname inside the WebView; the static bundle is served from here.
    hostname: "app.tada.living",
    // Domains the WebView is allowed to load resources from. Cloud
    // self-hosters add their own at first-run via the API server picker
    // (Phase 2.4); we whitelist tada.living up-front for the default flow.
    allowNavigation: ["tada.living", "*.tada.living"],
    // Live Reload during development: set CAP_SERVER_URL to point the
    // WebView at a Nuxt dev server (e.g. on the WSL devcontainer LAN
    // address). When set, Capacitor loads from that URL instead of the
    // bundled `webDir`, so HMR pushes JS/CSS changes straight to the
    // phone. Empty in release builds — use only via `npm run android:dev`.
    ...(process.env["CAP_SERVER_URL"]
      ? {
          url: process.env["CAP_SERVER_URL"],
          cleartext: true,
        }
      : {}),
  },

  android: {
    // Persist cookies across app restarts via WebView's built-in cookie
    // store. Capacitor 8 wires this automatically; flag is here as a
    // signal for future reviewers.
    allowMixedContent: false,
    // We're going to ship a foreground service in Phase 4 for active
    // sessions; expose it explicitly when the time comes.
  },

  plugins: {
    SplashScreen: {
      launchShowDuration: 1000,
      backgroundColor: "#10b981",
      showSpinner: false,
      androidScaleType: "CENTER_CROP",
      splashFullScreen: true,
      splashImmersive: false,
    },
    // Google only: the others would add their SDKs to the app
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        apple: false,
        twitter: false,
      },
    },
    LocalNotifications: {
      iconColor: "#10b981",
      smallIcon: "ic_stat_notify",
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
