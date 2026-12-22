import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, FileText } from 'lucide-react';

/**
 * Responsive Modal Component
 *
 * Uses a locked dynamic-viewport backdrop (h-dvh w-screen overflow-hidden) and a
 * max-h-[90dvh] flex-col card with a single scrollable body (min-h-0 flex-1 overflow-y-auto)
 * so both desktop mouse-wheel and mobile touch scrolling always work inside the modal.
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
  const bodyRef = useRef(null);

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

  // Nudge a compositor repaint when returning from native camera/file picker on Android Chrome
  useEffect(() => {
    if (!isOpen) return;

    let outerRafId = null;
    let innerRafId = null;

    const triggerRepaint = () => {
      if (document.visibilityState === 'hidden') return;
      const el = bodyRef.current;
      if (!el) return;

      if (outerRafId !== null) cancelAnimationFrame(outerRafId);
      if (innerRafId !== null) cancelAnimationFrame(innerRafId);

      outerRafId = requestAnimationFrame(() => {
        outerRafId = null;
        const savedScrollTop = el.scrollTop;
        el.style.transform = 'translateZ(0)';
        // Force layout read so Android Chrome re-rasterizes the full scrollable layer
        void el.offsetHeight;

        innerRafId = requestAnimationFrame(() => {
          innerRafId = null;
          el.style.transform = '';
          if (el.scrollTop !== savedScrollTop) {
            el.scrollTop = savedScrollTop;
          }
        });
      });
    };

    window.addEventListener('focus', triggerRepaint);
    document.addEventListener('visibilitychange', triggerRepaint);

    return () => {
      if (outerRafId !== null) cancelAnimationFrame(outerRafId);
      if (innerRafId !== null) cancelAnimationFrame(innerRafId);
      window.removeEventListener('focus', triggerRepaint);
      document.removeEventListener('visibilitychange', triggerRepaint);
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
      className="fixed inset-0 z-50 flex h-dvh w-screen items-center justify-center overflow-hidden bg-black/60 p-4 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex max-h-[90dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Civic Header */}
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

        {/* Scrollable Modal Body */}
        <div
          ref={bodyRef}
          className="min-h-0 flex-1 overflow-y-auto touch-pan-y transform-gpu will-change-scroll"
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
