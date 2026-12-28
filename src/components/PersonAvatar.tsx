import { useEffect, useState } from 'react';
import { getCachedPersonAvatar, loadPublicPersonAvatar } from '../lib/firebase';
import { loadThumbnail } from '../lib/mediaVault';
import { resolveAssetKey } from '../utils/archive';

interface PersonAvatarProps {
  person: {
    id: string;
    name: string;
    avatarAssetKey?: string;
    hasCloudAvatar?: boolean;
    updatedAtMs?: number;
  };
  className?: string;
  fallbackClassName?: string;
  alt?: string;
}

function isDirectUrl(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export function PersonAvatar({
  person,
  className = 'h-16 w-16 rounded-full object-cover border border-slate-200 shrink-0 dark:border-slate-700',
  fallbackClassName = 'flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  alt,
}: PersonAvatarProps) {
  const needsCloudLookup = Boolean(
    person.hasCloudAvatar || person.avatarAssetKey?.startsWith('cloud:')
  );

  const initialSrc = (() => {
    if (isDirectUrl(person.avatarAssetKey)) return person.avatarAssetKey!;
    const cached = getCachedPersonAvatar(person.id, person.updatedAtMs);
    if (cached) return cached;
    if (needsCloudLookup) return '';
    return resolveAssetKey(person.avatarAssetKey, person.id);
  })();

  const [src, setSrc] = useState<string>(initialSrc);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    let active = true;
    setErrored(false);

    if (isDirectUrl(person.avatarAssetKey)) {
      setSrc(person.avatarAssetKey!);
      return;
    }

    const cached = getCachedPersonAvatar(person.id, person.updatedAtMs);
    if (cached) {
      setSrc(cached);
      return;
    }

    if (!needsCloudLookup) {
      setSrc(resolveAssetKey(person.avatarAssetKey, person.id));
      return;
    }

    setSrc('');
    (async () => {
      const cloudUrl = await loadPublicPersonAvatar(person.id, person.updatedAtMs);
      if (active && cloudUrl) {
        setSrc(cloudUrl);
        return;
      }
      const localUrl = await loadThumbnail(`avatar_${person.id}`);
      if (active && localUrl) {
        setSrc(localUrl);
        return;
      }
      if (active) {
        setSrc(resolveAssetKey(person.avatarAssetKey, person.id));
      }
    })();

    return () => {
      active = false;
    };
  }, [person.id, person.avatarAssetKey, person.hasCloudAvatar, person.updatedAtMs, needsCloudLookup]);

  if (!src || errored) {
    return (
      <div className={fallbackClassName} aria-label={alt || person.name}>
        {person.name.charAt(0).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || person.name}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
