import { describe, it, expect } from "vitest";
import {
  detectImageMime,
  resolveUploadPath,
  sanitizeFilename,
} from "./attachments";

describe("server/utils/attachments", () => {
  it("detects valid JPEG, PNG, GIF, and WebP magic bytes", () => {
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    expect(detectImageMime(jpeg)).toEqual({ mimeType: "image/jpeg", ext: "jpg" });

    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    expect(detectImageMime(png)).toEqual({ mimeType: "image/png", ext: "png" });

    const gif = Buffer.from("GIF89a000000", "ascii");
    expect(detectImageMime(gif)).toEqual({ mimeType: "image/gif", ext: "gif" });

    const webp = Buffer.from("RIFF1234WEBP", "ascii");
    expect(detectImageMime(webp)).toEqual({ mimeType: "image/webp", ext: "webp" });
  });

  it("rejects disguised SVG or arbitrary text payloads", () => {
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
    expect(detectImageMime(svg, "image/jpeg")).toBeNull();
    expect(detectImageMime(svg, "image/svg+xml")).toBeNull();
  });

  it("blocks path traversal in storageKey", () => {
    expect(() => resolveUploadPath("../db.sqlite")).toThrow();
    expect(() => resolveUploadPath("../../etc/passwd")).toThrow();
    expect(resolveUploadPath("user-1/photo-1.jpg")).toContain("photo-1.jpg");
  });

  it("sanitizes unsafe filename characters", () => {
    expect(sanitizeFilename("../../my:photo?.jpg", "jpg")).toBe(
      ".._.._my_photo_.jpg",
    );
    expect(sanitizeFilename(undefined, "jpg")).toBe("photo.jpg");
  });
});
