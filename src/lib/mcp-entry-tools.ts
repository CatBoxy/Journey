// MCP tools for editing journal entries that already exist. Registered on the
// remote MCP server (src/app/mcp/route.ts).

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildPartialUpdate, execute } from "@/lib/db";
import { withImages } from "@/lib/entry-photos";

type EntryTable = "project_entries" | "technique_entries" | "product_work_entries";

const EDIT_RULES =
  "Only fields you include will be changed; the photos, the creation date and every omitted field stay as they are. " +
  "`text` replaces the whole text, which the user may have written by hand: read the entry first and send all of it, with your change made. " +
  "The result includes previous_text, so a wrong edit can be put back.";

const entryIdSchema = z.number().int().positive().describe("Entry ID (not the project, technique or product ID)");
const textSchema = z.string().regex(/\S/, "text cannot be empty").optional().describe("The complete new text of the entry");
const minutesSchema = z.number().nonnegative().nullable().optional().describe("Minutes spent; null clears it");

const errorResult = (text: string) => ({ content: [{ type: "text" as const, text: `Error: ${text}` }], isError: true });
const updatedResult = (entry: unknown) => ({
  content: [{ type: "text" as const, text: `Updated: ${JSON.stringify(entry, null, 2)}` }],
});

async function getEntry(table: EntryTable, id: number) {
  return (await execute(`SELECT * FROM ${table} WHERE id = ?`, [id])).rows[0];
}

/** Writes the given fields and returns the entry as it is now, with its old text when that was replaced. */
async function updateFields(table: EntryTable, before: Record<string, unknown>, fields: Record<string, unknown>) {
  const update = buildPartialUpdate(table, before.id as number, fields);
  if (update) await execute(update.sql, update.args);
  const after = await getEntry(table, before.id as number);
  return fields.text === undefined ? after : { ...after, previous_text: before.text };
}

/** Makes the entry's linked books or equipment exactly `ids`. Adds before removing, so an unknown ID fails without losing links. */
async function replaceLinks(table: "entry_books" | "entry_equipment", column: "book_id" | "equipment_id", entryId: number, ids: number[]) {
  for (const id of ids) {
    await execute(`INSERT OR IGNORE INTO ${table} (entry_id, ${column}) VALUES (?, ?)`, [entryId, id]);
  }
  await execute(
    `DELETE FROM ${table} WHERE entry_id = ? AND ${column} NOT IN (${ids.map(() => "?").join(", ")})`,
    [entryId, ...ids]
  );
}

export function registerEntryTools(server: McpServer) {
  server.registerTool("update_project_entry", {
    description: `Edit an existing project journal entry (made with add_project_entry). ${EDIT_RULES}`,
    inputSchema: { id: entryIdSchema, text: textSchema },
  }, async ({ id, text }) => {
    const before = await getEntry("project_entries", id);
    if (!before) return errorResult(`No project entry #${id}`);
    const entry = await updateFields("project_entries", before, { text });
    return updatedResult((await withImages("project", [entry]))[0]);
  });

  server.registerTool("update_journal_entry", {
    description: `Edit an existing technique journal entry (made with add_journal_entry). ${EDIT_RULES} bookIds and equipmentIds each replace the entry's whole list.`,
    inputSchema: {
      id: entryIdSchema,
      text: textSchema,
      minutesSpent: minutesSchema,
      bookIds: z.array(z.number()).optional().describe("All the books the entry should reference; [] removes them"),
      equipmentIds: z.array(z.number()).optional().describe("All the equipment the entry should reference; [] removes it"),
    },
  }, async ({ id, text, minutesSpent, bookIds, equipmentIds }) => {
    const before = await getEntry("technique_entries", id);
    if (!before) return errorResult(`No technique entry #${id}`);
    if (bookIds) await replaceLinks("entry_books", "book_id", id, bookIds);
    if (equipmentIds) await replaceLinks("entry_equipment", "equipment_id", id, equipmentIds);
    const entry = await updateFields("technique_entries", before, { text, minutes_spent: minutesSpent });
    const books = await execute("SELECT b.* FROM books b JOIN entry_books eb ON eb.book_id = b.id WHERE eb.entry_id = ?", [id]);
    const equipment = await execute("SELECT e.* FROM equipment e JOIN entry_equipment ee ON ee.equipment_id = e.id WHERE ee.entry_id = ?", [id]);
    return updatedResult({ ...(await withImages("technique", [entry]))[0], books: books.rows, equipment: equipment.rows });
  });

  server.registerTool("update_product_work_entry", {
    description: `Edit an existing product work entry (made with add_product_work_entry). ${EDIT_RULES}`,
    inputSchema: { id: entryIdSchema, text: textSchema, minutesSpent: minutesSchema },
  }, async ({ id, text, minutesSpent }) => {
    const before = await getEntry("product_work_entries", id);
    if (!before) return errorResult(`No product work entry #${id}`);
    return updatedResult(await updateFields("product_work_entries", before, { text, minutes_spent: minutesSpent }));
  });
}
