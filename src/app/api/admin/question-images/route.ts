import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/security/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, toErrorResponse } from "@/lib/errors/api-error";
import { logAdminAction } from "@/lib/security/audit";

export const runtime = "nodejs";
const MAX_SIZE = 5 * 1024 * 1024;
const formats = {
  "image/jpeg": { extension: "jpg", signature: (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  "image/png": { extension: "png", signature: (bytes: Uint8Array) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value) },
  "image/webp": { extension: "webp", signature: (bytes: Uint8Array) => String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP" },
} as const;

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_SIZE) {
      throw new ApiError("Image must be no larger than 5 MB", 400, "INVALID_IMAGE_SIZE");
    }
    const format = formats[file.type as keyof typeof formats];
    if (!format) throw new ApiError("Use a JPG, PNG, or WebP image", 400, "INVALID_IMAGE_TYPE");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!format.signature(bytes)) throw new ApiError("Image content does not match its file type", 400, "INVALID_IMAGE_CONTENT");

    const path = `questions/${randomUUID()}.${format.extension}`;
    const { error } = await createAdminClient().storage.from("question-media").upload(path, bytes, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw new ApiError("Unable to store question image", 500, "STORAGE_ERROR");
    await logAdminAction({ actorUserId: user.id, action: "question.image.upload", entityType: "question_media", entityId: path, metadata: { content_type: file.type, size_bytes: file.size } });
    return NextResponse.json({ path }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to upload question image");
  }
}
