import { listPending } from "~/utils/writeQueue";

const isOffline = ref(false);
const pendingCount = ref(0);
let initialized = false;

async function refreshPendingCount(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const items = await listPending();
    pendingCount.value = items.length;
  } catch {
    // Ignore IndexedDB errors
  }
}

function handleOnline() {
  isOffline.value = false;
  // Delay slightly so api-client's flushQueue runs first
  setTimeout(() => {
    void refreshPendingCount();
  }, 1200);
}

function handleOffline() {
  isOffline.value = true;
  void refreshPendingCount();
}

/**
 * Reactive offline + queued-write indicator for the layout and timeline.
 * Fire-and-forget on IndexedDB reads so it never blocks rendering on Android WebView.
 */
export function useOfflineStatus() {
  if (typeof window !== "undefined" && !initialized) {
    initialized = true;
    isOffline.value = !navigator.onLine;
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    void refreshPendingCount();
  }

  return {
    isOffline: readonly(isOffline),
    pendingCount: readonly(pendingCount),
    refreshPendingCount,
  };
}
