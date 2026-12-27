"use client";

import { useRef, useState } from "react";

interface Upload {
  name: string;
  status: "uploading" | "saved" | "failed";
  error?: string;
}

async function uploadPhoto(token: string, file: File) {
  const signed = await fetch(`/api/photo-upload?token=${token}`);
  const upload = await signed.json();
  if (!signed.ok) throw new Error(upload.error);

  const formData = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) formData.append(key, String(value));
  formData.append("file", file);
  const sent = await fetch(upload.uploadUrl, { method: "POST", body: formData });
  const photo = await sent.json();
  if (!sent.ok) throw new Error(photo.error?.message || "Upload failed");

  const saved = await fetch("/api/photo-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      publicId: photo.public_id,
      version: photo.version,
      signature: photo.signature,
      originalName: file.name,
    }),
  });
  if (!saved.ok) throw new Error((await saved.json()).error);
}

export default function PhotoUploader({ token }: { token: string }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const busy = uploads.some((u) => u.status === "uploading");

  async function handleFiles(files: File[]) {
    const first = uploads.length;
    setUploads((prev) => [...prev, ...files.map((f) => ({ name: f.name, status: "uploading" as const }))]);
    const update = (index: number, change: Partial<Upload>) =>
      setUploads((prev) => prev.map((u, i) => (i === index ? { ...u, ...change } : u)));

    for (const [i, file] of files.entries()) {
      try {
        await uploadPhoto(token, file);
        update(first + i, { status: "saved" });
      } catch (e) {
        update(first + i, { status: "failed", error: e instanceof Error ? e.message : "Upload failed" });
      }
    }
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (files.length > 0) handleFiles(files);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => fileInputRef.current?.click()}
        className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
      >
        {busy ? "Uploading..." : "Choose photos"}
      </button>

      <ul aria-live="polite" className="mt-4 space-y-2 text-sm">
        {uploads.map((u, i) => (
          <li key={i} className="flex justify-between gap-4">
            <span className="truncate text-gray-400">{u.name}</span>
            {u.status === "uploading" && <span className="shrink-0">Uploading...</span>}
            {u.status === "saved" && <span className="shrink-0 text-green-400">Saved</span>}
            {u.status === "failed" && <span className="text-right text-red-400">{u.error}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
