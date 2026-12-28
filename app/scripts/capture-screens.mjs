/**
 * Capture crisp dark-mode v0.8 mobile screenshots (1080x2199, 3x DPR)
 * for ScreenCarousel (app/public/screens/) and README (design/screens/),
 * plus a 6-screen composite hero banner (design/screens/tada-screens.png).
 *
 * Uses a temporary copy of data/db.sqlite and a temporary preview port (3457)
 * so the user's dev server (:3000) and dev DB are never touched.
 *
 * Usage:
 *   cd app && bun run scripts/capture-screens.mjs            # phone set + banner
 *   cd app && bun run scripts/capture-screens.mjs --tablet   # Play Store 10-inch
 *     tablet set only (design/screens/tada-tablet-*.png, 2732x1536, 16:9)
 */

import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, "..");
const REPO_DIR = path.resolve(APP_DIR, "..");
const SRC_DB = path.join(REPO_DIR, "data", "db.sqlite");
const TMP_DB = path.join(REPO_DIR, "data", "screenshot-demo.sqlite");
const UPLOADS_DIR = path.join(REPO_DIR, "data", "uploads");
const PUBLIC_SCREENS = path.join(APP_DIR, "public", "screens");
const DESIGN_SCREENS = path.join(REPO_DIR, "design", "screens");

const PORT = 3457;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SESSION_TOKEN = "screenshot-capture-session-token-v080";

const TABLET = process.argv.includes("--tablet");

const SCREENS = [
  { route: "/", filename: "tada-screen-timeline.png", label: "Timeline" },
  { route: "/tada", filename: "Tada-screen-tada.png", label: "Ta-Da!" },
  { route: "/moments", filename: "tada-screen-moments.png", label: "Moments" },
  { route: "/sessions", filename: "tada-screen-timer.png", label: "Sessions" },
  { route: "/tally", filename: "tada-screen-tally.png", label: "Tally" },
  { route: "/rhythms", filename: "tada-screen-rhythm.png", label: "Rhythms" },
];

const TABLET_FILENAMES = {
  "/": "tada-tablet-timeline.png",
  "/tada": "tada-tablet-tada.png",
  "/moments": "tada-tablet-moments.png",
  "/sessions": "tada-tablet-timer.png",
  "/tally": "tada-tablet-tally.png",
  "/rhythms": "tada-tablet-rhythms.png",
};

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/version`);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Preview server did not become ready at ${url}`);
}

async function prepareTempDb() {
  await copyFile(SRC_DB, TMP_DB);
  const client = createClient({ url: `file:${TMP_DB}` });

  // Find primary user
  const userRes = await client.execute(
    "SELECT id FROM users WHERE username = 'caspar' LIMIT 1",
  );
  const userId = String(userRes.rows[0]?.["id"] ?? "");
  if (!userId) {
    throw new Error("Could not find user 'caspar' in dev database");
  }

  // Clean two tiny scratch test entries on the temp DB only
  await client.execute({
    sql: "DELETE FROM entries WHERE user_id = ? AND name IN ('DWbw', 'You showed up for 0m of Breathing Exercise!')",
    args: [userId],
  });

  await client.execute({
    sql: "DELETE FROM timer_presets WHERE user_id = ? AND name = 'Test!'",
    args: [userId],
  });

  // Add one quiet resting rhythm so the Rhythms screen demonstrates the Resting drawer
  await client.execute({
    sql: `INSERT OR IGNORE INTO rhythms (
      id, user_id, name, match_type, match_category, match_subcategory,
      frequency, goal_type, goal_value, goal_unit, duration_threshold_seconds,
      chain_type, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-60 days'), datetime('now', '-60 days'))`,
    args: [
      "demo-resting-piano",
      userId,
      "Piano practice",
      "timed",
      "creative",
      "piano",
      "weekly",
      "duration",
      15,
      "minutes",
      900,
      "weekly_low",
    ],
  });

  // Slide entries forward by whole weeks (temp DB only) so "Last 7 days" is
  // populated whenever the script runs, with weekdays preserved
  const latest = await client.execute({
    sql: "SELECT MAX(timestamp) AS t FROM entries WHERE user_id = ?",
    args: [userId],
  });
  const ageDays =
    (Date.now() - new Date(String(latest.rows[0]?.["t"])).getTime()) / 86400000;
  const shiftDays = Math.floor(ageDays / 7) * 7;
  if (shiftDays > 0) {
    await client.execute({
      sql: "UPDATE entries SET timestamp = strftime('%Y-%m-%dT%H:%M:%fZ', timestamp, ?) WHERE user_id = ?",
      args: [`+${shiftDays} days`, userId],
    });
  }

  // Insert ephemeral session
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  await client.execute({
    sql: "INSERT OR REPLACE INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
    args: [SESSION_TOKEN, userId, expiresAt],
  });

  client.close();
}

