import { useState } from 'react';

interface ProductVisualProps {
  photo: string;
  emoji: string;
  name: string;
  size?: 'card' | 'detail' | 'thumb';
  className?: string;
}

export function ProductVisual({
  photo,
  emoji,
  name,
  size = 'card',
  className = '',
}: ProductVisualProps) {
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const hasPhoto = Boolean(photo && photo.trim().length > 0) && !imgError;

  if (hasPhoto) {
    return (
      <div
        className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${className}`}
      >
        {!imgLoaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-zinc-200 dark:bg-zinc-700/70"
          />
        )}
        <img
          src={photo}
          alt={name}
          referrerPolicy="no-referrer"
          loading={size === 'detail' ? 'eager' : 'lazy'}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }

  const emojiSize =
    size === 'detail'
      ? 'text-7xl sm:text-8xl'
      : size === 'thumb'
        ? 'text-xl'
        : 'text-5xl sm:text-6xl';

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center bg-zinc-100 dark:bg-zinc-800/80 select-none ${className}`}
      aria-label={name}
    >
      <span
        role="img"
        aria-label={name}
        className={`leading-none transition-transform duration-200 group-hover:scale-105 ${emojiSize}`}
      >
        {emoji?.trim() || '📦'}
      </span>
    </div>
  );
}
