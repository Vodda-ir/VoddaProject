import React, { useEffect, useState } from 'react';
import { withBase } from '../constants/assets';

interface MaterialIconProps {
  name: string;
  className?: string;
}

export function MaterialIcon({ name, className = '' }: MaterialIconProps) {
  return (
    <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
      {name}
    </span>
  );
}

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
}

export function SafeImage({ src, alt, className = '', fallbackIcon = 'directions_car' }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-surface-elevated via-surface-subtle to-surface-card border border-line text-brand ${className}`}
      >
        <MaterialIcon name={fallbackIcon} className="text-headline-md opacity-85" />
      </div>
    );
  }

  return (
    <img
      src={withBase(src)}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
