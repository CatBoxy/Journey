// Photos on journal entries, for the MCP server and the upload link it hands out.

import { execute } from "@/lib/db";
import type { EntryKind, UploadTarget } from "@/lib/upload-token";

export const ENTRY_TABLES: Record<EntryKind, { entries: string; images: string; folder: string }> = {
  project: { entries: "project_entries", images: "project_entry_images", folder: "journey/project-entries" },
  technique: { entries: "technique_entries", images: "entry_images", folder: "journey/entries" },
};

export async function entryExists({ kind, entryId }: UploadTarget): Promise<boolean> {
  const result = await execute(`SELECT id FROM ${ENTRY_TABLES[kind].entries} WHERE id = ?`, [entryId]);
  return result.rows.length > 0;
}

/** Adds an uploaded photo to an entry. Sending the same photo again changes nothing. */
export async function attachPhoto(
  { kind, entryId }: UploadTarget,
  photo: { publicId: string; originalName: string; url: string }
) {
  await execute(
    `INSERT INTO ${ENTRY_TABLES[kind].images} (entry_id, filename, original_name, url)
     SELECT ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM ${ENTRY_TABLES[kind].images} WHERE entry_id = ? AND filename = ?)`,
    [entryId, photo.publicId, photo.originalName, photo.url, entryId, photo.publicId]
  );
}

/** Adds an `images` list to each entry row. */
export async function withImages(kind: EntryKind, entries: Record<string, unknown>[]) {
  if (entries.length === 0) return [];
  const ids = entries.map((e) => e.id as number);
  const images = await execute(
    `SELECT * FROM ${ENTRY_TABLES[kind].images}
     WHERE entry_id IN (${ids.map(() => "?").join(", ")}) ORDER BY created_at ASC`,
    ids
  );
  return entries.map((e) => ({ ...e, images: images.rows.filter((img) => img.entry_id === e.id) }));
}
