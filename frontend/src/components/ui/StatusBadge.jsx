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
      className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-2xl sm:rounded-full text-[11px] sm:text-xs font-semibold border max-w-full whitespace-normal sm:whitespace-nowrap text-left leading-tight ${meta.badgeClasses} ${className}`}
    >
      <StatusIcon className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${meta.iconColor}`} />
      <span className="min-w-0 break-words">{meta.label}</span>
    </span>
  );
};

export default StatusBadge;
