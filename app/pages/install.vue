<script setup lang="ts">
/** How to put Ta-Da! on a phone's home screen. Public, so it can be shared. */
definePageMeta({ layout: "default", auth: false });

useSeoMeta({
  title: "Install Ta-Da! on your phone",
  description: "Add Ta-Da! to your iPhone home screen in under a minute.",
});

const steps = [
  { title: "Open tada.living in Safari", detail: "That's the browser with the blue compass." },
  {
    title: "Tap Share",
    detail: "The square with an arrow pointing up. If you can't see it, tap the ••• button first.",
  },
  { title: "Tap Add to Home Screen", detail: "Scroll down the list to find it." },
  { title: "Tap Add", detail: "If you see Open as Web App, leave it switched on." },
  {
    title: "Open Ta-Da! from your home screen",
    detail: "You may need to log in once more. After that, it stays logged in.",
  },
];
</script>

<template>
  <div class="max-w-xl mx-auto px-4 py-6">
    <div class="text-center mb-6">
      <img
        src="/icons/icon-192.png"
        alt=""
        width="80"
        height="80"
        class="w-20 h-20 rounded-2xl mx-auto mb-3"
      />
      <h1 class="text-2xl font-bold text-stone-800 dark:text-stone-100">
        Put Ta-Da! on your iPhone
      </h1>
      <p class="mt-1 text-stone-600 dark:text-stone-400">
        No App Store needed. It takes under a minute.
      </p>
    </div>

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
        <span>
          <span class="block font-semibold text-stone-800 dark:text-stone-100">{{ step.title }}</span>
          <span class="block text-sm text-stone-600 dark:text-stone-400">{{ step.detail }}</span>
        </span>
      </li>
    </ol>

    <section class="mt-6">
      <h2 class="font-semibold text-stone-800 dark:text-stone-100">
        If you use the meditation timer
      </h2>
      <p class="mt-1 text-sm text-stone-600 dark:text-stone-400">
        Keep Ta-Da! open and your iPhone unlocked while you sit. The bells may
        not ring if you lock it or switch to another app. Turn the brightness
        down if the light bothers you.
      </p>
    </section>

    <section class="mt-5">
      <h2 class="font-semibold text-stone-800 dark:text-stone-100">On Android?</h2>
      <p class="mt-1 text-sm text-stone-600 dark:text-stone-400">
        There's an app for Android, which we're testing now. Its bells ring even
        when the phone is locked.
        <NuxtLink to="/feedback" class="underline text-tada-700 dark:text-tada-400">Ask to join the test</NuxtLink>.
      </p>
    </section>
  </div>
</template>
