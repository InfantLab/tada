import { db } from "~/server/db";
import { timerPresets, type NewTimerPreset } from "~/server/db/schema";
import { generateId } from "~/server/utils/tokens";

type StarterPreset = Pick<
  NewTimerPreset,
  "name" | "durationSeconds" | "category" | "subcategory" | "bellConfig"
>;

/**
 * Sessions every new account starts with. The first five fill the phone
 * dock, the rest sit behind More, and the very first is the one selected when Sessions opens for the first time.
 * Each interval's sound plays when that interval ends; repeats 0 = forever.
 */
export const STARTER_PRESETS: StarterPreset[] = [
  {
    name: "Bell sit",
    durationSeconds: null,
    category: "mindfulness",
    subcategory: "sitting",
    bellConfig: {
      startBell: "bell.mp3",
      endBell: "bell.mp3",
      intervalBells: [{ minutes: 6, sound: "bell", repeats: 0 }],
    },
  },
  {
    name: "Silent sit",
    durationSeconds: null,
    category: "mindfulness",
    subcategory: "sitting",
    bellConfig: {
      startBell: "silence.mp3",
      endBell: "silence.mp3",
      intervalBells: [{ minutes: 10, sound: "silence", repeats: 0 }],
    },
  },
  {
    // One round, with Rinzai signals: four strikes begin zazen, two begin
    // walking, one ends it.
    name: "Zazen",
    durationSeconds: 30 * 60,
    category: "mindfulness",
    subcategory: "sitting",
    bellConfig: {
      startBell: "inkin.mp3",
      startStrikes: 4,
      endBell: "inkin.mp3",
      intervalBells: [
        { minutes: 25, sound: "inkin", strikes: 2, repeats: 1 },
        { minutes: 5, sound: "inkin", repeats: 1, activity: "walking" },
      ],
    },
  },
  {
    // Sit, walk, sit: the strikes after walking begin the second sitting
    name: "Two sits",
    durationSeconds: 55 * 60,
    category: "mindfulness",
    subcategory: "sitting",
    bellConfig: {
      startBell: "inkin.mp3",
      startStrikes: 4,
      endBell: "inkin.mp3",
      intervalBells: [
        { minutes: 25, sound: "inkin", strikes: 2, repeats: 1 },
        { minutes: 5, sound: "inkin", strikes: 4, repeats: 1, activity: "walking" },
        { minutes: 25, sound: "inkin", repeats: 1 },
      ],
    },
  },
  {
    name: "Short sit",
    durationSeconds: 10 * 60,
    category: "mindfulness",
    subcategory: "sitting",
    bellConfig: {
      startBell: "bell.mp3",
      endBell: "bell.mp3",
      intervalBells: [{ minutes: 10, sound: "bell", repeats: 1 }],
    },
  },
  {
    name: "Focus",
    durationSeconds: 25 * 60,
    category: "learning",
    subcategory: "practice",
    bellConfig: {
      startBell: "chime.mp3",
      endBell: "chime.mp3",
      intervalBells: [{ minutes: 25, sound: "chime", repeats: 1 }],
    },
  },
];

export async function createStarterPresets(userId: string): Promise<void> {
  const start = Date.now();
  await db.insert(timerPresets).values(
    STARTER_PRESETS.map((preset, index) => {
      // Presets list in creation order, so each needs its own timestamp
      const createdAt = new Date(start + index).toISOString();
      return { ...preset, id: generateId(), userId, createdAt, updatedAt: createdAt };
    }),
  );
}
