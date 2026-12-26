import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, FileText } from 'lucide-react';

/**
 * Responsive Modal Component
 *
 * Uses a plain fixed inset-0 backdrop and a max-h-[90%] flex-col card with a single
 * non-composited scrollable body (min-h-0 flex-1 overflow-y-auto bg-white touch-pan-y)
 * to avoid Android Chrome dvh and GPU layer clipping bugs after camera resume.
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidth = 'max-w-2xl',
}) => {
  // Lock background body scroll while open and restore on close/unmount.
  // Keyed strictly on [isOpen] so closed sibling modals re-rendering with new onClose
  // callbacks cannot clear an open modal's scroll lock.
  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Close modal on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex max-h-[90%] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Civic Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 bg-[#0F172A] border-b border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/10 text-indigo-200 flex items-center justify-center border border-white/15 shrink-0">
                {icon || <FileText className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-base font-bold text-white tracking-tight truncate">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors active:scale-95 shrink-0 cursor-pointer"
              aria-label="बंद करें (Close modal)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div
          className="min-h-0 flex-1 overflow-y-auto bg-white touch-pan-y"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Modal;
