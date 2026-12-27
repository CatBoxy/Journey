// MCP tool for adding photos to journal entries. Registered on the remote MCP
// server (src/app/mcp/route.ts). MCP calls only carry text, so the tool returns
// a link to a page that uploads the files instead of taking them itself.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { entryExists } from "@/lib/entry-photos";
import { createUploadToken, ENTRY_KINDS, TOKEN_TTL_SECONDS } from "@/lib/upload-token";

export function registerPhotoTools(server: McpServer, origin: string) {
  server.registerTool("get_photo_upload_link", {
    description:
      "Get a link for adding photos to an existing journal entry. Create the entry first and use the number it returns. " +
      "Open the link in a browser, press \"Choose photos\" and pick the image files (JPG, PNG, or HEIC); they upload right away and the page says when each one is saved. " +
      "No login needed. The user can also open the link on their phone. Check the result with list_project_entries or list_journal_entries.",
    inputSchema: {
      entryType: z.enum(ENTRY_KINDS).describe("'project' for entries made with add_project_entry, 'technique' for entries made with add_journal_entry"),
      entryId: z.number().int().positive().describe("Entry ID (not the project or technique ID)"),
    },
  }, async ({ entryType, entryId }) => {
    const target = { kind: entryType, entryId };
    if (!(await entryExists(target))) {
      return { content: [{ type: "text", text: `Error: No ${entryType} entry #${entryId}` }], isError: true };
    }
    const token = createUploadToken(target, process.env.CLOUDINARY_API_SECRET!);
    return {
      content: [{
        type: "text",
        text: JSON.stringify({ url: `${origin}/upload/${token}`, expires_in_minutes: TOKEN_TTL_SECONDS / 60 }, null, 2),
      }],
    };
  });
}
