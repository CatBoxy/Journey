// Backs /upload/[token]. The browser sends the photo straight to Cloudinary, so
// this only hands out the signed upload and records the result on the entry.
// Outside the login middleware: the signed token is the auth.

import { isUploadResponse, jpgUrl, signDirectUpload } from "@/lib/cloudinary";
import { attachPhoto, ENTRY_TABLES, entryExists } from "@/lib/entry-photos";
import { readUploadToken } from "@/lib/upload-token";
import { NextRequest } from "next/server";

const readTarget = (token: unknown) =>
  typeof token === "string" ? readUploadToken(token, process.env.CLOUDINARY_API_SECRET!) : null;

const expired = () => Response.json({ error: "This link has expired or is not valid" }, { status: 401 });

export async function GET(request: NextRequest) {
  const target = readTarget(new URL(request.url).searchParams.get("token"));
  if (!target) return expired();
  if (!(await entryExists(target))) {
    return Response.json({ error: "This entry no longer exists" }, { status: 404 });
  }
  return Response.json(signDirectUpload(ENTRY_TABLES[target.kind].folder));
}

export async function POST(request: NextRequest) {
  const { token, publicId, version, signature, originalName } = await request.json();
  const target = readTarget(token);
  if (!target) return expired();

  const { folder } = ENTRY_TABLES[target.kind];
  if (
    typeof publicId !== "string" ||
    !publicId.startsWith(`${folder}/`) ||
    !isUploadResponse(publicId, version, signature)
  ) {
    return Response.json({ error: "Not a photo uploaded with this link" }, { status: 400 });
  }
  if (!(await entryExists(target))) {
    return Response.json({ error: "This entry no longer exists" }, { status: 404 });
  }

  const url = jpgUrl(publicId, version);
  await attachPhoto(target, { publicId, originalName: String(originalName || ""), url });
  return Response.json({ url }, { status: 201 });
}
