import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Building2,
  Users,
  CheckCircle2,
  ChevronDown,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { getDirectory } from '../api/directory';
import { useLang } from '../context/LanguageContext';

const PANCHAYAT_REPRESENTATIVES = [
  {
    id: 'sarpanch',
    roleHi: 'सरपंच (ग्राम प्रधान)',
    roleEn: 'Sarpanch (Gram Pradhan)',
    name: 'श्री लखन गुर्जर',
    nameEn: 'Shree Lakhan Gurjar',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'प्रथम नागरिक',
    badgeEn: 'Gram Pradhan',
    icon: 'ShieldCheck',
    isLeader: true,
    wardNumber: null,
  },
  {
    id: 'ward-1',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्रीमती कौशल्या देवी',
    nameEn: 'Smt. Kaushalya Devi',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 1 प्रतिनिधि',
    badgeEn: 'Ward 1 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 1,
  },
  {
    id: 'ward-2',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्री रामअवतार मीणा',
    nameEn: 'Shri Ramavtar Meena',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 2 प्रतिनिधि',
    badgeEn: 'Ward 2 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 2,
  },
  {
    id: 'ward-3',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्रीमती विमला जाट',
    nameEn: 'Smt. Vimla Jat',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 3 प्रतिनिधि',
    badgeEn: 'Ward 3 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 3,
  },
  {
    id: 'ward-4',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्री मुकेश गुर्जर',
    nameEn: 'Shri Mukesh Gurjar',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 4 प्रतिनिधि',
    badgeEn: 'Ward 4 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 4,
  },
  {
    id: 'ward-5',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्रीमती संतोष शर्मा',
    nameEn: 'Smt. Santosh Sharma',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 5 प्रतिनिधि',
    badgeEn: 'Ward 5 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 5,
  },
  {
    id: 'ward-6',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्री धर्मपाल वर्मा',
    nameEn: 'Shri Dharmpal Verma',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 6 प्रतिनिधि',
    badgeEn: 'Ward 6 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 6,
  },
  {
    id: 'ward-7',
    roleHi: 'वार्ड पंच',
    roleEn: 'Ward Member (Panch)',
    name: 'श्री सोहन लाल बैरवा',
    nameEn: 'Shri Sohan Lal Bairwa',
    deptHi: 'ग्राम पंचायत सहरी',
    deptEn: 'Gram Panchayat Sahari',
    badgeHi: 'वार्ड 7 प्रतिनिधि',
    badgeEn: 'Ward 7 Member',
    icon: 'UserCheck',
    isLeader: false,
    wardNumber: 7,
  },
];

// Clean a phone string into digits for tel: and WhatsApp links
const getCleanPhoneDigits = (rawPhone) => {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/\D/g, '');
};

