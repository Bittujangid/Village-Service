import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  Lock, 
  LayoutDashboard, 
  LogOut, 
  Languages, 
  Menu, 
  X, 
  RefreshCw, 
  FilePlus2, 
  SearchCheck, 
  ShieldCheck, 
  Users,
  ChevronRight,
  Sparkles,
  Globe,
  HelpCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LanguageContext';
import { openHelpModal } from './HelpSupportWidget';
import toast from 'react-hot-toast';

const Navbar = ({ onOpenGrievance, onOpenTrack }) => {
  const { isAuthenticated, logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Lightweight scroll listener for subtle desktop header elevation
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    toast.success(lang === 'hi' ? 'लॉगआउट सफल' : 'Logged out successfully');
    navigate('/');
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    toast.success(lang === 'hi' ? 'पोर्टल रीफ्रेश हो रहा है...' : 'Refreshing portal...');
    setTimeout(() => {
      window.location.reload();
    }, 400);
  };

  const handleNoticesClick = () => {
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate('/');
    }
  };

  const handleTrackClick = () => {
    if (onOpenTrack) {
      onOpenTrack();
    } else {
      navigate('/');
    }
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full bg-gradient-to-r from-[#0F172A] via-[#16213E] to-[#0F172A] transition-shadow duration-200 ${
          isScrolled
            ? 'shadow-lg shadow-slate-950/30'
            : 'shadow-sm shadow-slate-950/15'
        }`}
      >
        <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 lg:gap-4 py-2 sm:py-2.5">

            {/* Left Brand: Sarpanch Circular Photo (with Emblem fallback) + Title */}
            <Link
              to="/"
              className="flex items-center gap-2 sm:gap-3 group focus:outline-none focus:ring-2 focus:ring-indigo-400/50 rounded-xl p-0 sm:p-1 min-w-0"
              aria-label={t.navTitle}
            >
              <div className="shrink-0 rounded-full p-[2px] border border-amber-300/60 bg-gradient-to-tr from-amber-300/45 via-white/25 to-amber-400/35 animate-avatar-breath motion-reduce:animate-none transition-shadow duration-200">
                {imgError ? (
                  <div className="relative flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-full ring-2 ring-white/95 bg-slate-800 group-hover:scale-105 transition-transform duration-200">
                    <svg viewBox="0 0 100 100" className="w-6 h-6 text-indigo-200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <circle cx="50" cy="50" r="45" stroke="currentColor" strokeWidth="4" />
                      <circle cx="50" cy="50" r="41" stroke="currentColor" strokeWidth="1.5" />
                      <circle cx="50" cy="50" r="10" stroke="currentColor" strokeWidth="4" fill="currentColor" />
                      {Array.from({ length: 24 }).map((_, i) => (
                        <line key={i} x1="50" y1="50"
                          x2={50 + 40 * Math.cos((i * 15 * Math.PI) / 180)}
                          y2={50 + 40 * Math.sin((i * 15 * Math.PI) / 180)}
                          stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                        />
                      ))}
                    </svg>
                  </div>
                ) : (
                  <img
                    src="/sarpanch.png"
                    alt={lang === 'hi' ? 'श्री लखन गुर्जर (सरपंच)' : 'Shree Lakhan Gurjar (Sarpanch)'}
                    onError={() => setImgError(true)}
                    className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-full object-cover object-[center_20%] ring-2 ring-white/95 bg-slate-800 group-hover:scale-105 transition-transform duration-200"
                  />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="min-w-0 text-[13px] sm:text-base lg:text-lg font-bold leading-tight text-white tracking-[-0.015em] sm:tracking-tight group-hover:text-indigo-100 transition-colors whitespace-nowrap sm:truncate">
                    {t.navTitle}
                  </span>
                  <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-400/15 border border-indigo-300/30 text-indigo-200 text-[10px] font-bold tracking-wider uppercase shrink-0">
                    {lang === 'hi' ? 'आधिकारिक' : 'OFFICIAL'}
                  </span>
                </div>
                {/* Mobile subtitle (fits cleanly without ellipsis at 360px+) */}
                <p className="sm:hidden text-[10.5px] leading-tight text-slate-300 font-medium tracking-[-0.01em] whitespace-nowrap">
                  {lang === 'hi' ? 'श्री लखन गुर्जर (सरपंच)' : 'Shree Lakhan Gurjar (Sarpanch)'}
                </p>
                {/* Desktop 2-line hierarchy */}
                <p className="hidden sm:block text-xs text-slate-300 font-medium leading-tight mt-0.5 truncate">
                  {lang === 'hi'
                    ? 'ई-शासन पोर्टल • श्री लखन गुर्जर (सरपंच)'
                    : 'e-Governance Portal • Shree Lakhan Gurjar (Sarpanch)'}
                </p>
              </div>
            </Link>

            {/* Center Quick Links (Desktop only: >= lg) */}
            <nav
              className="hidden lg:flex items-center gap-6 shrink-0"
              aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : 'Primary navigation'}
            >
              <button
                type="button"
                onClick={handleNoticesClick}
                className="relative py-1 text-sm font-medium text-slate-200 hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:origin-left after:scale-x-0 after:bg-indigo-400 after:rounded-full after:transition-transform after:duration-200 after:ease-out hover:after:scale-x-100"
              >
                {lang === 'hi' ? 'सूचनाएं' : 'Notices'}
              </button>
              <button
                type="button"
                onClick={handleTrackClick}
                className="relative py-1 text-sm font-medium text-slate-200 hover:text-white transition-colors duration-150 whitespace-nowrap cursor-pointer after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:origin-left after:scale-x-0 after:bg-indigo-400 after:rounded-full after:transition-transform after:duration-200 after:ease-out hover:after:scale-x-100"
              >
                {lang === 'hi' ? 'स्थिति जांचें' : 'Track Status'}
              </button>
              <a
                href={location.pathname === '/' ? '#directory' : '/#directory'}
                className="relative py-1 text-sm font-medium text-slate-200 hover:text-white transition-colors duration-150 whitespace-nowrap after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-full after:origin-left after:scale-x-0 after:bg-indigo-400 after:rounded-full after:transition-transform after:duration-200 after:ease-out hover:after:scale-x-100"
              >
                {lang === 'hi' ? 'जनप्रतिनिधि' : 'Representatives'}
              </a>
            </nav>

            {/* Desktop Actions (>= md) */}
            <div className="hidden md:flex items-center gap-2.5 shrink-0">
              {/* Grouped Secondary Utility Capsule: Refresh + Language */}
              <div className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 p-1">
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="group/refresh p-1.5 rounded-full hover:bg-white/15 text-slate-200 hover:text-white transition-colors duration-150 active:scale-95 select-none touch-manipulation focus:outline-none focus:ring-2 focus:ring-indigo-400/50 cursor-pointer disabled:opacity-50"
                  title={lang === 'hi' ? 'पोर्टल रीफ्रेश करें' : 'Refresh portal'}
                  aria-label="Refresh Portal"
                >
                  <RefreshCw className={`w-3.5 h-3.5 transition-transform duration-300 group-hover/refresh:rotate-180 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={openHelpModal}
                  className="p-1.5 rounded-full hover:bg-white/15 text-slate-200 hover:text-amber-200 transition-colors duration-150 active:scale-95 select-none touch-manipulation focus:outline-none focus:ring-2 focus:ring-indigo-400/50 cursor-pointer"
                  title={lang === 'hi' ? 'मदद और तकनीकी सहायता' : 'Help & Support'}
                  aria-label={lang === 'hi' ? 'मदद और तकनीकी सहायता' : 'Help & Support'}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>

                <span className="h-4 w-px bg-white/15 mx-0.5" aria-hidden="true" />

                <div className="inline-flex items-center gap-0.5" role="group" aria-label="Language switcher">
                  <button
                    type="button"
                    onClick={() => { if (lang !== 'hi') toggleLang(); }}
                    className={`rounded-full px-2.5 py-1 text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      lang === 'hi'
                        ? 'bg-white text-[#0F172A] font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white font-medium'
                    }`}
                    aria-pressed={lang === 'hi'}
                  >
                    हिंदी
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (lang !== 'en') toggleLang(); }}
                    className={`rounded-full px-2.5 py-1 text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      lang === 'en'
                        ? 'bg-white text-[#0F172A] font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white font-medium'
                    }`}
                    aria-pressed={lang === 'en'}
                  >
                    EN
                  </button>
                </div>
              </div>

              {/* Admin Actions */}
              {isAuthenticated ? (
                <div className="flex items-center gap-2">
                  <Link
                    to="/admin/dashboard"
                    className="group bg-white hover:bg-indigo-50 text-[#0F172A] border border-white/90 rounded-full px-4 py-2 text-sm font-semibold shadow-[0_2px_12px_rgba(255,255,255,0.16)] hover:shadow-[0_4px_18px_rgba(129,140,248,0.35)] hover:-translate-y-0.5 active:scale-[0.98] transition-[transform,background-color,box-shadow] duration-200 inline-flex items-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-indigo-300/70"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span>{t.adminDashboard}</span>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-700 group-hover:translate-x-0.5 transition-[color,transform] duration-200 shrink-0" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 hover:text-white text-xs font-semibold px-3.5 py-2 rounded-full transition-colors duration-150 active:scale-[0.98] select-none touch-manipulation inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.logout}</span>
                  </button>
                </div>
              ) : (
                <Link
                  to="/admin/login"
                  className="group bg-white hover:bg-indigo-50 text-[#0F172A] border border-white/90 rounded-full px-4 py-2 text-sm font-semibold shadow-[0_2px_12px_rgba(255,255,255,0.16)] hover:shadow-[0_4px_18px_rgba(129,140,248,0.35)] hover:-translate-y-0.5 active:scale-[0.98] transition-[transform,background-color,box-shadow] duration-200 inline-flex items-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-indigo-300/70"
                >
                  <Lock className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>{t.adminLogin}</span>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-700 group-hover:translate-x-0.5 transition-[color,transform] duration-200 shrink-0" />
                </Link>
              )}
            </div>

            {/* Mobile & Tablet Controls (< md): Compact Language Capsule + Hamburger Button */}
            <div className="flex md:hidden items-center gap-1 shrink-0">
              {/* Matching Dark-Glass Language Capsule */}
              <div
                className="inline-flex items-center rounded-full bg-white/10 border border-white/15 p-0.5"
                role="group"
                aria-label="Language switcher"
              >
                <button
                  type="button"
                  onClick={() => { if (lang !== 'hi') toggleLang(); }}
                  className={`rounded-full px-1.5 py-1 text-[10.5px] leading-none transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    lang === 'hi'
                      ? 'bg-white text-[#0F172A] font-semibold'
                      : 'text-slate-200 hover:text-white font-medium'
                  }`}
                  aria-pressed={lang === 'hi'}
                >
                  हिंदी
                </button>
                <button
                  type="button"
                  onClick={() => { if (lang !== 'en') toggleLang(); }}
                  className={`rounded-full px-1.5 py-1 text-[10.5px] leading-none transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    lang === 'en'
                      ? 'bg-white text-[#0F172A] font-semibold'
                      : 'text-slate-200 hover:text-white font-medium'
                  }`}
                  aria-pressed={lang === 'en'}
                >
                  EN
                </button>
              </div>

              {/* Hamburger Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-1.5 shrink-0 rounded-lg text-slate-100 hover:bg-white/10 border border-white/15 focus:outline-none focus:ring-2 focus:ring-indigo-400/50 transition-all duration-200 active:scale-95 select-none touch-manipulation cursor-pointer"
                aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="w-[18px] h-[18px] text-white" />
                ) : (
                  <Menu className="w-[18px] h-[18px] text-white" />
                )}
              </button>
            </div>

          </div>
        </div>

        {/* Subtle Animated Bottom Accent Line (gold / saffron / sky-blue shimmer) */}
        <div
          className="h-[3px] w-full animate-navbar-shimmer motion-reduce:animate-none"
          aria-hidden="true"
        />
      </header>

      {/* Mobile Drawer Backdrop & Slide-out Menu (kept mounted for smooth exit animations) */}
      <div
        className={`fixed inset-0 z-50 md:hidden ${
          mobileMenuOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        {/* Backdrop overlay (opacity-only, no backdrop-blur for smooth 60fps on Android) */}
        <div
          className={`fixed inset-0 bg-slate-950/55 transition-opacity duration-300 ease-out ${
            mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Drawer Panel (GPU transform-only slide) */}
        <div
          className={`fixed right-0 top-0 h-full w-[82%] max-w-xs bg-white shadow-2xl transform will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex flex-col h-full">
            {/* Dynamic Bilingual Charcoal Navy Header */}
            <div className="bg-[#0F172A] text-white border-b border-slate-800 p-5 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-800/90 border border-slate-700/80 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-white leading-tight truncate">
                      {t.navTitle}
                    </h2>
                    <p className="text-[11px] text-blue-100/90 font-medium leading-tight mt-0.5 truncate">
                      {t.navSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="bg-transparent hover:bg-slate-800 text-slate-200 rounded-full p-2 transition-colors shrink-0 cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">

              {/* Compact Segmented Language Toggle */}
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 px-1">
                  {lang === 'hi' ? 'भाषा' : 'Language'}
                </p>
                <div className="bg-slate-100 p-1 rounded-full flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => { if (lang !== 'hi') toggleLang(); }}
                    className={`flex-1 py-2 px-3 text-xs rounded-full transition-colors duration-150 flex items-center justify-center cursor-pointer ${
                      lang === 'hi'
                        ? 'bg-white text-blue-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    हिन्दी
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (lang !== 'en') toggleLang(); }}
                    className={`flex-1 py-2 px-3 text-xs rounded-full transition-colors duration-150 flex items-center justify-center cursor-pointer ${
                      lang === 'en'
                        ? 'bg-white text-blue-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              {/* Modern Menu List */}
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 px-1">
                  {lang === 'hi' ? 'नागरिक सेवाएं' : 'Citizen Services'}
                </p>
                <div className="space-y-1">
                  {onOpenGrievance && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenGrievance();
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] delay-75 flex items-center justify-between text-slate-800 font-semibold text-sm cursor-pointer ${
                        mobileMenuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                          <FilePlus2 className="w-4 h-4" />
                        </span>
                        <span className="truncate">{t.btnNewComplaint}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  )}

                  {onOpenTrack && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenTrack();
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] delay-100 flex items-center justify-between text-slate-800 font-semibold text-sm cursor-pointer ${
                        mobileMenuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                          <SearchCheck className="w-4 h-4" />
                        </span>
                        <span className="truncate">{t.btnTrackStatus}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  )}

                  <a
                    href="#directory"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] delay-150 flex items-center justify-between text-slate-800 font-semibold text-sm ${
                      mobileMenuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4" />
                      </span>
                      <span className="truncate">
                        {lang === 'hi' ? 'पंचायत प्रतिनिधि डायरेक्टरी' : 'Representatives Directory'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleRefresh();
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] delay-200 flex items-center justify-between text-slate-800 font-semibold text-sm cursor-pointer ${
                      mobileMenuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <RefreshCw className="w-4 h-4" />
                      </span>
                      <span className="truncate">
                        {lang === 'hi' ? 'डेटा रीफ्रेश करें' : 'Refresh Portal Data'}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openHelpModal();
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] delay-200 flex items-center justify-between text-slate-800 font-semibold text-sm cursor-pointer ${
                      mobileMenuOpen ? 'translate-x-0 opacity-100' : 'translate-x-4 opacity-0'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <HelpCircle className="w-4 h-4" />
                      </span>
                      <span className="truncate">
                        {lang === 'hi' ? 'मदद / तकनीकी सहायता' : 'Help & Support'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </div>
              </div>

            </div>

            {/* Anchored Bottom Section */}
            <div className="mt-auto p-4 bg-gradient-to-t from-slate-100/80 to-slate-50/50 border-t border-slate-200/80 space-y-3 shrink-0">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.12em] px-1">
                {lang === 'hi' ? 'प्रशासन' : 'Administration'}
              </p>

              {isAuthenticated ? (
                <div className="space-y-2">
                  <Link
                    to="/admin/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="group w-full flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] hover:from-[#1E293B] hover:to-[#0F172A] text-white font-semibold text-xs tracking-wide border border-slate-700/60 shadow-[0_4px_12px_-2px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_6px_16px_-2px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] hover:-translate-y-0.5 active:scale-[0.98] transition-[transform,box-shadow,background-color] duration-200"
                  >
                    <LayoutDashboard className="w-4 h-4 text-blue-300 group-hover:text-blue-200 transition-colors shrink-0" />
                    <span>{t.adminDashboard}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-[color,transform] duration-200 shrink-0" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-white hover:bg-rose-50 text-rose-600 border border-rose-200/90 hover:border-rose-300 font-semibold text-xs shadow-xs active:scale-[0.98] transition-colors duration-150 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>{t.logout}</span>
                  </button>
                </div>
              ) : (
                <Link
                  to="/admin/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="group w-full flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] hover:from-[#1E293B] hover:to-[#0F172A] text-white font-semibold text-xs tracking-wide border border-slate-700/60 shadow-[0_4px_12px_-2px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_6px_16px_-2px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] hover:-translate-y-0.5 active:scale-[0.98] transition-[transform,box-shadow,background-color] duration-200"
                >
                  <Lock className="w-4 h-4 text-blue-300 group-hover:text-blue-200 transition-colors shrink-0" />
                  <span>{t.adminLogin}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-[color,transform] duration-200 shrink-0" />
                </Link>
              )}

              <p className="text-[11px] text-slate-500 font-medium text-center pt-0.5 tracking-tight">
                {lang === 'hi'
                  ? 'ग्राम पंचायत सहरी • डिजिटल पंचायत पहल'
                  : 'Gram Panchayat Sahari • Digital Panchayat Initiative'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Navbar;
