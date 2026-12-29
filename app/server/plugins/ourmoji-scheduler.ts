/**
 * Ourmoji nightly assignment scheduler plugin.
 *
 * Event-driven with off-the-hour jitter:
 *   - On startup (after a short jittered delay), runs one catch-up sweep.
 *   - If there are no active or scheduled runs, sleeps completely (zero
 *     polling, zero idle log spam) until `wakeOurmojiScheduler()` fires when
 *     a run is created or resumed.
 *   - When active or scheduled runs exist, arms a single `setTimeout` for
 *     the next nightly 21:00 anchor (capped at 6h for scheduled-run checks)
 *     plus 1.5–5 minutes of random jitter so ticks never land on the hour.
 *
 * Failures are logged but never thrown — the next sweep still arms.
 */

import { ourmojiSchedulerLogger as logger } from "~/server/services/ourmoji/logger";
import {
  listExperimentRunsByStatus,
  getParticipantsForRun,
  updateExperimentRunStatus,
} from "~/server/services/ourmoji/repository";
import { generateAssignmentsForNight } from "~/server/services/ourmoji/assignments";
import { dispatchAssignmentNotification } from "~/server/services/ourmoji/notifications";
import {
  computeNextAnchorUtc,
  localDateInTimezone,
  nightDateForAnchor,
} from "~/server/services/ourmoji/schedule";
import {
  registerOurmojiSchedulerWake,
  unregisterOurmojiSchedulerWake,
} from "~/server/services/ourmoji/schedulerWake";

const MAX_ACTIVE_SLEEP_MS = 6 * 60 * 60 * 1000; // 6 hours max between checks while runs exist
const MIN_DELAY_MS = 60 * 1000; // 1 minute minimum re-arm floor
const STARTUP_MIN_MS = 17 * 1000; // 17–47s startup delay (never aligned to :00)
const STARTUP_JITTER_MS = 30 * 1000;
const ANCHOR_JITTER_MIN_MS = 90 * 1000; // +1.5 to +5 min past anchor, off the hour
const ANCHOR_JITTER_SPAN_MS = 210 * 1000;

function randomJitterMs(minMs: number, spanMs: number): number {
  return minMs + Math.floor(Math.random() * spanMs);
}

async function reconcileRunStatuses(now: Date): Promise<void> {
  const scheduledRuns = await listExperimentRunsByStatus(["scheduled"]);
  for (const run of scheduledRuns) {
    const localToday = localDateInTimezone(
      now,
      run.earliestParticipantTimezone || "UTC",
    );

    if (run.endDate < localToday) {
      await updateExperimentRunStatus(run.id, "completed");
      logger.info("Completed expired scheduled run", {
        runId: run.id,
        localToday,
      });
      continue;
    }

    if (run.startDate <= localToday) {
      await updateExperimentRunStatus(run.id, "active");
      logger.info("Activated scheduled run", {
        runId: run.id,
        localToday,
      });
    }
  }

  const liveRuns = await listExperimentRunsByStatus(["active", "paused"]);
  for (const run of liveRuns) {
    const localToday = localDateInTimezone(
      now,
      run.earliestParticipantTimezone || "UTC",
    );
    if (run.endDate < localToday) {
      await updateExperimentRunStatus(run.id, "completed");
      logger.info("Completed finished run", {
        runId: run.id,
        previousStatus: run.status,
        localToday,
      });
    }
  }
}

/**
 * Run one sweep and return the delay (ms) until the next required wakeup,
 * or `null` when there are no active/scheduled runs and the scheduler can sleep.
 */
async function sweep(): Promise<number | null> {
  const now = new Date();
  await reconcileRunStatuses(now);

  const [activeRuns, scheduledRuns] = await Promise.all([
    listExperimentRunsByStatus(["active"]),
    listExperimentRunsByStatus(["scheduled"]),
  ]);

  if (activeRuns.length === 0 && scheduledRuns.length === 0) {
    return null;
  }

  let earliestWakeMs = MAX_ACTIVE_SLEEP_MS;

  for (const run of activeRuns) {
    try {
      // Today's anchor (or tomorrow's, if today's hasn't passed yet).
      const nextAnchor = computeNextAnchorUtc(run, now);
      const msUntilNext = nextAnchor.getTime() - now.getTime();
      if (msUntilNext > 0 && msUntilNext < earliestWakeMs) {
        earliestWakeMs = msUntilNext;
      }

      // We only generate when the anchor has already passed; if it's
      // still in the future, check the most recent past anchor by
      // subtracting one day.
      const pastAnchor =
        nextAnchor.getTime() <= now.getTime()
          ? nextAnchor
          : new Date(nextAnchor.getTime() - 24 * 60 * 60 * 1000);

      if (pastAnchor.getTime() > now.getTime()) {
        continue;
      }

      const nightDate = nightDateForAnchor(
        pastAnchor,
        run.earliestParticipantTimezone,
      );

      const { inserted } = await generateAssignmentsForNight(run, nightDate);
      if (inserted.length === 0) continue;

      const participants = await getParticipantsForRun(run.id);
      const userIdByParticipant = new Map(
        participants.map((p) => [p.id, p.userId]),
      );

      for (const assignment of inserted) {
        const recipientUserId = userIdByParticipant.get(assignment.participantId);
        if (!recipientUserId) continue;
        await dispatchAssignmentNotification({
          assignment,
          recipientUserId,
        });
      }

      logger.info("Swept run", {
        runId: run.id,
        nightDate,
        inserted: inserted.length,
      });
    } catch (err) {
      logger.error("Sweep failed for run", err as Error, { runId: run.id });
    }
  }

  const jitter = randomJitterMs(ANCHOR_JITTER_MIN_MS, ANCHOR_JITTER_SPAN_MS);
  return Math.max(MIN_DELAY_MS, earliestWakeMs) + jitter;
}

export default defineNitroPlugin((nitroApp) => {
  // Skip during static prerender — the scheduler is a runtime background task
  // and has no business querying the DB or arming a timer during build.
  if (import.meta.prerender) return;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  function clearScheduled(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function arm(delayMs: number): void {
    if (closed) return;
    clearScheduled();
    timer = setTimeout(() => {
      timer = null;
      void runAndReschedule();
    }, delayMs);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
  }

  async function runAndReschedule(): Promise<void> {
    if (closed) return;
    try {
      const nextDelayMs = await sweep();
      if (nextDelayMs === null) {
        logger.debug("Ourmoji scheduler idle — sleeping until a run starts");
        return;
      }
      arm(nextDelayMs);
    } catch (err) {
      logger.error("Ourmoji sweep failed", err as Error);
      // Retry later off-the-hour rather than spinning
      arm(MAX_ACTIVE_SLEEP_MS + randomJitterMs(ANCHOR_JITTER_MIN_MS, ANCHOR_JITTER_SPAN_MS));
    }
  }

  registerOurmojiSchedulerWake(() => {
    arm(randomJitterMs(2000, 3000));
  });

  // Start after a short off-the-hour delay so it never fires on :00
  arm(randomJitterMs(STARTUP_MIN_MS, STARTUP_JITTER_MS));

  nitroApp.hooks.hook("close", () => {
    closed = true;
    clearScheduled();
    unregisterOurmojiSchedulerWake();
  });
});
