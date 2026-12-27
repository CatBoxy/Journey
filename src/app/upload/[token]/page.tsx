import type { Metadata } from "next";
import { readUploadToken } from "@/lib/upload-token";
import PhotoUploader from "./photo-uploader";

export const metadata: Metadata = {
  title: "Add photos · Journey",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function UploadPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const target = readUploadToken(token, process.env.CLOUDINARY_API_SECRET!);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="bg-gray-900 text-white border border-gray-800 rounded-2xl p-8 w-full max-w-sm">
        <h1 className="text-2xl font-bold tracking-tight text-center mb-1">Add photos</h1>
        {target ? (
          <>
            <p className="text-sm text-gray-400 text-center mb-6">
              {target.kind === "project" ? "Project" : "Technique"} entry #{target.entryId}
            </p>
            <PhotoUploader token={token} />
          </>
        ) : (
          <p className="text-red-400 text-sm text-center mt-4">This link has expired or is not valid</p>
        )}
      </div>
    </div>
  );
}
