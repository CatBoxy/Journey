import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
});

export async function uploadImage(
  buffer: Buffer,
  folder: string
): Promise<{ public_id: string; url: string }> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: "image" }, (error, result) => {
        if (error || !result) return reject(error);
        resolve({ public_id: result.public_id, url: result.secure_url });
      })
      .end(buffer);
  });
}

export async function deleteImage(publicId: string) {
  await cloudinary.uploader.destroy(publicId);
}

/**
 * Signed parameters for uploading straight from the browser to Cloudinary, so
 * large photos never pass through a Vercel Function (4.5 MB request limit).
 * Cloudinary accepts them for one hour.
 */
export function signDirectUpload(folder: string) {
  // Phones send HEIC, which most browsers can't show, so store everything as JPG.
  const params = { folder, format: "jpg", timestamp: Math.floor(Date.now() / 1000) };
  return {
    uploadUrl: cloudinary.utils.api_url("upload", { resource_type: "image" }),
    fields: {
      ...params,
      api_key: process.env.CLOUDINARY_API_KEY!,
      signature: cloudinary.utils.api_sign_request(params, process.env.CLOUDINARY_API_SECRET!),
    },
  };
}

/** Checks the signature Cloudinary puts on an upload response. */
export function isUploadResponse(publicId: string, version: number, signature: string): boolean {
  return signature === cloudinary.utils.api_sign_request(
    { public_id: publicId, version },
    process.env.CLOUDINARY_API_SECRET!
  );
}

export function jpgUrl(publicId: string, version: number): string {
  return cloudinary.url(publicId, { version, format: "jpg", secure: true, analytics: false });
}
