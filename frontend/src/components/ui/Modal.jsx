import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, FileText } from 'lucide-react';

/**
 * Responsive Modal Component
 *
 * Uses a dynamic-viewport scrollable overlay (h-dvh w-screen overflow-y-auto) rendered via
 * createPortal in document.body so mobile browser toolbar/camera resizes (e.g. Android Chrome
 * Back from camera/file picker) never clip the modal or expose the homepage underneath.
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
      className="fixed inset-0 z-50 h-dvh w-screen overflow-y-auto overscroll-contain bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex min-h-full items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`w-full my-6 sm:my-8 ${maxWidth} bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Civic Header */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-slate-100 bg-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
                  {icon || <FileText className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition active:scale-95 shrink-0 cursor-pointer"
                aria-label="बंद करें (Close modal)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Content area: natural height so the outer overlay scrolls cleanly without clipping */}
          <div className="flex flex-col">
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Modal;
