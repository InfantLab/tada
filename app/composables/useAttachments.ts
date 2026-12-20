/**
 * useAttachments — client-side photo upload, listing, deletion, and
 * Capacitor-safe URL building.
 */

import type { Attachment } from "~/server/db/schema";
import { preparePhotoForUpload } from "~/utils/imageResize";

function resolveApiBase(): string {
  const config = useRuntimeConfig() as {
    public?: { apiBaseUrl?: unknown };
  };
  const buildTimeUrl = String(config.public?.apiBaseUrl ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (buildTimeUrl && /^https?:\/\/[^/\s]+/.test(buildTimeUrl)) {
    return buildTimeUrl;
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname === "app.tada.living"
  ) {
    return "https://tada.living";
  }
  return "";
}

export function useAttachments() {
  const isUploading = ref(false);

  /**
   * Build the image URL for an attachment, safe across web and Capacitor WebView.
   */
  function getAttachmentUrl(
    attachmentId: string,
    options?: { thumb?: boolean },
  ): string {
    const base = resolveApiBase();
    const qs = options?.thumb ? "?thumb=1" : "";
    return `${base}/api/attachments/${encodeURIComponent(attachmentId)}${qs}`;
  }

  /**
   * Compress and upload one photo linked to an entry.
   */
  async function uploadPhoto(
    file: File,
    entryId?: string,
  ): Promise<Attachment> {
    const prepared = await preparePhotoForUpload(file);

    const form = new FormData();
    form.append("file", prepared.fullBlob, prepared.filename);
    form.append("thumbnail", prepared.thumbBlob, `thumb-${prepared.filename}`);
    if (entryId) form.append("entryId", entryId);
    form.append("width", String(prepared.width));
    form.append("height", String(prepared.height));

    return await $fetch<Attachment>("/api/attachments", {
      method: "POST",
      body: form,
    });
  }

  /**
   * Upload multiple photos for a freshly created or existing entry.
   * Returns uploaded attachments plus count of any failures.
   */
  async function uploadPhotosForEntry(
    entryId: string,
    files: File[],
  ): Promise<{ uploaded: Attachment[]; failed: number }> {
    if (files.length === 0) return { uploaded: [], failed: 0 };

    isUploading.value = true;
    const uploaded: Attachment[] = [];
    let failed = 0;

    try {
      for (const file of files) {
        try {
          const att = await uploadPhoto(file, entryId);
          uploaded.push(att);
        } catch (err) {
          console.error("Failed to upload photo:", err);
          failed++;
        }
      }
      return { uploaded, failed };
    } finally {
      isUploading.value = false;
    }
  }

  async function fetchAttachmentsForEntry(entryId: string): Promise<Attachment[]> {
    if (!entryId) return [];
    try {
      const res = await $fetch<{
        attachments: Attachment[];
        byEntryId: Record<string, Attachment[]>;
      }>(`/api/attachments?entryId=${encodeURIComponent(entryId)}`);
      return res.attachments || [];
    } catch {
      return [];
    }
  }

  async function fetchAttachmentsByEntryIds(
    entryIds: string[],
  ): Promise<Record<string, Attachment[]>> {
    const unique = [...new Set(entryIds.filter(Boolean))];
    if (unique.length === 0) return {};

    const merged: Record<string, Attachment[]> = {};
    // Chunk into batches of 80 to keep query strings short
    for (let i = 0; i < unique.length; i += 80) {
      const chunk = unique.slice(i, i + 80);
      try {
        const res = await $fetch<{
          attachments: Attachment[];
          byEntryId: Record<string, Attachment[]>;
        }>(`/api/attachments?entryIds=${encodeURIComponent(chunk.join(","))}`);
        if (res.byEntryId) {
          Object.assign(merged, res.byEntryId);
        }
      } catch {
        // Non-blocking: entries still display cleanly even if attachment fetch fails
      }
    }
    return merged;
  }

  async function deleteAttachment(attachmentId: string): Promise<boolean> {
    try {
      await $fetch<{ success: boolean }>(
        `/api/attachments/${encodeURIComponent(attachmentId)}`,
        { method: "DELETE" },
      );
      return true;
    } catch (err) {
      console.error("Failed to delete attachment:", err);
      return false;
    }
  }

  return {
    isUploading: readonly(isUploading),
    getAttachmentUrl,
    uploadPhoto,
    uploadPhotosForEntry,
    fetchAttachmentsForEntry,
    fetchAttachmentsByEntryIds,
    deleteAttachment,
  };
}
