import React from 'react';
import { TYPE_STYLES } from '../data/constants';

interface TypeBadgeProps {
  type: string;
  size?: 'xs' | 'sm';
}

export const TypeBadge: React.FC<TypeBadgeProps> = ({ type, size = 'xs' }) => {
  const style = TYPE_STYLES[type] || TYPE_STYLES.normal;
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold border ${padding}`}
      style={{
        backgroundColor: style.bg,
        color: style.text,
        borderColor: style.border,
      }}
    >
      {style.label}
    </span>
  );
};
