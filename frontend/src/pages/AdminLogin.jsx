import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Loader2,
  KeyRound,
  AlertTriangle,
  Check,
  ClipboardCheck,
  Megaphone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { setPersistence, browserSessionPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LanguageContext';
import { login as adminLoginApi } from '../api/admin';

// Minimal official Ashoka Chakra mark (reusable for emblem fallback & mobile header)
const CivicEmblem = ({ className = 'w-6 h-6 text-[#0F172A]' }) => (
  <svg
    viewBox="0 0 100 100"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <circle cx="50" cy="50" r="45" stroke="currentColor" strokeWidth="4" />
    <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="50" cy="50" r="9" stroke="currentColor" strokeWidth="3.5" fill="currentColor" />
    {Array.from({ length: 24 }).map((_, i) => (
      <line
        key={i}
        x1="50"
        y1="50"
        x2={50 + 39 * Math.cos((i * 15 * Math.PI) / 180)}
        y2={50 + 39 * Math.sin((i * 15 * Math.PI) / 180)}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    ))}
  </svg>
);

const AdminLogin = () => {
  const [step, setStep] = useState(1); // 1 = Credentials, 2 = 6-digit Security PIN
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const { login } = useAuth();
  const { lang, toggleLang } = useLang();
  const isHi = lang === 'hi';
  const navigate = useNavigate();

  // Step 1: Validate Username & Password with backend
  const handleStep1Submit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setErrorMsg(
        isHi
          ? 'कृपया उपयोगकर्ता नाम (Username) और पासवर्ड दोनों भरें'
          : 'Please enter both Username and Password'
      );
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      // Enforce session-only persistence in Firebase Auth explicitly awaited
      await setPersistence(auth, browserSessionPersistence).catch((fbErr) => {
        console.warn('Firebase setPersistence notice:', fbErr?.message);
      });

      // Send credentials to backend to verify step 1
      const res = await adminLoginApi({
        username: username.trim(),
        password: password.trim(),
      });

      // If backend signals that PIN is required (or 2FA step)
      if (res?.requirePin || res?.success) {
        setStep(2);
        setErrorMsg('');
      }
    } catch (err) {
      if (err?.response?.status === 429) {
        setIsLocked(true);
      }
      const errorText =
        err?.response?.data?.message ||
        err?.message ||
        (isHi
          ? 'गलत उपयोगकर्ता नाम या पासवर्ड! कृपया पुनः प्रयास करें।'
          : 'Invalid credentials. Please try again.');
      setErrorMsg(errorText);
      toast.error(errorText);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Validate 6-digit Security PIN and complete login
  const handleStep2Submit = async (e) => {
    e.preventDefault();
    const cleanPin = pin.trim();

    if (!cleanPin || cleanPin.length !== 6 || !/^\d{6}$/.test(cleanPin)) {
      const msg = isHi
        ? 'कृपया वैध 6-अंकीय सुरक्षा पिन दर्ज करें'
        : 'Please enter a valid 6-digit Security PIN';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      // Enforce session-only persistence in Firebase Auth explicitly awaited BEFORE any sign-in
      await setPersistence(auth, browserSessionPersistence).catch((fbErr) => {
        console.warn('Firebase setPersistence notice:', fbErr?.message);
      });

      // If email/password login is also used with Firebase Auth:
      if (username.trim().includes('@')) {
        try {
          await signInWithEmailAndPassword(auth, username.trim(), password.trim());
        } catch (fbErr) {
          console.warn('Firebase Auth email sign-in notice:', fbErr?.message);
        }
      }

      // Step 2: Send username, password, and pin together
      const response = await adminLoginApi({
        username: username.trim(),
        password: password.trim(),
        pin: cleanPin,
      });

      const authToken = response?.token || response?.data?.token;
      if (!authToken) {
        throw new Error(
          isHi
            ? 'सर्वर से टोकन प्राप्त नहीं हुआ। कृपया दोबारा प्रयास करें।'
            : 'Did not receive authentication token from server.'
        );
      }

      // Store JWT in safe storage with short expiration
      const expiresInSeconds = response?.expiresIn || 28800; // 8 hours default
      login(authToken, expiresInSeconds);

      toast.success(
        isHi
          ? 'सुरक्षा पिन सत्यापित! प्रशासन पोर्टल में आपका स्वागत है।'
          : 'Security PIN verified! Welcome to the Administration Portal.'
      );
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      if (err?.response?.status === 429) {
        setIsLocked(true);
      }
      const errorText =
        err?.response?.data?.message ||
        err?.message ||
        (isHi
          ? 'अमान्य सुरक्षा पिन! कृपया सही पिन दर्ज करें।'
          : 'Invalid Security PIN. Please try again.');
      setErrorMsg(errorText);
      toast.error(errorText);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-devanagari antialiased grid grid-cols-1 lg:grid-cols-12">

      {/* Left Institutional Brand Panel (Desktop: >= lg) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between p-10 xl:p-12 bg-[#0F172A] text-white relative overflow-hidden border-r border-slate-800">
        {/* Subtle architectural dot grid texture (pure CSS, zero blur filters) */}
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
          aria-hidden="true"
        />

        {/* Top Navigation Back Link */}
        <div className="relative z-10">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition-colors group"
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
            <span>{isHi ? 'नागरिक पोर्टल पर लौटें' : 'Back to Citizen Portal'}</span>
          </Link>
        </div>

        {/* Center Identity & Capabilities */}
        <div className="relative z-10 my-auto py-10 max-w-md space-y-8">
          <div className="flex items-center gap-4">
            <div className="shrink-0 rounded-full p-[3px] border border-slate-700 bg-slate-800/80">
              {avatarError ? (
                <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center ring-2 ring-white/90">
                  <CivicEmblem className="w-9 h-9 text-indigo-200" />
                </div>
              ) : (
                <img
                  src="/sarpanch.png"
                  alt={isHi ? 'श्री लखन गुर्जर (सरपंच)' : 'Shree Lakhan Gurjar (Sarpanch)'}
                  onError={() => setAvatarError(true)}
                  className="w-16 h-16 rounded-full object-cover object-[center_20%] ring-2 ring-white/90 bg-slate-800"
                />
              )}
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-300 mb-1">
                {isHi ? 'अधिकृत प्रशासन पोर्टल' : 'Official Administration'}
              </span>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-tight">
                {isHi ? 'ग्राम पंचायत सहरी' : 'Gram Panchayat Sahari'}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {isHi ? 'श्री लखन गुर्जर (सरपंच)' : 'Shree Lakhan Gurjar (Sarpanch)'}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-7 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-indigo-300" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {isHi ? 'दो-स्तरीय सुरक्षा सत्यापन' : 'Two-step PIN protection'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  {isHi
                    ? 'अधिकृत लॉगिन के लिए पासवर्ड और 6-अंकीय सुरक्षा पिन दोनों आवश्यक हैं।'
                    : 'Protected with password and 6-digit master security PIN verification.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {isHi ? 'शिकायत निस्तारण प्रबंधन' : 'Grievance management'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  {isHi
                    ? 'वार्ड 1–7 की शिकायतों की समीक्षा, GPS सत्यापन और स्थिति अपडेट करें।'
                    : 'Review Ward 1–7 complaints, verify GPS flags, and update statuses.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/80 flex items-center justify-center shrink-0">
                <Megaphone className="w-4 h-4 text-sky-300" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {isHi ? 'सार्वजनिक सूचना बोर्ड' : 'Public notice board'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  {isHi
                    ? 'ग्रामवासियों के लिए द्विभाषी सूचनाएं और आवश्यक घोषणाएं प्रकाशित करें।'
                    : 'Publish official bilingual announcements directly to the home page.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Footnote */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-5">
          <span>
            {isHi ? 'ग्राम पंचायत सहरी, राजस्थान' : 'Gram Panchayat Sahari, Rajasthan'}
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            e-Governance
          </span>
        </div>
      </aside>

      {/* Right Focused Sign-In Area */}
      <main className="lg:col-span-7 flex flex-col min-h-screen">
        {/* Compact Top Bar: Back (mobile only) + Language Switcher */}
        <div className="w-full max-w-2xl mx-auto flex items-center justify-between lg:justify-end px-4 sm:px-8 pt-5 pb-2">
          <Link
            to="/"
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{isHi ? 'मुख्य पृष्ठ' : 'Back to Home'}</span>
          </Link>

          <div
            className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white border border-slate-200/90 shadow-2xs"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => { if (lang !== 'hi') toggleLang(); }}
              className={`px-3 py-1 rounded-full text-xs transition-colors duration-150 cursor-pointer ${
                isHi
                  ? 'bg-[#0F172A] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900 font-medium'
              }`}
              aria-pressed={isHi}
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => { if (lang !== 'en') toggleLang(); }}
              className={`px-3 py-1 rounded-full text-xs transition-colors duration-150 cursor-pointer ${
                !isHi
                  ? 'bg-[#0F172A] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900 font-medium'
              }`}
              aria-pressed={!isHi}
            >
              EN
            </button>
          </div>
        </div>

        {/* Centered Form Wrapper */}
        <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-6 sm:py-10">
          <div className="w-full max-w-[420px]">

            {/* Mobile Identity Block (hidden on desktop where brand panel is shown) */}
            <div className="lg:hidden flex flex-col items-center text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-[#0F172A] text-white flex items-center justify-center shadow-sm mb-3">
                <CivicEmblem className="w-7 h-7 text-indigo-200" />
              </div>
              <h2 className="text-lg font-bold text-[#0F172A] tracking-tight">
                {isHi ? 'ग्राम पंचायत सहरी' : 'Gram Panchayat Sahari'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isHi ? 'अधिकृत प्रशासनिक नियंत्रण पोर्टल' : 'Official Administrative Control Portal'}
              </p>
            </div>

            {/* Clean Auth Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-8">

              {/* Stepper Header */}
              <div className="flex items-center gap-3 mb-6 pb-5 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                      step === 1
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {step === 1 ? '1' : <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </span>
                  <span
                    className={`text-xs font-semibold truncate ${
                      step === 1 ? 'text-[#0F172A]' : 'text-emerald-700'
                    }`}
                  >
                    {isHi ? 'क्रेडेंशियल्स' : 'Credentials'}
                  </span>
                </div>

                <span
                  className={`flex-1 h-px transition-colors ${
                    step === 2 ? 'bg-emerald-500' : 'bg-slate-200'
                  }`}
                  aria-hidden="true"
                />

                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                      step === 2
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    2
                  </span>
                  <span
                    className={`text-xs font-semibold truncate ${
                      step === 2 ? 'text-[#0F172A]' : 'text-slate-400'
                    }`}
                  >
                    {isHi ? 'सुरक्षा पिन' : 'Security PIN'}
                  </span>
                </div>
              </div>

              {/* Card Title */}
              <div className="mb-5">
                <h1 className="text-xl sm:text-[22px] font-bold text-[#0F172A] tracking-tight">
                  {step === 1
                    ? (isHi ? 'प्रशासन लॉगिन' : 'Administrator Sign In')
                    : (isHi ? 'सुरक्षा पिन सत्यापन' : 'Enter Security PIN')}
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-1 leading-relaxed">
                  {step === 1
                    ? (isHi
                        ? 'आगे बढ़ने के लिए अपना अधिकृत यूज़रनेम और पासवर्ड दर्ज करें।'
                        : 'Sign in with your authorized username and password.')
                    : (isHi
                        ? 'प्रशासन डैशबोर्ड खोलने के लिए 6-अंकीय मास्टर पिन दर्ज करें।'
                        : 'Complete two-step verification with your 6-digit PIN.')}
                </p>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div className="mb-5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-[13px] font-medium flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span className="leading-snug">{errorMsg}</span>
                </div>
              )}

              {step === 1 ? (
                /* STEP 1: Username & Password */
                <form onSubmit={handleStep1Submit} className="space-y-4" noValidate>
                  {/* Username Field */}
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-[13px] font-semibold text-slate-800 mb-1.5"
                    >
                      {isHi ? 'यूज़रनेम / यूज़र आईडी' : 'Username'}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        id="admin-username"
                        type="text"
                        required
                        autoFocus
                        autoComplete="username"
                        disabled={isLocked}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={isHi ? 'उदा. sarpanch_sahari' : 'e.g. sarpanch_sahari'}
                        className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A] transition-[border-color,box-shadow] duration-150 disabled:bg-slate-100 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="admin-password"
                        className="block text-[13px] font-semibold text-slate-800"
                      >
                        {isHi ? 'पासवर्ड' : 'Password'}
                      </label>
                      <Link
                        to="/admin/forgot-password"
                        className="text-xs font-medium text-slate-600 hover:text-[#0F172A] hover:underline underline-offset-2 transition-colors"
                      >
                        {isHi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                      </Link>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        disabled={isLocked}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] pl-10 pr-11 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A] transition-[border-color,box-shadow] duration-150 disabled:bg-slate-100 disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 focus:outline-none cursor-pointer transition-colors"
                        aria-label={showPassword ? 'पासवर्ड छिपाएं' : 'पासवर्ड देखें'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Continue to Step 2 Button */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || isLocked}
                      className="group w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold text-sm tracking-wide border border-slate-800 shadow-[0_4px_12px_-2px_rgba(15,23,42,0.32),inset_0_1px_0_rgba(255,255,255,0.1)] hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 transition-[transform,background-color,box-shadow] duration-200 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-indigo-300 shrink-0" />
                          <span>{isHi ? 'सत्यापित कर रहे हैं...' : 'Validating credentials...'}</span>
                        </>
                      ) : (
                        <>
                          <span>{isHi ? 'आगे बढ़ें (सुरक्षा पिन)' : 'Continue to Security PIN'}</span>
                          <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-white transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                /* STEP 2: 6-Digit Security PIN (2FA) */
                <form onSubmit={handleStep2Submit} className="space-y-4" noValidate>
                  {/* Account summary banner */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/90 rounded-xl flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 min-w-0">
                      <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate font-mono">{username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setErrorMsg('');
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-[#0F172A] hover:underline underline-offset-2 shrink-0 cursor-pointer"
                    >
                      {isHi ? 'बदलें' : 'Change'}
                    </button>
                  </div>

                  {/* PIN Field */}
                  <div>
                    <label
                      htmlFor="admin-pin"
                      className="block text-[13px] font-semibold text-slate-800 mb-1.5"
                    >
                      {isHi ? '6-अंकीय सुरक्षा पिन' : '6-digit Security PIN'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        id="admin-pin"
                        type={showPin ? 'text' : 'password'}
                        required
                        autoFocus
                        maxLength={6}
                        pattern="[0-9]*"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        disabled={isLocked}
                        value={pin}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setPin(val);
                        }}
                        placeholder="••••••"
                        className="w-full min-h-[50px] pl-10 pr-11 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A] text-center tracking-[0.45em] text-lg font-bold font-mono transition-[border-color,box-shadow] duration-150 disabled:bg-slate-100 disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin(!showPin)}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 focus:outline-none cursor-pointer transition-colors"
                        aria-label={showPin ? 'पिन छिपाएं' : 'पिन देखें'}
                      >
                        {showPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-2 space-y-2.5">
                    <button
                      type="submit"
                      disabled={loading || pin.length !== 6 || isLocked}
                      className="group w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold text-sm tracking-wide border border-slate-800 shadow-[0_4px_12px_-2px_rgba(15,23,42,0.32),inset_0_1px_0_rgba(255,255,255,0.1)] hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 transition-[transform,background-color,box-shadow] duration-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-slate-900/20 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-indigo-300 shrink-0" />
                          <span>{isHi ? 'सत्यापित कर रहे हैं...' : 'Verifying PIN...'}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>{isHi ? 'सुरक्षित लॉगिन करें' : 'Verify & Sign In'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setErrorMsg('');
                      }}
                      className="w-full py-2 text-xs font-medium text-slate-500 hover:text-[#0F172A] transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isHi ? 'वापस जाएं' : 'Back to credentials'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Security notice */}
              <div className="mt-6 pt-4 border-t border-slate-100 text-center">
                <p className="text-[11px] sm:text-xs text-slate-500 flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {isHi
                      ? 'केवल अधिकृत ग्राम पंचायत अधिकारियों के लिए।'
                      : 'Authorized access for Gram Panchayat officials only.'}
                  </span>
                </p>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
};

export default AdminLogin;