async function buildCompositeBanner(page) {
  const images = [];
  for (const s of SCREENS) {
    const buf = await readFile(path.join(DESIGN_SCREENS, s.filename));
    images.push({
      label: s.label,
      dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
    });
  }

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 2400px;
    height: 760px;
    background: radial-gradient(circle at 20% 20%, #4A2A65 0%, #2B0F3A 55%, #1E0B2A 100%);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 28px;
    padding: 36px 44px;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  .phone {
    width: 310px;
    height: 632px;
    border-radius: 34px;
    padding: 8px;
    background: linear-gradient(145deg, rgba(255, 200, 61, 0.35), rgba(154, 139, 179, 0.2));
    box-shadow: 0 24px 54px rgba(0, 0, 0, 0.55);
  }
  .phone img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 26px;
    display: block;
  }
  .label {
    color: #F7F4FA;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
</style>
</head>
<body>
  ${images
    .map(
      (img) => `
    <div class="card">
      <div class="phone"><img src="${img.dataUrl}" alt="${img.label}" /></div>
      <div class="label">${img.label}</div>
    </div>`,
    )
    .join("")}
</body>
</html>`;

  await page.setViewportSize({ width: 2400, height: 760 });
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForTimeout(300);
  await page.screenshot({
    path: path.join(DESIGN_SCREENS, "tada-screens.png"),
    type: "png",
  });
}

async function main() {
  await mkdir(PUBLIC_SCREENS, { recursive: true });
  await mkdir(DESIGN_SCREENS, { recursive: true });
  await prepareTempDb();

  const server = spawn(process.execPath, [".output/server/index.mjs"], {
    cwd: APP_DIR,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(PORT),
      NODE_ENV: "development",
      DATABASE_URL: `file:${TMP_DB}`,
      UPLOADS_DIR,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  server.stderr.on("data", (chunk) => {
    const text = chunk.toString();
    if (text.toLowerCase().includes("error")) {
      process.stderr.write(text);
    }
  });

  let browser;
  try {
    await waitForServer(BASE_URL);
    console.log(`Preview server ready at ${BASE_URL}`);

    browser = await chromium.launch({ headless: true, channel: "chrome" });
    const context = await browser.newContext({
      viewport: TABLET
        ? { width: 1366, height: 768 }
        : { width: 360, height: 733 },
      deviceScaleFactor: TABLET ? 2 : 3,
      colorScheme: "dark",
    });

    await context.addCookies([
      {
        name: "auth_session",
        value: SESSION_TOKEN,
        domain: "127.0.0.1",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    await context.addInitScript(() => {
      localStorage.setItem("color-theme", "dark");
      localStorage.setItem("tada-cookie-consent", "accepted");
      localStorage.setItem("tada-cookie-consent-date", new Date().toISOString());
      sessionStorage.setItem("devBannerDismissed", "true");
      localStorage.setItem(
        "tada-onboarding",
        JSON.stringify({
          welcomeDismissed: true,
          timerHintDismissed: true,
          settingsHintDismissed: true,
          firstSessionCelebrated: true,
          firstTadaCelebrated: true,
          firstMomentCelebrated: true,
          firstWeekCardDismissed: true,
          lastSeenVersion: "0.8.0",
          dismissedAnnouncements: [
            "v0.6-celebrations-timelines",
            "v0.8-look-and-feel",
          ],
        }),
      );
      localStorage.setItem("tada:home-glance-view", "strips");
    });

    const page = await context.newPage();

    // Load Home first (public SSR route that hydrates auth cleanly)
    await page.goto(`${BASE_URL}/`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.waitForTimeout(1200);

    for (const screen of SCREENS) {
      if (screen.route !== "/") {
        // Click the visible nav link (bottom bar on phone, header on tablet) for client-side Nuxt navigation
        const link = page
          .locator(`nav a[href="${screen.route}"]:visible`)
          .first();
        await link.click();
        await page.waitForURL(`**${screen.route}`, { timeout: 15000 });
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1000);
      }

      if (TABLET) {
        const filename = TABLET_FILENAMES[screen.route];
        await page.screenshot({
          path: path.join(DESIGN_SCREENS, filename),
          type: "png",
        });
        console.log(`Captured ${filename} (${page.url()})`);
        continue;
      }

      const designOut = path.join(DESIGN_SCREENS, screen.filename);
      const publicOut = path.join(PUBLIC_SCREENS, screen.filename);

      await page.screenshot({ path: designOut, type: "png" });
      await copyFile(designOut, publicOut);
      console.log(`Captured ${screen.filename} (${page.url()})`);
    }

    if (TABLET) return;

    // Generate 6-screen composite hero banner for README
    const bannerContext = await browser.newContext({
      viewport: { width: 2400, height: 760 },
      deviceScaleFactor: 1,
      colorScheme: "dark",
    });
    const bannerPage = await bannerContext.newPage();
    await buildCompositeBanner(bannerPage);
    await bannerContext.close();
    console.log("Generated design/screens/tada-screens.png");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
    await rm(TMP_DB, { force: true }).catch(() => {});
    await rm(`${TMP_DB}-wal`, { force: true }).catch(() => {});
    await rm(`${TMP_DB}-shm`, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
