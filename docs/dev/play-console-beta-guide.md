# Google Play beta testing — step-by-step

**Goal:** get Ta-Da! from "built and signed" to "in front of 12+ testers for 14 days" so Google lets us apply for production.

**How to use this:** work top to bottom. Each step says *where to click* and *how you know it's done*. If a step is already done, tick it and move on. Play Console moves menus around occasionally — if a label differs, use the search box at the top of Play Console.

> **The rule that drives everything:** personal developer accounts must run a **closed test with ≥12 testers opted in for 14 consecutive days** before the "Apply for production" button unlocks. The clock only runs while ≥12 people are opted in. So the critical path is: *closed-test release approved → 12 testers opted in → wait 14 days*. Everything else is paperwork that has to be done before that release can be approved.

---

## Stage 0 — Pre-flight (in the repo, ~30 min)

- [ ] **Privacy policy names every third party.** `tada.living/privacy` lists Stripe but **not Groq** (voice recordings are sent there for Whisper transcription) **or Google Firebase Cloud Messaging** (push notifications). Play cross-checks the Data safety form against the policy — add both before submitting.
- [ ] **Reviewer test account exists.** The app requires login, so Google's reviewers need credentials. Create e.g. `play-review@…` on tada.living with a few sample entries. Don't use your own account.
- [ ] **Release build is signed in CI.** GitHub → repo → Settings → Secrets and variables → Actions. You should see `ANDROID_SIGNING_KEY`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_STORE_PASSWORD`. If missing, see [android-build-handover.md § Signed release AAB](android-build-handover.md#signed-release-aab-needs-secrets).
- [ ] **Build the AAB.** Bump `versionCode` (every upload must be higher than the last — current is **705 / v0.7.5**), commit, then:
  ```sh
  git tag v0.7.5-android && git push origin v0.7.5-android
  ```
  ~5 min later: GitHub → Releases → `v0.7.5-android` → download **`app-release.aab`**. That's the file you upload. (The debug APK is for sideloading only — Play rejects it.)

---

## Stage 1 — Find out where you are (5 min)

1. Open <https://play.google.com/console> → click **Ta-Da!** in *All apps*. (No app listed? Click **Create app** — name *Ta-Da!*, App, Free, accept declarations.)
2. You land on the app **Dashboard**. It shows collapsible task groups. Note which are green-ticked:
   - **Set up your app** (the App content paperwork → Stage 2)
   - **Test with closed testing** / **Internal testing** (→ Stages 3–4)
   - **Apply for production** (→ Stage 5)
3. Left menu → **Publishing overview**. If anything says *"Changes not yet sent for review"*, that's why nothing is moving — you must click **Send changes for review** there after finishing edits. (This catches most people out: saving ≠ submitting.)
4. Left menu → **Test and release → Testing → Closed testing**. If a track exists, check its release status: *Draft*, *In review*, *Available to testers*, or *Rejected* (open the inbox / email for the reason).

Write down which stage you're actually at, then jump there.

---

## Stage 2 — App content paperwork (~1 hour, once)

Left menu → **Policy and programs → App content** (also reachable from the dashboard's *Set up your app*). Complete each card; each turns green when done.

| Card | What to answer for Ta-Da! |
|---|---|
| **Privacy policy** | `https://tada.living/privacy` |
| **App access** | *All or some functionality is restricted* → add instructions + the reviewer test account from Stage 0. |
| **Ads** | No ads. |
| **Content rating** | Run the IARC questionnaire. Category: *Utility, Productivity, Communication or Other*. No violence/sex/gambling; users **cannot** interact or share content with each other. Expect *Everyone / PEGI 3*. |
| **Target audience** | 18 and over (simplest; avoids Families policy). Not appealing to children. |
| **News app** | No. |
| **Data safety** | See below. |
| **Government apps** | No. |
| **Financial features** | None. (Premium payments are a separate issue — see the payments note below.) |
| **Health apps** | Declare it: choose the meditation / mindfulness / wellness option. Not a medical device. |
| **Advertising ID** | No (we don't use it). |
| **Exact alarms** | If prompted: we use `SCHEDULE_EXACT_ALARM` (user-granted) for meditation timer bells. We do **not** use `USE_EXACT_ALARM`. |

**Data safety form** — data *collected* (all encrypted in transit; users can request deletion at `https://tada.living/account`):

- **Personal info → Email address** — account management. Required.
- **App activity → Other user-generated content** (entries, journal text) — app functionality. Required.
- **Audio → Voice or sound recordings** — app functionality (transcription), *optional*, processed by a service provider (Groq), not retained after transcription (confirm this is true server-side before ticking "processed ephemerally").
- **Device or other IDs** — push notification token (Firebase), app functionality.
- **Financial info → Purchase history** — only if premium checkout happens in-app.
- Data **shared**: none (service providers acting on our behalf don't count as "sharing" under Play's definitions).

> **Payments note:** if the Android app lets users buy premium via Stripe, Google's Payments policy normally requires Google Play Billing for digital subscriptions. Simplest for the beta: hide the upgrade button on Android (`Capacitor.isNativePlatform()`), so the question doesn't arise.

**Store listing** — left menu → **Grow users → Store presence → Main store listing**. Copy is ready in [`design/store-listing.md`](../../design/store-listing.md); graphics are in `design/screens/` (feature graphic 1024×500, phone + tablet screenshots, 512×512 icon). Category: *Health & Fitness* (or *Lifestyle*). Contact email required.

✅ **Done when:** every card on App content is green and Dashboard → *Set up your app* is fully ticked.

---

## Stage 3 — Internal test first (15 min, recommended)

Internal testing has **no review**, is live in minutes, and lets you catch a broken build before burning a closed-test review cycle.

1. **Test and release → Testing → Internal testing → Testers** tab → create an email list with just you (+ one other).
2. **Releases** tab → **Create new release**. First time only: accept **Play App Signing** (Google holds the app signing key; your keystore becomes the *upload* key — keep it backed up regardless).
3. Upload `app-release.aab`. Release name auto-fills (`801 (0.8.1)`). Add notes → **Next** → **Save and publish**.
   - **Expected non-blocking Play Console warnings (safe to click through for beta):**
     1. *No deobfuscation file associated with this App Bundle (R8/ProGuard)* — `app/android/app/build.gradle` currently has `minifyEnabled false` for `release`. Enabling R8 (`minifyEnabled true` + `shrinkResources true`) shrinks the AAB and bundles the mapping file automatically; needs a quick smoke test of Capacitor/plugin reflection rules before turning on.
     2. *App Bundle contains native code, no debug symbols uploaded* — adding `ndk { debugSymbolLevel = 'FULL' }` inside `buildTypes.release` in `app/android/app/build.gradle` packages the native debug symbols directly into the AAB and clears this warning automatically.
4. Copy the **opt-in link** from the Testers tab → open it on your phone *while signed into the tester Google account* → **Accept** → install from Play.
5. Smoke test on the phone (uninstall the sideloaded debug build first — different signature):
   - [ ] Log in
   - [ ] Timer session, 3×1-minute intervals, **screen locked** → each bell rings **once**, on time
   - [ ] Same with screen on → each bell rings once
   - [ ] Voice entry on the Ta-Da! page → transcribed text appears
   - [ ] Push notification arrives

✅ **Done when:** all of the above pass on the Play-installed build.

---

## Stage 4 — Closed test + recruit 12 testers (the 14-day clock)

1. **Test and release → Testing → Closed testing** → use the default *Closed testing – Alpha* track (or **Create track**).
2. **Countries/regions** tab → add the countries your testers are in (at least UK).
3. **Testers** tab → choose **Email lists** → create *Ta-Da beta* → paste testers' **Gmail / Google account** addresses (must be the account their phone's Play Store uses). Save.
   - Alternative: a Google Group — easier to add people later without touching Play Console.
