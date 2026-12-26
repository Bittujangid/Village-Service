import React from 'react';
import { useLang } from '../../context/LanguageContext';
import { getStatusMeta } from '../../utils/complaintStatus';

/**
 * Bilingual complaint status badge powered by the shared complaintStatus helper.
 * Safely normalizes both new canonical keys and legacy English/Hindi values.
 */
const StatusBadge = ({ status, className = '' }) => {
  const { lang } = useLang();
  const isHi = lang === 'hi';
  const meta = getStatusMeta(status, isHi);
  const StatusIcon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${meta.badgeClasses} ${className}`}
    >
      <StatusIcon className={`w-3.5 h-3.5 shrink-0 ${meta.iconColor}`} />
      <span>{meta.label}</span>
    </span>
  );
};

export default StatusBadge;
