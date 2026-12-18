import React from 'react';
import type { BallType } from '../types/pokemon';

interface PokeballIconProps {
  type?: BallType;
  size?: number;
  className?: string;
}

export const PokeballIcon: React.FC<PokeballIconProps> = ({
  type = 'pokeball',
  size = 28,
  className = '',
}) => {
  const palette = {
    pokeball: { top: '#EF4444', highlight: '#FCA5A5', stripe: '#1E293B', badge: '' },
    greatball: { top: '#2563EB', highlight: '#93C5FD', stripe: '#1E293B', badge: '#EF4444' },
    ultraball: { top: '#1E293B', highlight: '#64748B', stripe: '#1E293B', badge: '#FACC15' },
    masterball: { top: '#7C3AED', highlight: '#C4B5FD', stripe: '#1E293B', badge: '#EC4899' },
  }[type];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28" fill="#FFFFFF" stroke="#1E293B" strokeWidth="4" />
      <path d="M 4 32 A 28 28 0 0 1 60 32 Z" fill={palette.top} stroke="#1E293B" strokeWidth="4" />
      {type === 'greatball' && (
        <>
          <path d="M 11 18 L 21 24" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" />
          <path d="M 53 18 L 43 24" stroke="#EF4444" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
      {type === 'ultraball' && (
        <path
          d="M 14 14 L 14 26 M 50 14 L 50 26 M 14 14 L 50 14"
          fill="none"
          stroke="#FACC15"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      )}
      {type === 'masterball' && (
        <>
          <circle cx="15" cy="18" r="4.5" fill="#EC4899" />
          <circle cx="49" cy="18" r="4.5" fill="#EC4899" />
          <path
            d="M 25 19 L 28 11 L 32 16 L 36 11 L 39 19"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      <rect x="4" y="29" width="56" height="6" fill={palette.stripe} />
      <circle cx="32" cy="32" r="9.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="3.5" />
      <circle cx="32" cy="32" r="4" fill={type === 'masterball' ? '#DDD6FE' : '#F1F5F9'} />
      <path
        d="M 15 17 A 18 18 0 0 1 26 10"
        fill="none"
        stroke={palette.highlight}
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
};