4. **Releases** → **Create new release** → **Add from library** → pick the build you already tested internally (no re-upload) → notes → **Next** → **Save**.
5. Go to **Publishing overview** → **Send changes for review**. First review typically takes **1–7 days**.
6. When status becomes *Available to testers*: Testers tab → copy the **opt-in URL** and send it with this message:

   > Thanks for testing Ta-Da! (1) Open this link on your Android phone, signed in with the Google account I added: `<link>`. (2) Tap *Become a tester*. (3) Tap *Download it on Google Play* and install. (4) Please keep it installed for at least 2 weeks and use it a few times — even a 1-minute timer counts. Reply with anything weird.

7. Track opt-ins: Dashboard → *Test with closed testing* card shows **"X of 12 testers opted in"** and a day counter. **Recruit 15–20**, because some people never complete step 2.

✅ **Done when:** counter shows ≥12 opted in and 14 days have elapsed with no dip below 12.

**While waiting:** ship fixes by creating a new closed-testing release (bump `versionCode`, new tag). Updates do *not* reset the 14-day clock. Ask testers for feedback — Google's production application asks what you learned from testing.

---

## Stage 5 — Apply for production

Dashboard → **Apply for production** (unlocks after Stage 4). Answer the questionnaire honestly: how you recruited testers, how engaged they were, what feedback you got and what you changed. Review ~7 days. After approval, **Production → Create new release → Add from library** with a staged rollout (e.g. 20%).

---

## Quick reference — where things live

| I want to… | Go to |
|---|---|
| See why nothing is happening | **Publishing overview** (unsent changes) and **Inbox** (bell icon, rejections) |
| Upload a new build | Testing → *track* → Releases → Create new release |
| Add/remove testers | Testing → *track* → Testers |
| See crash reports | Monitor and improve → Android vitals → Crashes and ANRs |
| Tester feedback | Monitor and improve → Ratings and reviews → *Testing feedback* |
| Fix a policy rejection | Policy and programs → Policy status |
