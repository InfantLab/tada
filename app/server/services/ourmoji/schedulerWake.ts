/**
 * Lightweight wake hook so experiment lifecycle mutations
 * (create, resume, status transition) immediately re-arm the
 * Ourmoji scheduler without periodic polling when idle.
 */

let wakeHandler: (() => void) | null = null;

export function registerOurmojiSchedulerWake(handler: () => void): void {
  wakeHandler = handler;
}

export function unregisterOurmojiSchedulerWake(): void {
  wakeHandler = null;
}

export function wakeOurmojiScheduler(): void {
  wakeHandler?.();
}
