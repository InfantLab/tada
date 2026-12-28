/**
 * Build the inkin (the small hand bell of a Rinzai zendo) from the larger bell,
 * then the 2, 3 and 4 strike versions of each bell from the single recordings.
 * Android plays one sound file per notification channel, so repeated strikes on
 * a locked phone have to be one file. Needs ffmpeg.
 *
 *   node scripts/make-bell-strikes.mjs
 */
import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";

const SOUNDS_DIR = "public/sounds";
const ANDROID_DIR = "android/app/src/main/res/raw";
// gap: seconds between strikes; tail: seconds the last strike rings for
const BELLS = {
  bell: { gap: 2.5, tail: 12 },
  gong: { gap: 2.5, tail: 12 },
  inkin: { gap: 1.1, tail: 5 },
  chime: { gap: 2, tail: 6 },
  cymbal: { gap: 2, tail: 8 },
  gong2: { gap: 1.5, tail: 4 },
};

// Speeding a bell up makes it higher and quicker to fade, like a smaller bell.
// 2.1 is a larger inkin, 3.6 a tiny one. Replace with a real recording if one
// turns up: save it as inkin.mp3 and remove this step.
const INKIN_SPEED = 2.8;
execFileSync("ffmpeg", [
  "-v", "error", "-y", "-i", `${SOUNDS_DIR}/bell.mp3`,
  "-af",
  `asetrate=${44100 * INKIN_SPEED},aresample=44100,highpass=f=300,treble=g=-6:f=6000,` +
    "volume=1dB,alimiter=limit=0.95:level=false,atrim=0:5,afade=t=out:st=3.5:d=1.5",
  "-map_metadata", "-1", "-b:a", "96k", `${SOUNDS_DIR}/inkin.mp3`,
]);
copyFileSync(`${SOUNDS_DIR}/inkin.mp3`, `${ANDROID_DIR}/inkin.mp3`);

for (const [name, { gap, tail }] of Object.entries(BELLS)) {
  for (const strikes of [2, 3, 4]) {
    const file = `${name}_x${strikes}.mp3`;
    const delays = Array.from(
      { length: strikes },
      (_, i) => `[s${i}]adelay=${i * gap * 1000}:all=1[d${i}]`,
    );
    const inputs = Array.from({ length: strikes }, (_, i) => i);
    const length = (strikes - 1) * gap + tail;
    const filter = [
      `[0:a]asplit=${strikes}${inputs.map((i) => `[s${i}]`).join("")}`,
      ...delays,
      `${inputs.map((i) => `[d${i}]`).join("")}amix=inputs=${strikes}:normalize=0,` +
        `alimiter=limit=0.95:level=false,atrim=0:${length},afade=t=out:st=${length - 1.5}:d=1.5`,
    ].join(";");
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-i", `${SOUNDS_DIR}/${name}.mp3`,
      "-filter_complex", filter, "-map_metadata", "-1", "-b:a", "96k",
      `${SOUNDS_DIR}/${file}`,
    ]);
    copyFileSync(`${SOUNDS_DIR}/${file}`, `${ANDROID_DIR}/${file}`);
    console.log(file, `${length}s`);
  }
}
