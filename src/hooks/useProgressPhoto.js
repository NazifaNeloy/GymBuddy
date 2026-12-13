import { useEffect, useState } from 'react';
import { resolvePhotoUri, useBodyStatsStore } from '../store/bodyStatsStore';
import { useNetworkStatus } from './useNetworkStatus';

/**
 * Something to show for a stored progress photo: the local file until it is uploaded, then a
 * short-lived signed URL. Tries again by itself when the connection comes back.
 * Returns { uri, status: 'loading' | 'ready' | 'unavailable', isOffline, retry, onError }.
 */
export function useProgressPhoto(path) {
  const localUri = useBodyStatsStore((s) => s.localPhotos[path]);
  const { isOffline } = useNetworkStatus();
  const [attempt, setAttempt] = useState(0);
  const [resolved, setResolved] = useState(null); // { key, uri }
  const [failedKey, setFailedKey] = useState(null);

  // Any change here means an earlier result or failure no longer counts.
  const key = [path, localUri ?? 'remote', isOffline, attempt].join('|');

  useEffect(() => {
    if (!path || localUri) return undefined;
    let active = true;
    resolvePhotoUri({ photo_path: path }).then((uri) => {
      if (active) setResolved({ key, uri });
    });
    return () => {
      active = false;
    };
  }, [path, localUri, key]);

  const uri = localUri ?? (resolved?.key === key ? resolved.uri : undefined);
  let status = 'ready';
  if (uri === undefined) status = 'loading';
  else if (uri === null || failedKey === key) status = 'unavailable';

  return {
    uri: status === 'ready' ? uri : null,
    status,
    isOffline,
    retry: () => setAttempt((n) => n + 1),
    onError: () => setFailedKey(key),
  };
}
