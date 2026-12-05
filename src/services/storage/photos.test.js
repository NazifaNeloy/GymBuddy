import * as ImagePicker from 'expo-image-picker';
import { getSupabase } from '../supabase/client';
import {
  MAX_PHOTO_BYTES,
  PHOTO_BUCKET,
  PhotoError,
  SIGNED_URL_TTL_SECONDS,
  clearSignedUrlCache,
  getSignedUrl,
  photoPath,
  pickPhoto,
  removePhoto,
  uploadPhoto,
} from './photos';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('../supabase/client', () => ({ getSupabase: jest.fn() }));

const bucket = {
  upload: jest.fn(),
  remove: jest.fn(),
  createSignedUrl: jest.fn(),
};
const storageFrom = jest.fn(() => bucket);
const asset = (extra = {}) => ({ uri: 'file:///cache/p.jpg', mimeType: 'image/jpeg', width: 900, height: 1200, fileSize: 1000, ...extra });
const fileResponse = (bytes = 4) => ({ arrayBuffer: async () => new ArrayBuffer(bytes) });

beforeEach(() => {
  jest.clearAllMocks();
  clearSignedUrlCache();
  getSupabase.mockReturnValue({ storage: { from: storageFrom } });
  global.fetch = jest.fn(async () => fileResponse());
  bucket.upload.mockResolvedValue({ data: {}, error: null });
  bucket.remove.mockResolvedValue({ data: [], error: null });
  bucket.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/1' }, error: null });
});

it('builds paths inside the user folder', () => {
  expect(photoPath('u1', 'abc')).toBe('u1/abc.jpg');
});

describe('pickPhoto', () => {
  it('returns the chosen library photo without asking for a permission', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [asset()] });
    await expect(pickPhoto()).resolves.toEqual({
      uri: 'file:///cache/p.jpg',
      mimeType: 'image/jpeg',
      width: 900,
      height: 1200,
      fileSize: 1000,
    });
    expect(ImagePicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchImageLibraryAsync.mock.calls[0][0]).toMatchObject({ quality: 0.7, mediaTypes: ['images'] });
  });

  it('returns null when cancelled', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickPhoto('library')).resolves.toBeNull();
  });

  it('asks for camera access and explains a refusal', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false });
    await expect(pickPhoto('camera')).rejects.toMatchObject({ name: 'PhotoError', code: 'permission_denied' });
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('takes a photo with the camera when allowed', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
    ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [asset({ mimeType: undefined })] });
    await expect(pickPhoto('camera')).resolves.toMatchObject({ mimeType: 'image/jpeg' });
  });

  it('rejects photos over the bucket limit', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [asset({ fileSize: MAX_PHOTO_BYTES + 1 })] });
    await expect(pickPhoto()).rejects.toMatchObject({ code: 'too_large' });
  });
});

describe('uploadPhoto', () => {
  it('uploads the file bytes to the private bucket without overwriting', async () => {
    await uploadPhoto({ path: 'u1/a.jpg', uri: 'file:///cache/p.jpg', contentType: 'image/jpeg' });
    expect(global.fetch).toHaveBeenCalledWith('file:///cache/p.jpg');
    expect(storageFrom).toHaveBeenCalledWith(PHOTO_BUCKET);
    const [path, body, options] = bucket.upload.mock.calls[0];
    expect(path).toBe('u1/a.jpg');
    expect(body).toBeInstanceOf(ArrayBuffer);
    expect(options).toEqual({ contentType: 'image/jpeg', upsert: false });
  });

  it('treats "already exists" as success, so retries are safe', async () => {
    bucket.upload.mockResolvedValue({ data: null, error: { statusCode: '409', message: 'The resource already exists' } });
    await expect(uploadPhoto({ path: 'u1/a.jpg', uri: 'file:///x' })).resolves.toBeUndefined();
  });

  it('throws other storage errors so the queue can retry them', async () => {
    const error = { statusCode: '403', message: 'new row violates row-level security policy' };
    bucket.upload.mockResolvedValue({ data: null, error });
    await expect(uploadPhoto({ path: 'u1/a.jpg', uri: 'file:///x' })).rejects.toBe(error);
  });

  it('reports a vanished local file as a permanent PhotoError, not a network error', async () => {
    global.fetch.mockRejectedValue(new TypeError('Network request failed'));
    const error = await uploadPhoto({ path: 'u1/a.jpg', uri: 'file:///gone' }).catch((e) => e);
    expect(error).toBeInstanceOf(PhotoError);
    expect(error.code).toBe('file_missing');
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it('treats an empty file as missing', async () => {
    global.fetch.mockResolvedValue(fileResponse(0));
    await expect(uploadPhoto({ path: 'u1/a.jpg', uri: 'file:///empty' })).rejects.toMatchObject({ code: 'file_missing' });
  });
});

describe('removePhoto', () => {
  it('removes the object', async () => {
    await removePhoto('u1/a.jpg');
    expect(bucket.remove).toHaveBeenCalledWith(['u1/a.jpg']);
  });

  it('throws storage errors', async () => {
    bucket.remove.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(removePhoto('u1/a.jpg')).rejects.toEqual({ message: 'boom' });
  });
});

describe('getSignedUrl', () => {
  it('creates a short-lived URL and reuses it until shortly before it expires', async () => {
    const t0 = 1_000_000;
    await expect(getSignedUrl('u1/a.jpg', t0)).resolves.toBe('https://signed/1');
    expect(bucket.createSignedUrl).toHaveBeenCalledWith('u1/a.jpg', SIGNED_URL_TTL_SECONDS);

    await getSignedUrl('u1/a.jpg', t0 + 60_000);
    expect(bucket.createSignedUrl).toHaveBeenCalledTimes(1);

    bucket.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/2' }, error: null });
    await expect(getSignedUrl('u1/a.jpg', t0 + SIGNED_URL_TTL_SECONDS * 1000)).resolves.toBe('https://signed/2');
    expect(bucket.createSignedUrl).toHaveBeenCalledTimes(2);
  });

  it('returns null instead of failing (no path, storage error, or offline)', async () => {
    await expect(getSignedUrl(null)).resolves.toBeNull();
    bucket.createSignedUrl.mockResolvedValueOnce({ data: null, error: { message: 'Object not found' } });
    await expect(getSignedUrl('u1/missing.jpg')).resolves.toBeNull();
    bucket.createSignedUrl.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(getSignedUrl('u1/offline.jpg')).resolves.toBeNull();
  });

  it('forgets the URL of a removed photo', async () => {
    await getSignedUrl('u1/a.jpg');
    await removePhoto('u1/a.jpg');
    await getSignedUrl('u1/a.jpg');
    expect(bucket.createSignedUrl).toHaveBeenCalledTimes(2);
  });
});
