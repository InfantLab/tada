<script setup lang="ts">
/**
 * Invitation for early users. Public, so it can be linked from anywhere.
 *
 * The free offer goes to new accounts on any device, never in return for
 * installing, testing, feedback or reviews: Google Play bans rewards for those.
 *
 * Google only lets members of the group join the Android test, and they must
 * then opt in on its own page, so two steps is the fewest possible.
 */
definePageMeta({ layout: "default", auth: false });

useSeoMeta({
  title: "Notice your life - Ta-Da!",
  description: "A warm, simple place for the small good things you'd otherwise forget by next week.",
  robots: "noindex",
});

const TEST_URL = "https://play.google.com/apps/testing/living.tada.app";
const STORE_URL = "https://play.google.com/store/apps/details?id=living.tada.app";

/** Set in nuxt.config.ts. When empty, the page says "opening soon". */
const groupUrl = useRuntimeConfig().public.earlyUsersGroupUrl;

const parts = [
  {
    icon: "⚡",
    title: "Celebrate what you've done",
    detail: "Finished the report, called your mum, got out of bed. Say Ta-Da! and you get a fanfare.",
  },
  {
    icon: "🧘",
    title: "Keep your practice going",
    detail: "A meditation timer with proper bells that remembers every sit. Watch your practice build into a chain you'll want to keep going. The record is yours, to keep or take with you.",
  },
  {
    icon: "✨",
    title: "Catch the moments",
    detail: "Last night's dream, something you're grateful for, the traffic light that went green just as you got there.",
  },
  {
    icon: "📊",
    title: "Keep a tally",
    detail: "Kettlebell swings, sea swims, herons, times you made someone laugh. If it's worth counting, count it.",
  },
];

const steps = [
  {
    title: "Get on the guest list",
    detail: "Tap Join group on the next page. If you don't see it, tap Sign in first. The group is only a guest list: there's nothing to read, and other members can't see you.",
    action: "Join the group",
    url: groupUrl,
  },
  {
    title: "Get the app",
    detail: "Tap Become a tester, then follow the link to Google Play and install Ta-Da!",
    action: "Get Ta-Da!",
    url: TEST_URL,
  },
];
</script>

<template>
  <div class="max-w-xl mx-auto px-4 py-6 text-stone-600 dark:text-stone-400">
    <header class="text-center">
      <h1 class="text-4xl font-bold text-stone-800 dark:text-stone-100">
        Notice your life
      </h1>
      <p class="mt-3 text-lg">
        Ta-Da! is a warm, simple place for the small good things you'd otherwise
        forget by next week.
      </p>
      <img
        src="/screens/demo-week.png"
        alt="A week in Ta-Da!, with a small picture for each sit, run, dream, win and moment"
        width="1080"
        height="2199"
        class="w-64 h-auto mx-auto my-6 rounded-3xl border-4 border-stone-700 shadow-xl"
      />
    </header>

    <ul class="space-y-4">
      <li v-for="part in parts" :key="part.title" class="flex gap-3">
        <span class="text-2xl leading-7 w-8 shrink-0 text-center" aria-hidden="true">{{ part.icon }}</span>
        <div>
          <h2 class="font-semibold text-stone-800 dark:text-stone-100">{{ part.title }}</h2>
          <p>{{ part.detail }}</p>
        </div>
      </li>
    </ul>

    <p class="mt-5">
      Together they show you the rhythm of your days. Miss one and nothing
      breaks. There are no ads, and nobody to compare yourself with.
    </p>

    <section class="mt-8">
      <h2 class="text-xl font-bold text-stone-800 dark:text-stone-100">Come in early</h2>
      <p class="mt-1">
        I made Ta-Da! for myself and I've used it for a year. Now I'd love other
        people to have it. The first 50 to make an account get the full version
        free for as long as it exists. It's normally £12 a year, and it keeps
        your whole history instead of the last 12 months.
      </p>
      <p class="mt-2">
        There are no conditions. You don't have to test anything, send feedback
        or write a review.
      </p>
    </section>

    <section class="mt-8">
      <h2 class="text-xl font-bold text-stone-800 dark:text-stone-100">On Android</h2>
      <p
        v-if="!groupUrl"
        class="mt-2 mb-3 p-3 rounded-xl text-center font-semibold bg-tada-100 dark:bg-tada-900/30 text-stone-800 dark:text-stone-100"
      >
        Opening soon. Please come back in a few days.
      </p>
      <p v-else class="mt-1 mb-3">
        The app isn't open to everyone yet, so Google only lets in people on a
        guest list. There are two steps. Do both on your phone, with the same
        Google account.
      </p>

      <ol class="space-y-2">
        <li
          v-for="(step, index) in steps"
          :key="step.title"
          class="flex gap-3 p-3 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
        >
          <span
            class="w-7 h-7 shrink-0 rounded-full bg-tada-600 text-stone-900 font-bold text-sm flex items-center justify-center"
            aria-hidden="true"
          >{{ index + 1 }}</span>
          <div class="min-w-0">
            <h3 class="font-semibold text-stone-800 dark:text-stone-100">{{ step.title }}</h3>
            <p class="text-sm">{{ step.detail }}</p>
            <a
              v-if="groupUrl"
              :href="step.url"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center min-h-11 mt-2 px-4 rounded-lg bg-tada-600 hover:bg-tada-700 text-stone-900 font-medium"
            >{{ step.action }}</a>
          </div>
        </li>
      </ol>

      <p v-if="groupUrl" class="mt-3 text-sm">
        <strong class="text-stone-800 dark:text-stone-100">Google says no?</strong>
        If you've only just joined the group, wait a few minutes and try step 2
        again. If it still says no, check your phone is using the Google account
        you joined with. Already a tester?
        <a :href="STORE_URL" class="underline text-tada-700 dark:text-tada-400">Go straight to the app</a>.
      </p>
      <p class="mt-3 text-sm">
        It would help me if you stayed in the test for two weeks, because Google
        needs 12 people to do that before I can launch.
      </p>
    </section>

    <section class="mt-8">
      <h2 class="text-xl font-bold text-stone-800 dark:text-stone-100">On iPhone</h2>
      <p class="mt-1">
        Ta-Da! isn't in the App Store, but it works on your iPhone as a web app.
        You add it to your home screen from Safari. It gets its own icon and
        opens like any other app, and it takes about a minute.
      </p>
      <p class="mt-2">
        One difference: if you use the meditation timer, keep your phone unlocked
        so the bells can ring.
      </p>
      <NuxtLink
        to="/install"
        class="inline-flex items-center min-h-11 mt-3 px-4 rounded-lg bg-tada-600 hover:bg-tada-700 text-stone-900 font-medium"
      >
        Show me how
      </NuxtLink>
    </section>

    <p class="mt-8">
      If something's confusing or missing,
      <NuxtLink to="/feedback" class="underline text-tada-700 dark:text-tada-400">I'd like to hear about it</NuxtLink>.
    </p>
  </div>
</template>
