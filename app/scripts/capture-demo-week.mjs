/**
 * Photograph the Timeline with an invented person's full week, for /early and
 * posts. Works on a throwaway copy of data/db.sqlite; no real entries appear.
 *
 * Usage (needs a `nuxt build` first):
 *   cd app && node scripts/capture-demo-week.mjs
 * Writes public/screens/demo-week.png (1080x2199).
 */
import { spawn } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { chromium } from "playwright";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(APP_DIR, "public", "screens", "demo-week.png");
const PORT = 3458;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const USER = "demo-week-user";
const TOKEN = "demo-week-session";

const sit = (m) => ["timed", "Sitting", "mindfulness", "sitting", "🧘", m * 60];
const run = ["timed", "Run", "movement", "running", "🏃", 1800];
const walk = ["timed", "Walk", "movement", "walking", "🚶", 2400];
const piano = ["timed", "Piano", "creative", "piano", "🎹", 1500];
const dream = (n) => ["moment", n, "moments", "dream", "🌙"];
const magic = (n) => ["moment", n, "moments", "magic", "🪄"];
const thanks = (n) => ["moment", n, "moments", "gratitude", "🙏"];
const win = (n, c = "work", s = "win") => ["tada", n, c, s, "⚡"];
const tally = (n, e, count) => ["tally", n, "movement", "strength", e, null, count];

/** Index = days ago; each item is [time, entry]. */
const WEEK = [
  [["06:50", dream("Flying over the allotments")], ["07:30", sit(25)], ["10:40", win("Sent the tricky email")], ["13:10", walk], ["16:20", tally("Press-ups", "💪", 20)], ["18:40", piano], ["20:10", magic("Full moon over the bus stop")]],
  [["07:15", sit(20)], ["09:50", run], ["12:40", win("Fixed the kitchen tap", "life_admin", "home")], ["15:30", tally("Press-ups", "💪", 15)], ["19:20", thanks("Soup from next door")]],
  [["08:20", dream("The library with no doors")], ["09:10", sit(30)], ["11:40", walk], ["15:00", win("Finished the bookshelf", "creative", "crafts")], ["18:30", piano]],
  [["08:40", sit(20)], ["10:50", run], ["14:10", magic("Every light was green")], ["20:30", thanks("Old friends, long dinner")]],
  [["07:20", sit(25)], ["11:20", win("Handed in the report")], ["13:30", tally("Press-ups", "💪", 20)], ["18:10", piano]],
  [["06:40", dream("A talking heron")], ["07:30", sit(20)], ["12:30", walk], ["16:30", win("Called the dentist", "life_admin", "home")]],
  [["07:10", sit(25)], ["12:10", run], ["17:20", win("Taught the first class")], ["19:40", magic("Fox on the garden wall")]],
];

const iso = (daysAgo, time) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};

async function fillDb(file) {
  const db = createClient({ url: `file:${file}` });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await db.execute({ sql: "INSERT INTO users (id, username, timezone, created_at) VALUES (?, 'demo', ?, datetime('now','-90 days'))", args: [USER, tz] });
  await db.execute({ sql: "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", args: [TOKEN, USER, Math.floor(Date.now() / 1000) + 3600] });
  let n = 0;
  for (const [daysAgo, items] of WEEK.entries()) {
    for (const [time, [type, name, category, subcategory, emoji, seconds, count]] of items) {
      await db.execute({
        sql: "INSERT INTO entries (id, user_id, type, name, category, subcategory, emoji, timestamp, duration_seconds, timezone, data) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        args: [`demo-${n++}`, USER, type, name, category, subcategory, emoji, iso(daysAgo, time).toISOString(), seconds ?? null, tz, JSON.stringify(count ? { count } : {})],
      });
    }
  }
  for (const [id, name, category, sub] of [["demo-r1", "Meditation", "mindfulness", null], ["demo-r2", "Piano", "creative", "piano"]]) {
    await db.execute({
      sql: "INSERT INTO rhythms (id, user_id, name, match_type, match_category, match_subcategory, goal_type, goal_value, goal_unit, frequency, duration_threshold_seconds, chain_type, created_at) VALUES (?,?,?,'timed',?,?,'duration',6,'minutes','daily',360,'weekly_low',datetime('now','-60 days'))",
      args: [id, USER, name, category, sub],
    });
  }
  db.close();
}

const dir = await mkdtemp(path.join(os.tmpdir(), "tada-demo-"));
const file = path.join(dir, "demo.sqlite");
let server, browser;
try {
  await copyFile(path.join(APP_DIR, "..", "data", "db.sqlite"), file);
  await fillDb(file);
  server = spawn(process.execPath, [".output/server/index.mjs"], {
    cwd: APP_DIR,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(PORT), NODE_ENV: "development", DATABASE_URL: `file:${file}` },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${BASE_URL}/api/version`).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  browser = await chromium.launch({ channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 360, height: 733 }, deviceScaleFactor: 3, colorScheme: "dark" });
  await context.addCookies([{ name: "auth_session", value: TOKEN, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" }]);
  await context.addInitScript(() => {
    localStorage.setItem("color-theme", "dark");
    localStorage.setItem("tada-cookie-consent", "accepted");
    localStorage.setItem("tada-cookie-consent-date", new Date().toISOString());
    sessionStorage.setItem("devBannerDismissed", "true");
    localStorage.setItem("tada:home-glance-view", "strips");
    localStorage.setItem("tada-onboarding", JSON.stringify({
      welcomeDismissed: true, timerHintDismissed: true, settingsHintDismissed: true,
      firstSessionCelebrated: true, firstTadaCelebrated: true, firstMomentCelebrated: true,
      firstWeekCardDismissed: true, lastSeenVersion: "99.0.0",
      dismissedAnnouncements: ["v0.6-celebrations-timelines", "v0.8-look-and-feel"],
    }));
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(iso(0, "20:45"));
  await page.goto(BASE_URL, { waitUntil: "load" });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: OUT });
  console.log(`Wrote ${OUT}`);
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    const gone = new Promise((r) => server.once("exit", r));
    server.kill();
    await gone; // Windows keeps the copied database locked until then
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
