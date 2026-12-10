import React, { useEffect, useState } from 'react';
import { withBase } from '../constants/assets';
import { useLanguage } from '../context/LanguageContext';

interface UserAvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(name: string, fallbackChar: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallbackChar;
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''} ${parts[1][0] ?? ''}`.trim();
}

export function UserAvatar({ src, name, size = 'md', className = '' }: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  const { language } = useLanguage();
  const fallbackChar = language === 'en' ? 'U' : language === 'ar' ? 'م' : 'ک';

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const sizeMap: Record<NonNullable<UserAvatarProps['size']>, string> = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-9 h-9 text-label-sm',
    md: 'w-11 h-11 text-label-lg',
    lg: 'w-14 h-14 text-title-md',
    xl: 'w-16 h-16 text-title-lg',
  };

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={name}
        className={`${sizeMap[size]} rounded-full bg-surface-elevated border border-accent/60 text-brand font-title inline-flex items-center justify-center shrink-0 select-none ${className}`}
      >
        {getInitials(name, fallbackChar)}
      </span>
    );
  }

  return (
    <img
      src={withBase(src)}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeMap[size]} rounded-full object-cover object-top border border-line shrink-0 bg-surface-subtle ${className}`}
    />
  );
}
