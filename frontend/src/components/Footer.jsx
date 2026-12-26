import React from 'react';
import { Building2, ShieldCheck, MapPin, Phone, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';

// Important national/state emergency numbers rendered as tap-friendly call cards
const getHelplines = (isHi) => [
  {
    label: isHi ? 'पुलिस' : 'Police',
    number: '112',
    accentClass: 'text-sky-300',
  },
  {
    label: isHi ? 'एम्बुलेंस' : 'Ambulance',
    number: '108',
    accentClass: 'text-amber-300',
  },
  {
    label: isHi ? 'महिला हेल्प' : 'Women',
    number: '1090',
    accentClass: 'text-rose-300',
  },
  {
    label: isHi ? 'अग्निशमन' : 'Fire',
    number: '101',
    accentClass: 'text-orange-300',
  },
];

export default function Footer({
  onOpenGrievance,
  onOpenTracker,
  onOpenTrack,
  onOpenDirectory,
  onOpenLogin,
}) {
  const { language, lang } = useLanguage();
  const isHi = (language || lang) === 'hi';
  const navigate = useNavigate();

  const handleTrack = onOpenTracker || onOpenTrack;
  const handleDirectory =
    onOpenDirectory ||
    (() => {
      const el = document.getElementById('directory');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    });
  const handleLogin = onOpenLogin || (() => navigate('/admin/login'));

  const helplines = getHelplines(isHi);
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-gradient-to-b from-[#0F172A] to-[#0B1120] text-slate-300 font-devanagari">
      {/* Crisp top accent line matching the Charcoal Navy Navbar */}
      <div
        className="h-[2px] w-full bg-gradient-to-r from-slate-800 via-indigo-400/60 to-slate-800"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 md:py-12">
        {/* Main Responsive Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-5 md:gap-8">

          {/* Column 1: Portal Brand & Office Location */}
          <div className="sm:col-span-2 md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 text-indigo-200 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-white text-base font-bold tracking-tight truncate">
                  {isHi ? 'ग्राम पंचायत सहरी' : 'Gram Panchayat Sahari'}
                </h3>
                <p className="text-xs text-slate-400 truncate">
                  {isHi ? 'ई-शासन एवं नागरिक सेवा पोर्टल' : 'e-Governance Citizen Service Portal'}
                </p>
              </div>
            </div>

            <div className="inline-flex items-start gap-2.5 text-xs sm:text-sm text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3 py-2 md:px-3.5 md:py-2.5 max-w-sm">
              <MapPin className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
              <span className="leading-snug">
                {isHi
                  ? 'ग्राम पंचायत भवन, सहरी, राजस्थान'
                  : 'Gram Panchayat Bhawan, Sahari, Rajasthan'}
              </span>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-bold text-slate-400 tracking-[0.12em] uppercase">
              {isHi ? 'महत्वपूर्ण लिंक' : 'Quick Links'}
            </h4>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-1 md:gap-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={onOpenGrievance}
                  className="group inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-[color,transform] duration-150 shrink-0" />
                  <span>{isHi ? 'शिकायत दर्ज करें' : 'Register Complaint'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleTrack}
                  className="group inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-[color,transform] duration-150 shrink-0" />
                  <span>{isHi ? 'स्थिति जांचें' : 'Track Status'}</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleDirectory}
                  className="group inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-[color,transform] duration-150 shrink-0" />
                  <span>{isHi ? 'जनप्रतिनिधि सूची' : 'Representatives'}</span>
                </button>
              </li>
              <li className="md:pt-1">
                <button
                  type="button"
                  onClick={handleLogin}
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-indigo-300 shrink-0" />
                  <span>{isHi ? 'प्रशासन लॉगिन' : 'Admin Login'}</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Tap-to-Call Emergency Helplines */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="text-[11px] font-bold text-slate-400 tracking-[0.12em] uppercase">
              {isHi ? 'आपातकालीन नंबर' : 'Emergency Helplines'}
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              {helplines.map((item) => (
                <a
                  key={item.number}
                  href={`tel:${item.number}`}
                  className="group flex items-center justify-between gap-2 p-2.5 md:p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 transition-colors"
                >
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-400 truncate">
                      {item.label}
                    </span>
                    <span className={`block font-mono text-sm font-bold leading-tight mt-0.5 ${item.accentClass}`}>
                      {item.number}
                    </span>
                  </div>
                  <Phone className="w-3.5 h-3.5 text-slate-500 group-hover:text-white transition-colors shrink-0" />
                </a>
              ))}
            </div>
          </div>

        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-5 pt-4 md:mt-8 md:pt-5 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-xs text-slate-400">
          <p className="text-center sm:text-left">
            © {currentYear}{' '}
            {isHi
              ? 'ग्राम पंचायत सहरी। सर्वाधिकार सुरक्षित।'
              : 'Gram Panchayat Sahari. All rights reserved.'}
          </p>
          <p className="text-[11px] text-slate-500 font-medium">
            {isHi
              ? 'डिजिटल पंचायत • सत्यमेव जयते'
              : 'Digital Panchayat • Satyameva Jayate'}
          </p>
        </div>
      </div>
    </footer>
  );
}
