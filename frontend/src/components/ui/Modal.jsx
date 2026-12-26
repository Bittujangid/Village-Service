import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, FileText } from 'lucide-react';

/**
 * Responsive Modal Component
 *
 * Mobile (< 640px):
 *   Renders as a clean full-screen sheet with a SINGLE scroll container (no rounded
 *   card clip mask, no max-h-[90%], no nested overflow-y-auto). This prevents Android
 *   Chrome from dropping painted child tiles and turning the modal blank white after
 *   the user opens the camera/file picker and presses Back without choosing a photo.
 *
 * Desktop (>= 640px):
 *   Renders as a centered elevated modal card with a pinned header and a scrollable body.
 *   Corners are rounded on the header and body directly (no overflow-hidden on the card).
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
  const overlayRef = useRef(null);
  const modalCardRef = useRef(null);
  const modalBodyRef = useRef(null);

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

  // Force a lightweight repaint when returning from the camera/file picker or another app.
  // Preserves all React form state and the user's current scroll position.
  useEffect(() => {
    if (!isOpen) return;

    let rafId = null;
    let delayedTimerId = null;

    const repaintModal = () => {
      const card = modalCardRef.current;
      const isMobile = window.innerWidth < 640;
      const scroller = isMobile ? overlayRef.current : modalBodyRef.current;

      if (!card || !scroller) {
        return;
      }

      // Save scroll position so the user stays right where they tapped "Attach Photo"
      const savedScrollTop = scroller.scrollTop;

      // Trigger a clean layout/paint pass without creating a GPU transform layer
      scroller.style.overflowY = 'hidden';
      void card.offsetHeight;
      scroller.style.overflowY = '';

      scroller.scrollTop = savedScrollTop;
    };

    const scheduleRepaint = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (delayedTimerId !== null) {
        clearTimeout(delayedTimerId);
      }

      // Run on the next frame, and once more after 150ms for slower Android resume cycles
      rafId = requestAnimationFrame(() => {
        repaintModal();
        delayedTimerId = setTimeout(repaintModal, 150);
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleRepaint();
      }
    };

    // Listen in capture phase because native <input type="file"> cancel events do not bubble
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('cancel', scheduleRepaint, true);
    window.addEventListener('focus', scheduleRepaint);
    window.addEventListener('pageshow', scheduleRepaint);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (delayedTimerId !== null) {
        clearTimeout(delayedTimerId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('cancel', scheduleRepaint, true);
      window.removeEventListener('focus', scheduleRepaint);
      window.removeEventListener('pageshow', scheduleRepaint);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 overflow-y-auto bg-white touch-pan-y sm:flex sm:items-center sm:justify-center sm:overflow-hidden sm:bg-black/60 sm:p-4"
      style={{ WebkitOverflowScrolling: 'touch' }}
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Mobile: flat full-screen sheet (single scroll layer). Desktop: centered card. */}
      <div
        ref={modalCardRef}
        className={`relative flex min-h-full w-full flex-col bg-white sm:min-h-0 sm:max-h-[90%] ${maxWidth} sm:rounded-2xl sm:shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Civic Header (sticky on mobile sheet, static flex item on desktop card) */}
        <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-[#0F172A] border-b border-slate-800 sm:static sm:rounded-t-2xl">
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

        {/* Modal Body (flows naturally on mobile; scrolls inside card on desktop) */}
        <div
          ref={modalBodyRef}
          className="flex-1 bg-white sm:min-h-0 sm:overflow-y-auto sm:rounded-b-2xl sm:touch-pan-y"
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
