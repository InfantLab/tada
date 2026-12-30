// https://nuxt.com/docs/api/configuration/nuxt-config
import pkg from "./package.json";
import { execSync } from "child_process";
import tailwindcss from "@tailwindcss/vite";

function getGitShortHash(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["pipe", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

const _gitShortHash = getGitShortHash();
const _buildTime = new Date().toISOString().slice(0, 16).replace("T", " "); // "2026-06-10 14:32"

export default defineNuxtConfig({
  // Disabled by default: @nuxt/devtools can stall for 10+ minutes on Windows
  // dev startup (set NUXT_DEVTOOLS=true to enable on demand).
  devtools: {
    enabled: process.env["NUXT_DEVTOOLS"] === "true",
    timeline: {
      enabled: false,
    },
  },

  // Global CSS
  // @ts-expect-error - css is valid config but InputConfig type misses it
  css: ["~/assets/css/main.css"],

  modules: ["@vite-pwa/nuxt", "@nuxt/eslint"],

  // TypeScript strict mode
  typescript: {
    strict: true,
    // Disable typecheck in dev - vue-tsc doesn't respect skipLibCheck for node_modules
    // Run `bun run typecheck` manually to check types
    typeCheck: false,
    tsConfig: {
      compilerOptions: {
        // Reduce noise in error panel
        skipLibCheck: true,
        // These are already in tsconfig.json but ensure they're applied
        noUncheckedIndexedAccess: true,
        noPropertyAccessFromIndexSignature: true,
      },
    },
  },

  // Runtime config
  //
  // Server-only values (API keys, DB, Stripe, SMTP) are NOT here.
  // Server code reads process.env directly — no runtimeConfig needed.
  //
  // Only "public" values go here because they must be sent to the browser.
  // In Docker, override these with NUXT_PUBLIC_* env vars at container start.
  // e.g. NUXT_PUBLIC_APP_URL=https://tada.living
  runtimeConfig: {
    public: {
      appName: "Ta-Da!",
      appVersion: pkg.version,
      gitShortHash: _gitShortHash,
      buildTime: _buildTime,
      appUrl: process.env["APP_URL"] || "http://localhost:3000",
      // Base for API calls. Empty in SSR/PWA (same-origin relative URLs work);
      // set to https://tada.living for Capacitor/static builds so the APK
      // talks to the cloud backend (D1=B — overridable per-user at runtime in
      // the Phase 2.4 server-picker UI).
      apiBaseUrl: process.env["NUXT_PUBLIC_API_BASE_URL"] || "",
      // Google Group for the Android test (the /about page: the group's front page
      // shows signed-out visitors an error). /early says "opening soon" when empty.
      // To close sign-ups, set NUXT_PUBLIC_EARLY_USERS_GROUP_URL to an empty string.
      earlyUsersGroupUrl: "https://groups.google.com/g/tada-early-users/about",
      isCloudMode:
        process.env["TADA_CLOUD_MODE"] === "true" ||
        !!process.env["STRIPE_SECRET_KEY"],
      voiceEnabled: process.env["VOICE_ENABLED"] !== "false",
      voiceFreeLimit: parseInt(process.env["VOICE_FREE_LIMIT"] || "50", 10),
      umamiHost: process.env["UMAMI_HOST"] || "",
      umamiWebsiteId: process.env["UMAMI_WEBSITE_ID"] || "",
    },
  },

  // PWA configuration
  pwa: {
    strategies: "injectManifest",
    srcDir: "workers",
    filename: "sw.ts",
    registerType: "autoUpdate",
    manifest: {
      id: "/",
      name: "Ta-Da!",
      short_name: "Ta-Da!",
      description:
        "Personal lifelogger - Track Activities, Discover Achievements",
      theme_color: "#10b981",
      background_color: "#ffffff",
      display: "standalone",
      orientation: "portrait",
      icons: [
        {
          src: "/icons/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/icons/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "/icons/maskable-icon.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
      shortcuts: [
        {
          name: "New Entry",
          short_name: "Entry",
          description: "Add a new activity or moment",
          url: "/create/moment",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "Record Dream",
          short_name: "Record",
          description: "Record a voice entry",
          url: "/voice",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "New Tally",
          short_name: "Tally",
          description: "Add a tally count",
          url: "/tally",
          icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
        },
      ],
      share_target: {
        action: "/share",
        method: "GET",
        params: {
          title: "title",
          text: "text",
          url: "url",
        },
      },
    },
    // workbox config for injectManifest — caching strategies live in workers/sw.ts
    workbox: {
      globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff,woff2}"],
    },
    client: {
      installPrompt: true,
    },
  },

  // App configuration
  app: {
    head: {
      htmlAttrs: {
        lang: "en",
      },
      title: "Ta-Da!",
      meta: [
        {
          name: "description",
          content:
            "Personal lifelogger - Track Activities, Discover Achievements",
        },
        { name: "theme-color", content: "#10b981" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "application-name", content: "Ta-Da!" },
        { name: "apple-mobile-web-app-title", content: "Ta-Da!" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      ],
      link: [
        { rel: "icon", type: "image/png", href: "/favicon.png" },
        { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      ],
    },
  },

  // Nitro server configuration
  nitro: {
    // Work around Nitro's string-based `typeof window` replacement breaking
    // PapaParse's double-quoted inline worker Blob string during Rollup bundling.
    replace: {
      "typeof window": "`undefined`",
    },
    // Allow the Capacitor WebView (origin: https://app.tada.living) to fetch
    // Nuxt static assets cross-origin. Nitro serves /_nuxt/ files directly
    // from disk, bypassing server middleware, so CORS must be set via routeRules.
    // Enable SQLite in production + OpenAPI/Scalar docs
    experimental: {
      database: true,
      openAPI: true,
    },

    // Public API documentation — served from the app itself so subscribed
    // users can browse endpoints without leaving the site. Admin endpoints
    // are listed but tagged so they're visually separated.
    openAPI: {
      route: "/api/openapi.json",
      production: "runtime",
      meta: {
        title: "Ta-Da! API",
        description:
          "REST API for Ta-Da! — authenticate with a Bearer API key (tada_key_…). Admin endpoints require the caller's user id to be in ADMIN_USER_IDS on the server.",
        version: pkg.version,
      },
      // Global components — declare the Bearer security scheme referenced
      // by defineRouteMeta() blocks on individual handlers, so Scalar
      // renders it as a recognised auth method rather than "Unknown".
      $global: {
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "tada_key_…",
              description:
                "API key issued via POST /api/v1/auth/keys. Send as `Authorization: Bearer tada_key_…`.",
            },
          },
        },
      },
      ui: {
        scalar: {
          route: "/api-docs",
        },
        swagger: false,
      },
    },
    // Externalize native bindings - they can't be bundled, must use node_modules at runtime
    externals: {
      external: [
        "@libsql/client",
        "@libsql/linux-x64-gnu",
        "@libsql/linux-x64-musl",
        "@libsql/darwin-arm64",
        "@libsql/darwin-x64",
        "@libsql/win32-x64-msvc",
        "libsql",
      ],
    },
    // Development server watch configuration - also ignore SQLite files
    devServer: {
      watch: [
        // Don't watch data directory, SQLite files, Android build tree, or .output
        "!data/**",
        "!android/**",
        "!.output/**",
        "!**/*.sqlite*",
        "!**/*.db*",
        "!**/*-journal",
        "!**/*-wal",
        "!**/*-shm",
      ],
    },
  },

  // Vite optimizations for faster dev
  vite: {
    plugins: [tailwindcss()],
    // Pre-bundle heavy dependencies
    optimizeDeps: {
      include: ["vue", "vue-router", "drizzle-orm", "emoji-picker-element"],
    },
    // Faster builds
    build: {
      // Use esbuild for minification (faster than terser)
      minify: "esbuild",
      rollupOptions: {
        // Externalize the Whisper WASM dependency - it's optional and loaded dynamically
        // The package is huge (~2GB with models) and only used if user opts into local transcription
        external: ["@xenova/transformers"],
      },
    },
    // Worker bundling - externalize heavy optional deps
    worker: {
      rollupOptions: {
        external: ["@xenova/transformers"],
      },
    },
    // Reduce logging noise
    server: {
      warmup: {
        clientFiles: [
          "./pages/index.vue",
          "./pages/sessions.vue",
          "./layouts/default.vue",
        ],
      },
      watch: {
        // Simpler ignore patterns - mainly to catch any accidental DB files in app/
        ignored: [
          "**/data/**",
          "**/android/**",
          "**/.output/**",
          "**/*.sqlite*",
          "**/*.db*",
          "**/*-journal",
          "**/*-wal",
          "**/*-shm",
        ],
        usePolling: false,
        ignoreInitial: true,
      },
      // Improve dev server stability
      hmr: {
        // Increase timeout for HMR updates
        timeout: 30000,
        // Use WebSocket overlay for errors instead of crashing
        overlay: true,
      },
    },
  },

  // Auto-import components from module directories
  components: [
    { path: "~/components" },
    { path: "~/modules/entry-types", pathPrefix: false, pattern: "**/*.vue" },
  ],

  // Auto-import composables/utils from module directories
  imports: {
    dirs: ["~/registry"],
  },

  // Experimental features for performance
  experimental: {
    // Payload extraction for smaller client bundle
    payloadExtraction: true,
    // Component islands for partial hydration (optional)
    componentIslands: true,
    // Use serial builds until Vite Environment API manifest issue is resolved
    viteEnvironmentApi: false,
    // Disable the app manifest check in Capacitor: the WebView serves a baked-in
    // static bundle — there is no live deployment to detect, and the cross-origin
    // fetch was causing Nuxt reload loops in the Android WebView.
    appManifest: false,
  },

  compatibilityDate: "2026-01-10",
});