const buildWhatsAppUrl = (digits) => {
  if (!digits) return '';
  const withCountryCode = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountryCode}`;
};

const VillageDirectory = () => {
  const { lang, t } = useLang();
  const isHi = lang === 'hi';
  const [representatives, setRepresentatives] = useState(PANCHAYAT_REPRESENTATIVES);
  const [isExpanded, setIsExpanded] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Fetch directory data from backend API and preserve any phone numbers returned
  useEffect(() => {
    let isMounted = true;
    const fetchDirectoryData = async () => {
      try {
        const data = await getDirectory();
        if (!isMounted) return;

        const list = Array.isArray(data) ? data : data?.contacts || data?.data || [];
        if (list && list.length > 0) {
          const sarpanchMatch = list.find((c) => c.name && c.name.includes('लखन'));
          if (sarpanchMatch) {
            const customSarpanch = {
              ...PANCHAYAT_REPRESENTATIVES[0],
              name: sarpanchMatch.name,
              nameEn: sarpanchMatch.nameEn || 'Shree Lakhan Gurjar',
              phone: sarpanchMatch.phone || PANCHAYAT_REPRESENTATIVES[0].phone,
            };

            const mergedWards = PANCHAYAT_REPRESENTATIVES.slice(1).map((wardRep) => {
              const apiMatch = list.find(
                (c) =>
                  (c.wardNumber && Number(c.wardNumber) === wardRep.wardNumber) ||
                  (c.name && c.name === wardRep.name)
              );
              if (apiMatch && apiMatch.phone) {
                return { ...wardRep, phone: apiMatch.phone };
              }
              return wardRep;
            });

            setRepresentatives([customSarpanch, ...mergedWards]);
          } else {
            setRepresentatives(PANCHAYAT_REPRESENTATIVES);
          }
        } else {
          setRepresentatives(PANCHAYAT_REPRESENTATIVES);
        }
      } catch {
        if (isMounted) {
          setRepresentatives(PANCHAYAT_REPRESENTATIVES);
        }
      }
    };

    fetchDirectoryData();
    return () => {
      isMounted = false;
    };
  }, []);

  const sarpanch = representatives.find((r) => r.isLeader || r.id === 'sarpanch') || representatives[0];
  const wardRepresentatives = representatives.filter((r) => !r.isLeader && r.id !== 'sarpanch');

  const sarpanchRoleDisplay = isHi ? (sarpanch.roleHi || sarpanch.role) : (sarpanch.roleEn || sarpanch.role);
  const sarpanchNameDisplay = isHi ? sarpanch.name : (sarpanch.nameEn || sarpanch.name);
  const sarpanchDeptDisplay = isHi ? (sarpanch.deptHi || 'ग्राम पंचायत सहरी') : (sarpanch.deptEn || 'Gram Panchayat Sahari');
  const sarpanchBadgeDisplay = isHi ? (sarpanch.badgeHi || sarpanch.badge) : (sarpanch.badgeEn || sarpanch.badge);
  const sarpanchPhoneDigits = getCleanPhoneDigits(sarpanch.phone);

  return (
    <section id="directory" className="py-8 sm:py-12 bg-slate-50 border-t border-slate-200/80">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8">

        {/* Main Charcoal Navy-Accented Directory Card */}
        <div className="bg-white border border-slate-200/90 border-t-4 border-t-[#0F172A] rounded-2xl shadow-sm overflow-hidden">

          {/* Collapsed Summary Header */}
          <div className="p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
            <div className="space-y-2 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/90 text-[#0F172A] text-[11px] font-semibold tracking-wide">
                <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{isHi ? 'पंचायत निर्देशिका' : 'Panchayat Directory'}</span>
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight leading-tight">
                {isHi ? 'ग्राम जनप्रतिनिधि' : 'Village Representatives'}
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 leading-snug">
                {isHi
                  ? 'सरपंच और सभी 7 वार्ड पंचों से सीधे जुड़ें'
                  : 'Connect with Sarpanch & Ward Panch members'}
              </p>

              {/* Compact Horizontal Meta Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="inline-flex items-center gap-1.5 bg-slate-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 font-medium whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F172A] shrink-0" />
                  <span>{isHi ? 'सरपंच: श्री लखन गुर्जर' : 'Sarpanch: Shree Lakhan Gurjar'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-slate-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 font-medium whitespace-nowrap">
                  <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{isHi ? '7 वार्ड पंच' : '7 Ward Members'}</span>
                </span>
              </div>
            </div>

            {/* Expand / Collapse Toggle Button */}
            <div className="w-full md:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-expanded={isExpanded}
                aria-controls="panchayat-directory-panel"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 bg-[#0F172A] hover:bg-[#1E293B] text-white border border-slate-700/60 font-semibold text-xs sm:text-sm px-5 py-2.5 rounded-full shadow-sm hover:-translate-y-0.5 active:scale-[0.98] transition-[transform,background-color,box-shadow] duration-200 cursor-pointer whitespace-nowrap focus:outline-none focus:ring-4 focus:ring-slate-900/20"
              >
                <Users className="w-4 h-4 text-indigo-300 shrink-0" />
                <span>
                  {isExpanded
                    ? (isHi ? 'निर्देशिका छिपाएं' : 'Hide Directory')
                    : (isHi ? 'निर्देशिका देखें' : 'View Directory')}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-300 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                    isExpanded ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Smooth Expandable Inline Directory Panel (GPU-friendly grid-rows transition) */}
          <div
            id="panchayat-directory-panel"
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
            aria-hidden={!isExpanded}
          >
            <div className="overflow-hidden">
              <div className="px-5 sm:px-6 pb-6 pt-5 border-t border-slate-200/80 bg-slate-50/60 space-y-5">

                {/* Featured Sarpanch Card (Charcoal Navy Highlight) */}
                <div className="bg-gradient-to-br from-[#0F172A] via-[#16213E] to-[#0F172A] text-white rounded-2xl p-4 sm:p-5 border border-slate-700/60 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                      <div className="shrink-0 rounded-full p-[2px] border border-indigo-300/40 bg-white/10">
                        {avatarError ? (
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-800 flex items-center justify-center ring-2 ring-white/90">
                            <ShieldCheck className="w-6 h-6 text-indigo-200" />
                          </div>
                        ) : (
                          <img
                            src="/sarpanch.png"
                            alt={sarpanchNameDisplay}
                            onError={() => setAvatarError(true)}
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover object-[center_20%] ring-2 ring-white/90 bg-slate-800"
                          />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                            {sarpanchRoleDisplay}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-white/10 border border-white/15 text-slate-200 px-2 py-0.5 rounded-full">
                            {sarpanchBadgeDisplay}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate mt-0.5">
                          {sarpanchNameDisplay}
                        </h3>
                        <p className="flex items-center gap-1.5 text-xs text-slate-300 mt-0.5 truncate">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{sarpanchDeptDisplay}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 px-2.5 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>{t.dirElected}</span>
                      </span>

                      {sarpanchPhoneDigits && (
                        <>
                          <a
                            href={`tel:${sarpanchPhoneDigits}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-[#0F172A] hover:bg-indigo-50 text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                            <span>{isHi ? 'कॉल करें' : 'Call'}</span>
                          </a>
                          <a
                            href={buildWhatsAppUrl(sarpanchPhoneDigits)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>WhatsApp</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ward 1–7 Panch Responsive Grid */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3 px-0.5">
                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#0F172A] shrink-0" />
                      <span>{isHi ? 'वार्ड पंच (वार्ड 1–7)' : 'Ward Panch Members'}</span>
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-600 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                      {isHi ? 'वार्ड 1 से 7' : 'Wards 1–7'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    {wardRepresentatives.map((rep, idx) => {
                      const nameDisplay = isHi ? rep.name : (rep.nameEn || rep.name);
                      const wardNum = rep.wardNumber || idx + 1;
                      const deptDisplay = isHi ? (rep.deptHi || 'ग्राम पंचायत सहरी') : (rep.deptEn || 'Gram Panchayat Sahari');
                      const phoneDigits = getCleanPhoneDigits(rep.phone);

                      return (
                        <div
                          key={rep.id || idx}
                          className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-2xs hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300 transition-[transform,box-shadow,border-color] duration-200 flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
                                W{wardNum}
                              </div>
                              <div className="min-w-0">
                                <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                                  {isHi ? `वार्ड ${wardNum} पंच` : `Ward ${wardNum}`}
                                </span>
                                <p className="text-sm font-bold text-slate-900 truncate mt-1">
                                  {nameDisplay}
                                </p>
                              </div>
                            </div>

                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 shrink-0">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>{t.dirElected}</span>
                            </span>
                          </div>

                          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{deptDisplay}</span>
                            </span>

                            {phoneDigits && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={`tel:${phoneDigits}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-[#0F172A] text-slate-700 hover:text-white text-[11px] font-semibold transition-colors"
                                  aria-label={`${isHi ? 'कॉल करें' : 'Call'} ${nameDisplay}`}
                                >
                                  <Phone className="w-3 h-3 shrink-0" />
                                  <span>{isHi ? 'कॉल' : 'Call'}</span>
                                </a>
                                <a
                                  href={buildWhatsAppUrl(phoneDigits)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 transition-colors"
                                  aria-label={`WhatsApp ${nameDisplay}`}
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export default VillageDirectory;