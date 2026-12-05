import * as ImagePicker from 'expo-image-picker';
import { getSupabase } from '../supabase/client';

/**
 * Progress photos in the private Supabase Storage bucket `progress-photos`.
 * Object path: `{user_id}/{uuid}.jpg` (storage RLS only allows a user's own folder).
 * Photos are never public: the app shows them through short-lived signed URLs.
 */

export const PHOTO_BUCKET = 'progress-photos';
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // bucket limit
export const SIGNED_URL_TTL_SECONDS = 15 * 60;
const REFRESH_MARGIN_MS = 60 * 1000; // ask for a new URL a minute before the old one expires

// quality < 1 re-encodes as JPEG, which keeps phone photos well under the 5 MB bucket limit.
const PICKER_OPTIONS = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [3, 4], exif: false };

export class PhotoError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PhotoError';
    this.code = code; // 'permission_denied' | 'too_large' | 'file_missing'
  }
}

export function photoPath(userId, photoId) {
  return `${userId}/${photoId}.jpg`;
}

/**
 * Let the user take or choose a photo. Returns { uri, mimeType, width, height, fileSize },
 * or null if they cancelled. Throws PhotoError for denied camera access or a too-large file.
 * (Choosing from the library needs no permission on current iOS/Android: the system picker is used.)
 */
export async function pickPhoto(source = 'library') {
  const camera = source === 'camera';
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new PhotoError('permission_denied', 'Allow camera access in Settings to take a progress photo.');
    }
  }
  const result = camera
    ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
    : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  if (asset.fileSize && asset.fileSize > MAX_PHOTO_BYTES) {
    throw new PhotoError('too_large', 'That photo is larger than 5 MB. Please choose a smaller one.');
  }
  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? 'image/jpeg',
    width: asset.width ?? null,
    height: asset.height ?? null,
    fileSize: asset.fileSize ?? null,
  };
}

/** Read a local file (file://, content://, blob: or data: URI) into an ArrayBuffer. */
async function readLocalFile(uri) {
  let buffer;
  try {
    const response = await fetch(uri);
    buffer = await response.arrayBuffer();
  } catch {
    buffer = null;
  }
  // A cache file the OS cleaned up cannot be read: this is permanent, not a network problem.
  if (!buffer || buffer.byteLength === 0) {
    throw new PhotoError('file_missing', 'The photo file is no longer on this device.');
  }
  return buffer;
}

const alreadyExists = (error) =>
  String(error?.statusCode ?? error?.status ?? '') === '409' || /already exists|duplicate/i.test(error?.message ?? '');

/**
 * Upload a local photo. Safe to retry: if an earlier attempt already stored the object
 * (e.g. the app closed before the queue entry was removed), the 409 counts as success.
 */
export async function uploadPhoto({ path, uri, contentType = 'image/jpeg' }) {
  const body = await readLocalFile(uri);
  const { error } = await getSupabase().storage.from(PHOTO_BUCKET).upload(path, body, { contentType, upsert: false });
  if (error && !alreadyExists(error)) throw error;
}

/** Delete a stored photo. Removing an object that does not exist is not an error. */
export async function removePhoto(path) {
  const { error } = await getSupabase().storage.from(PHOTO_BUCKET).remove([path]);
  if (error) throw error;
  signedUrls.delete(path);
}

const signedUrls = new Map(); // path -> { url, expiresAt }

/**
 * Short-lived URL to display a photo, cached in memory until shortly before it expires.
 * Returns null when it cannot be created (offline, or the photo was never uploaded),
 * so the UI can show a placeholder instead of failing.
 */
export async function getSignedUrl(path, now = Date.now()) {
  if (!path) return null;
  const cached = signedUrls.get(path);
  if (cached && cached.expiresAt - REFRESH_MARGIN_MS > now) return cached.url;
  try {
    const { data, error } = await getSupabase()
      .storage.from(PHOTO_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) return null;
    signedUrls.set(path, { url: data.signedUrl, expiresAt: now + SIGNED_URL_TTL_SECONDS * 1000 });
    return data.signedUrl;
  } catch {
    return null;
  }
}

/** Forget cached URLs (on sign-out). */
export function clearSignedUrlCache() {
  signedUrls.clear();
}
