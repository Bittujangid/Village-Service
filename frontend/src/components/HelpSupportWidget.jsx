import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import HelpModal from './HelpModal';

const OPEN_HELP_EVENT = 'gramseva:open-help';

/**
 * Trigger the global Help & Support modal from anywhere (e.g. Navbar).
 */
export const openHelpModal = () => {
  window.dispatchEvent(new CustomEvent(OPEN_HELP_EVENT));
};

/**
 * Renders the subtle floating Help button and bilingual HelpModal on public
 * and authentication routes. Intentionally hidden on /admin/dashboard.
 */
const HelpSupportWidget = () => {
  const { lang } = useLang();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const isDashboard = location.pathname.startsWith('/admin/dashboard');

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener(OPEN_HELP_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_HELP_EVENT, handleOpen);
  }, []);

  // Close modal if user navigates into dashboard
  useEffect(() => {
    if (isDashboard && isOpen) {
      setIsOpen(false);
    }
  }, [isDashboard, isOpen]);

  if (isDashboard) return null;

  const isHi = lang === 'hi';

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-30 inline-flex items-center justify-center gap-1.5 w-11 h-11 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white border border-slate-700/80 shadow-lg shadow-slate-950/25 hover:-translate-y-0.5 active:scale-95 transition-[transform,background-color] duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-400"
        title={isHi ? 'तकनीकी मदद' : 'Technical Help'}
        aria-label={isHi ? 'मदद और सहायता खोलें' : 'Open Help and Support'}
      >
        <HelpCircle className="w-5 h-5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
        <span className="hidden sm:inline text-xs font-semibold tracking-wide whitespace-nowrap">
          {isHi ? 'मदद' : 'Help'}
        </span>
      </button>

      <HelpModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
};

export default HelpSupportWidget;
