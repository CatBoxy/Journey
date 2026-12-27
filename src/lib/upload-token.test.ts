import { describe, it, expect } from "vitest";
import { createUploadToken, readUploadToken, TOKEN_TTL_SECONDS } from "./upload-token";

const secret = "test-secret";
const now = new Date("2026-12-27T12:00:00Z").getTime();

describe("upload tokens", () => {
  it("round-trips the entry it was made for", () => {
    const token = createUploadToken({ kind: "project", entryId: 12 }, secret, now);
    expect(readUploadToken(token, secret, now)).toEqual({ kind: "project", entryId: 12 });
  });

  it("is safe to put in a URL path as is", () => {
    const token = createUploadToken({ kind: "technique", entryId: 3 }, secret, now);
    expect(encodeURIComponent(token)).toBe(token);
  });

  it("expires", () => {
    const token = createUploadToken({ kind: "project", entryId: 12 }, secret, now);
    const end = now + TOKEN_TTL_SECONDS * 1000;
    expect(readUploadToken(token, secret, end - 1000)).not.toBeNull();
    expect(readUploadToken(token, secret, end)).toBeNull();
  });

  it("rejects a changed entry, kind, or expiry", () => {
    const token = createUploadToken({ kind: "project", entryId: 12 }, secret, now);
    const [kind, id, expires, signature] = token.split("-");
    expect(readUploadToken(`${kind}-13-${expires}-${signature}`, secret, now)).toBeNull();
    expect(readUploadToken(`technique-${id}-${expires}-${signature}`, secret, now)).toBeNull();
    expect(readUploadToken(`${kind}-${id}-${Number(expires) + 9999}-${signature}`, secret, now)).toBeNull();
  });

  it("rejects another secret and malformed input", () => {
    const token = createUploadToken({ kind: "project", entryId: 12 }, secret, now);
    expect(readUploadToken(token, "other", now)).toBeNull();
    expect(readUploadToken("", secret, now)).toBeNull();
    expect(readUploadToken("project-12", secret, now)).toBeNull();
    expect(readUploadToken(`${token}0`, secret, now)).toBeNull();
  });
});
