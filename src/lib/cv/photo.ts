/**
 * Optional CV photo: validation and storage helpers (server-only).
 *
 * Only JPEG and PNG are accepted because those are the formats pdf-lib can
 * embed. The type is read from the file's magic bytes, not its name.
 */

import type { createClient } from "@/lib/supabase/server";

export const PHOTO_BUCKET = "profile-photos";
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type PhotoType = "jpeg" | "png";
export type CvPhoto = { bytes: Uint8Array; type: PhotoType };

type Supabase = Awaited<ReturnType<typeof createClient>>;

export function detectPhotoType(bytes: Uint8Array): PhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, i) => bytes[i] === byte)) return "png";
  return null;
}

export type PhotoCheck = { ok: true; photo: CvPhoto } | { ok: false; error: string };

export async function readPhotoUpload(file: File): Promise<PhotoCheck> {
  if (!file.size) return { ok: false, error: "The image is empty." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "The photo must be 2 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectPhotoType(bytes);
  if (!type) return { ok: false, error: "Upload a JPG or PNG image." };
  return { ok: true, photo: { bytes, type } };
}

export const photoContentType = (type: PhotoType) => (type === "jpeg" ? "image/jpeg" : "image/png");

/** Storage path for a new photo, inside the user's own folder. */
export const photoPath = (userId: string, type: PhotoType) =>
  `${userId}/photo-${Date.now()}.${type === "jpeg" ? "jpg" : "png"}`;

/** The user's photo path, or null when they have none. */
export async function loadPhotoPath(supabase: Supabase, userId: string): Promise<string | null> {
  const { data } = await supabase.from("profiles").select("photo_path").eq("user_id", userId).maybeSingle();
  return data?.photo_path || null;
}

/** Short-lived URL to show the photo on a page. */
export async function signedPhotoUrl(supabase: Supabase, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** The photo's bytes for the PDF. A missing or unreadable file means no photo. */
export async function downloadPhoto(supabase: Supabase, path: string | null): Promise<CvPhoto | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).download(path);
  if (!data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  const type = detectPhotoType(bytes);
  return type ? { bytes, type } : null;
}
