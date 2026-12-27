// Signed, short-lived tokens that let whoever holds the link add photos to one
// entry, without the login cookie. The token is the only auth on /upload/[token]
// and /api/photo-upload, so it names the entry and carries its own expiry.

import { createHmac, timingSafeEqual } from "node:crypto";

export const ENTRY_KINDS = ["project", "technique"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const TOKEN_TTL_SECONDS = 30 * 60;

export interface UploadTarget {
  kind: EntryKind;
  entryId: number;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`photo-upload:${payload}`).digest("hex");
}

export function createUploadToken(
  { kind, entryId }: UploadTarget,
  secret: string,
  now = Date.now()
): string {
  const expires = Math.floor(now / 1000) + TOKEN_TTL_SECONDS;
  const payload = `${kind}-${entryId}-${expires}`;
  return `${payload}-${sign(payload, secret)}`;
}

/** Returns the entry the token is for, or null if it is malformed, forged, or expired. */
export function readUploadToken(
  token: string,
  secret: string,
  now = Date.now()
): UploadTarget | null {
  const match = /^((project|technique)-(\d+)-(\d+))-([0-9a-f]{64})$/.exec(token);
  if (!match) return null;
  const [, payload, kind, entryId, expires, signature] = match;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload, secret)))) return null;
  if (Number(expires) * 1000 <= now) return null;
  return { kind: kind as EntryKind, entryId: Number(entryId) };
}
