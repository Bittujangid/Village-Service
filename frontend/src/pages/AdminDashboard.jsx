import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Home,
  LogOut,
  SlidersHorizontal,
  RefreshCw,
  Phone,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  PlusCircle,
  Trash2,
  AlertCircle,
  CheckCircle2,
  FileText,
  Clock,
  SearchCheck,
  CalendarClock,
  Forward,
  Activity,
  Flame,
  Building,
  TrendingUp,
  Download,
  Eye,
  X as XIcon,
  XCircle,
  ImageOff,
  MapPin,
  Flag,
  MessageCircle,
  ShieldCheck,
  AlertTriangle,
  ThumbsUp,
  ArrowUpDown,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LanguageContext';
import { getStats, getComplaints, updateStatus, getWardInsights } from '../api/admin';
import { getNotices, createNotice, deleteNotice } from '../api/notices';
import { enrichNotice } from '../components/NoticeBoard';
import StatusBadge from '../components/ui/StatusBadge';
import WardHeatmap from '../components/admin/WardHeatmap';
import {
  STATUS_KEYS,
  normalizeStatusKey,
  getStatusOptionsForComplaint,
  getAdminFilterChips,
  computeStatsFromList,
} from '../utils/complaintStatus';

// Lazy-load heavy chart & PDF export chunks so the dashboard shell renders instantly
const WardCharts = lazy(() => import('../components/admin/WardCharts'));
const ExportReportButton = lazy(() => import('../components/admin/ExportReportButton'));

// WhatsApp support number (India country code 91) for admin-only bug reports
const SUPPORT_WHATSAPP_NUMBER = '918955559539';

const INITIAL_STATS = {
  total: 0,
  pending: 0,
  under_review: 0,
  scheduled: 0,
  forwarded: 0,
  inProgress: 0,
  resolved: 0,
  rejected: 0,
};

const NOTICE_CATEGORIES = [
  { id: 'सामान्य सूचना', hi: 'सामान्य सूचना', en: 'General Notice' },
  { id: 'पेयजल व जल आपूर्ति', hi: 'पेयजल व जल आपूर्ति', en: 'Water Supply' },
  { id: 'स्वच्छता अभियान', hi: 'स्वच्छता अभियान', en: 'Sanitation & Cleanliness' },
  { id: 'विद्युत आपूर्ति', hi: 'विद्युत आपूर्ति', en: 'Electricity Supply' },
  { id: 'सड़क व निर्माण', hi: 'सड़क व निर्माण', en: 'Road & Construction' },
  { id: 'कृषि व योजनाएं', hi: 'कृषि व योजनाएं', en: 'Agriculture & Schemes' },
  { id: 'खेलकूद व युवा कल्याण', hi: 'खेलकूद व युवा कल्याण', en: 'Sports & Youth' },
];

// Clean declarative configuration for the clickable complaint KPI filter cards
const getStatCards = (stats, isHi) => [
  {
    key: 'total',
    statusValue: '',
    label: isHi ? 'कुल शिकायतें' : 'Total',
    value: stats.total ?? 0,
    Icon: FileText,
    iconClass: 'text-slate-600 bg-slate-100',
    valueClass: 'text-[#0F172A]',
    activeClass: 'border-[#0F172A] ring-2 ring-slate-900/10 bg-white',
    title: isHi ? 'सभी शिकायतें देखें' : 'View all complaints',
  },
  {
    key: 'pending',
    statusValue: STATUS_KEYS.PENDING,
    label: isHi ? 'लंबित' : 'Pending Review',
    value: stats.pending ?? 0,
    Icon: Clock,
    iconClass: 'text-slate-600 bg-slate-100',
    valueClass: 'text-slate-700',
    activeClass: 'border-slate-400 ring-2 ring-slate-400/25 bg-slate-50',
    title: isHi ? 'लंबित शिकायतें फ़िल्टर करें' : 'Filter by Pending Review',
  },
  {
    key: 'under_review',
    statusValue: STATUS_KEYS.UNDER_REVIEW,
    label: isHi ? 'जांच में' : 'Under Review',
    value: stats.under_review ?? 0,
    Icon: SearchCheck,
    iconClass: 'text-sky-700 bg-sky-50',
    valueClass: 'text-sky-700',
    activeClass: 'border-sky-400 ring-2 ring-sky-400/25 bg-sky-50/40',
    title: isHi ? 'जांच में शिकायतें फ़िल्टर करें' : 'Filter by Under Review',
  },
  {
    key: 'scheduled',
    statusValue: STATUS_KEYS.SCHEDULED,
    label: isHi ? 'योजना में' : 'Scheduled',
    value: stats.scheduled ?? 0,
    Icon: CalendarClock,
    iconClass: 'text-amber-700 bg-amber-50',
    valueClass: 'text-amber-700',
    activeClass: 'border-amber-400 ring-2 ring-amber-400/25 bg-amber-50/40',
    title: isHi ? 'योजना में शामिल शिकायतें फ़िल्टर करें' : 'Filter by Scheduled / In Queue',
  },
  {
    key: 'forwarded',
    statusValue: STATUS_KEYS.FORWARDED,
    label: isHi ? 'विभाग को भेजा' : 'Forwarded',
    value: stats.forwarded ?? 0,
    Icon: Forward,
    iconClass: 'text-indigo-700 bg-indigo-50',
    valueClass: 'text-indigo-700',
    activeClass: 'border-indigo-400 ring-2 ring-indigo-400/25 bg-indigo-50/40',
    title: isHi ? 'विभाग को भेजी गई शिकायतें फ़िल्टर करें' : 'Filter by Forwarded to Department',
  },
  {
    key: 'resolved',
    statusValue: STATUS_KEYS.RESOLVED,
    label: isHi ? 'समाधान हो गया' : 'Resolved',
    value: stats.resolved ?? 0,
    Icon: CheckCircle2,
    iconClass: 'text-emerald-700 bg-emerald-50',
    valueClass: 'text-emerald-700',
    activeClass: 'border-emerald-400 ring-2 ring-emerald-400/25 bg-emerald-50/40',
    title: isHi ? 'समाधान हुई शिकायतें फ़िल्टर करें' : 'Filter by Resolved',
  },
];

// Normalize category names strictly to the active display language
const getCategoryDisplay = (cat, lang) => {
  if (!cat) return lang === 'hi' ? 'सामान्य' : 'General';
  const match = NOTICE_CATEGORIES.find((c) => c.id === cat || c.hi === cat || c.en === cat);
  if (match) return lang === 'hi' ? match.hi : match.en;

  const lower = String(cat).toLowerCase();
  if (cat.includes('खेल') || lower.includes('sport') || lower.includes('cricket')) {
    return lang === 'hi' ? 'खेलकूद व युवा' : 'Sports & Youth';
  }
  if (cat.includes('पानी') || lower.includes('water')) {
    return lang === 'hi' ? 'पानी / हैंडपंप' : 'Water / Handpump';
  }
  if (cat.includes('बिजली') || lower.includes('electric')) {
    return lang === 'hi' ? 'बिजली / स्ट्रीट लाइट' : 'Electricity & Lights';
  }
  if (cat.includes('सड़क') || lower.includes('road')) {
    return lang === 'hi' ? 'सड़क / नाली' : 'Road & Drainage';
  }
  if (cat.includes('सफाई') || lower.includes('sanitat')) {
    return lang === 'hi' ? 'सफाई व्यवस्था' : 'Sanitation & Waste';
  }
  if (cat.includes('अन्य') || lower.includes('other')) {
    return lang === 'hi' ? 'अन्य समस्या' : 'Other Complaint';
  }
  return cat;
};

// Format ISO dates consistently in the active language
const formatDashboardDate = (dateString, isHi) => {
  if (!dateString) return isHi ? 'उपलब्ध नहीं' : 'N/A';
  try {
    return new Date(dateString).toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
};

// Compute fallback summary counts directly from the complaints array if stats API fails
const calculateStatsFromComplaints = computeStatsFromList;

// Displays server-calculated village geofence status and optional Google Maps link
const LocationBadge = ({ location, isHi, compact = false }) => {
  const status = location?.status || 'unavailable';
  const hasCoords =
    typeof location?.latitude === 'number' &&
    typeof location?.longitude === 'number';
  const hasDistance = typeof location?.distanceKm === 'number';
  const distanceLabel = hasDistance ? location.distanceKm.toFixed(1) : '—';
  const mapUrl = hasCoords
    ? `https://www.google.com/maps?q=${location.latitude},${location.longitude}`
    : null;

  let badgeElement;

  if (status === 'outside') {
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-2xl sm:rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 max-w-full whitespace-normal sm:whitespace-nowrap text-left leading-tight">
        <Flag className="w-3 h-3 text-rose-600 shrink-0" />
        <span className="min-w-0 break-words">
          {isHi
            ? `गांव से बाहर (${distanceLabel} किमी)`
            : `Outside Village (${distanceLabel} km)`}
        </span>
      </span>
    );
  } else if (status === 'verified') {
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-2xl sm:rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 max-w-full whitespace-normal sm:whitespace-nowrap text-left leading-tight">
        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
        <span className="min-w-0 break-words">
          {isHi
            ? `गांव के अंदर (${distanceLabel} किमी)`
            : `Inside Village (${distanceLabel} km)`}
        </span>
      </span>
    );
  } else {
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-2xl sm:rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 max-w-full whitespace-normal sm:whitespace-nowrap text-left leading-tight">
        <span className="min-w-0 break-words">
          {isHi ? 'लोकेशन उपलब्ध नहीं' : 'Location Not Shared'}
        </span>
      </span>
    );
  }

  if (compact) {
    return badgeElement;
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {badgeElement}
      {mapUrl && (
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900 hover:underline whitespace-nowrap"
        >
          <MapPin className="w-3 h-3 shrink-0" />
          <span>{isHi ? 'मैप पर देखें' : 'View on Map'}</span>
          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
        </a>
      )}
    </div>
  );
};

// Displays citizen "+1 Support" count with a highlight badge for high-support issues (>= 5)
const SupportBadge = ({ supportCount, isHi, showLabel = false }) => {
  const count = Math.max(1, Number(supportCount) || 1);
  const isHighPriority = count >= 5;

  if (isHighPriority) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 whitespace-nowrap"
        title={isHi ? `${count} समर्थन • उच्च प्राथमिकता` : `${count} supporters • High Priority`}
      >
        <Flame className="w-3 h-3 text-amber-600 shrink-0" />
        <span className="tabular-nums">{count}</span>
        {showLabel && (
          <span>{isHi ? 'उच्च प्राथमिकता' : 'High Priority'}</span>
        )}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap"
      title={isHi ? `${count} लोगों का समर्थन` : `${count} ${count === 1 ? 'supporter' : 'supporters'}`}
    >
      <ThumbsUp className="w-3 h-3 text-slate-500 shrink-0" />
      <span className="tabular-nums">{count}</span>
      {showLabel && (
        <span>{isHi ? 'समर्थन' : (count === 1 ? 'supporter' : 'supporters')}</span>
      )}
    </span>
  );
};

// Mobile card list showing compact summary rows; clicking opens the full detail drawer
const ComplaintMobileList = ({ complaints, isHi, onSelectComplaint }) => (
  <div className="md:hidden p-2.5 sm:p-3.5 bg-slate-50/70">
    <div className="w-full max-w-md mx-auto space-y-3">
      {complaints.map((item) => {
        const id = item._id || item.id;
        const citizenName = item.citizenName || item.name || (isHi ? 'गोपनीय' : 'Confidential');
        const wardText = isHi
          ? `वार्ड ${item.wardNumber ?? item.ward ?? '—'}`
          : `Ward ${item.wardNumber ?? item.ward ?? '—'}`;

        return (
          <div
            key={id}
            role="button"
            tabIndex={0}
            onClick={() => onSelectComplaint(id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectComplaint(id);
              }
            }}
            className="bg-white rounded-xl border border-slate-200/90 shadow-2xs transition-transform duration-150 active:scale-[0.99] cursor-pointer hover:border-slate-300"
          >
            {/* Card header: Tracking ID + Support Count + Date */}
            <div className="px-3 py-2 rounded-t-xl border-b border-slate-100 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 bg-slate-50/60">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-xs font-bold text-[#0F172A] truncate">
                  #{item.trackingId || id}
                </span>
                <SupportBadge supportCount={item.supportCount} isHi={isHi} />
              </div>
              <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                {formatDashboardDate(item.createdAt, isHi)}
              </span>
            </div>

            {/* Labeled key-value rows (compact left column so pills never clip on mobile) */}
            <div className="px-3 py-2.5 space-y-2 text-xs">
              <div className="grid grid-cols-[66px_1fr] items-center gap-2.5">
                <span className="text-slate-500 font-medium">{isHi ? 'नाम' : 'Name'}</span>
                <span className="min-w-0 text-sm font-semibold text-slate-900 break-words text-left leading-snug">
                  {citizenName}
                </span>
              </div>

              <div className="grid grid-cols-[66px_1fr] items-center gap-2.5">
                <span className="text-slate-500 font-medium">{isHi ? 'वार्ड' : 'Ward'}</span>
                <span className="justify-self-start inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200/80 whitespace-nowrap">
                  {wardText}
                </span>
              </div>

              <div className="grid grid-cols-[66px_1fr] items-start gap-2.5">
                <span className="text-slate-500 font-medium pt-0.5">{isHi ? 'स्थिति' : 'Status'}</span>
                <div className="justify-self-start min-w-0 max-w-full">
                  <StatusBadge status={item.status} />
                </div>
              </div>

              <div className="grid grid-cols-[66px_1fr] items-start gap-2.5">
                <span className="text-slate-500 font-medium pt-0.5">{isHi ? 'लोकेशन' : 'Location'}</span>
                <div className="justify-self-start min-w-0 max-w-full">
                  <LocationBadge location={item.location} isHi={isHi} compact />
                </div>
              </div>
            </div>

            {/* Bottom action strip */}
            <div className="px-3 py-2.5 rounded-b-xl bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
              <span>{isHi ? 'विवरण व कार्रवाई देखें' : 'View Details'}</span>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

// Desktop table merged into 7 compact stacked columns with a sticky right Actions column
const ComplaintDesktopTable = ({
  complaints,
  editState,
  lang,
  isHi,
  onStatusChange,
  onRemarksChange,
  onSaveStatus,
  onViewImage,
}) => (
  <div className="hidden md:block overflow-x-auto">
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'आईडी व दिनांक' : 'Tracking ID & Date'}</th>
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'नागरिक व फोन' : 'Citizen & Phone'}</th>
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'वार्ड व लोकेशन' : 'Ward & Location'}</th>
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'श्रेणी व समर्थन' : 'Category & Support'}</th>
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'फोटो' : 'Photo'}</th>
          <th className="py-2.5 px-3 whitespace-nowrap">{isHi ? 'स्थिति' : 'Status'}</th>
          <th className="sticky right-0 z-10 bg-slate-50 border-l border-slate-200/80 py-2.5 px-3 w-[215px] whitespace-nowrap">
            {isHi ? 'कार्रवाई एवं टिप्पणी' : 'Actions'}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 text-xs">
        {complaints.map((item) => {
          const id = item._id || item.id;
          const itemEdit = editState[id] || {};
          const selectedStatus = normalizeStatusKey(
            itemEdit.status !== undefined ? itemEdit.status : item.status
          );
          const statusOptions = getStatusOptionsForComplaint(item.status, isHi);
          const currentRemarks =
            itemEdit.adminRemarks !== undefined ? itemEdit.adminRemarks : (item.adminRemarks || '');
          const isSaving = itemEdit.saving;
          const photoUrl = item.imageUrl || item.image || item.photoUrl || item.attachment;

          return (
            <tr key={id} className="group hover:bg-slate-50/80 transition-colors align-top">
              {/* 1. Tracking ID & Date */}
              <td className="py-2.5 px-3 whitespace-nowrap">
                <div className="font-mono text-xs font-bold text-[#0F172A]">
                  #{item.trackingId || id}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatDashboardDate(item.createdAt, isHi)}
                </div>
              </td>

              {/* 2. Citizen & Phone */}
              <td className="py-2.5 px-3">
                <div className="font-semibold text-slate-900 leading-snug">
                  {item.citizenName || item.name || (isHi ? 'गोपनीय' : 'Confidential')}
                </div>
                <a
                  href={`tel:${item.phone}`}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900 font-mono font-medium hover:underline whitespace-nowrap"
                >
                  <Phone className="w-3 h-3 shrink-0" />
                  <span>{item.phone}</span>
                </a>
              </td>

              {/* 3. Ward & Location */}
              <td className="py-2.5 px-3">
                <div className="flex flex-col items-start gap-1">
                  <span className="inline-flex items-center p-[3px] justify-center whitespace-nowrap rounded-md text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200/70">
                    {isHi ? `वार्ड ${item.wardNumber ?? item.ward ?? 'अस्पष्ट'}` : `Ward ${item.wardNumber ?? item.ward ?? 'N/A'}`}
                  </span>
                  <LocationBadge location={item.location} isHi={isHi} />
                </div>
              </td>

              {/* 4. Category & Support */}
              <td className="py-2.5 px-3">
                <div className="text-xs font-medium text-slate-800 leading-snug">
                  {getCategoryDisplay(item.category, lang)}
                </div>
                <div className="mt-1">
                  <SupportBadge supportCount={item.supportCount} isHi={isHi} />
                </div>
              </td>

              {/* 5. Photo */}
              <td className="py-2.5 px-3 whitespace-nowrap">
                {photoUrl ? (
                  <button
                    type="button"
                    onClick={() => onViewImage(photoUrl)}
                    className="inline-flex flex-col items-center gap-1 group/photo cursor-pointer"
                    title={isHi ? 'फोटो देखें' : 'View Photo'}
                  >
                    <img
                      src={photoUrl}
                      alt={isHi ? 'शिकायत फोटो' : 'Complaint Photo'}
                      className="w-9 h-9 object-cover rounded-lg border border-slate-200 group-hover/photo:scale-105 transition-transform duration-150"
                    />
                    <span className="text-[10px] font-semibold text-indigo-700 group-hover/photo:text-indigo-900 group-hover:underline">
                      {isHi ? 'देखें' : 'View'}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <ImageOff className="w-3.5 h-3.5 shrink-0" />
                    <span>{isHi ? 'नहीं' : 'N/A'}</span>
                  </span>
                )}
              </td>

              {/* 6. Status */}
              <td className="py-2.5 px-3 whitespace-nowrap">
                <StatusBadge status={item.status} />
              </td>

              {/* 7. Sticky Right Actions Column */}
              <td className="sticky right-0 z-10 bg-white group-hover:bg-slate-50 border-l border-slate-200/80 py-2.5 px-3 w-[215px]">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedStatus}
                      onChange={(e) => onStatusChange(id, e.target.value)}
                      className="min-h-[34px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-[#0F172A] flex-1 min-w-0 max-w-[132px]"
                    >
                      {statusOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onSaveStatus(item)}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-semibold text-xs transition-colors focus:outline-none cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {isSaving ? '...' : (isHi ? 'सुरक्षित करें' : 'Save')}
                    </button>
                  </div>

                  <textarea
                    rows={1}
                    value={currentRemarks}
                    onChange={(e) => onRemarksChange(id, e.target.value)}
                    placeholder={
                      selectedStatus === STATUS_KEYS.REJECTED
                        ? (isHi ? 'अस्वीकृति का कारण लिखें...' : 'Reason for rejection...')
                        : (isHi ? 'आधिकारिक टिप्पणी / नोट...' : 'Official remark / note...')
                    }
                    className={`w-full px-2 py-1 rounded-lg border text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 resize-none ${
                      selectedStatus === STATUS_KEYS.REJECTED
                        ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                        : 'border-slate-200 focus:ring-slate-900/10 focus:border-[#0F172A]'
                    }`}
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

// Mobile detail drawer opened when tapping any summary card
const ComplaintDetailDrawer = ({
  complaint,
  editState,
  lang,
  isHi,
  onClose,
  onStatusChange,
  onRemarksChange,
  onSaveStatus,
  onViewImage,
}) => {
  const detailId = complaint._id || complaint.id;
  const detailEdit = editState[detailId] || {};
  const detailStatus = normalizeStatusKey(
    detailEdit.status !== undefined ? detailEdit.status : complaint.status
  );
  const detailStatusOptions = getStatusOptionsForComplaint(complaint.status, isHi);
  const detailRemarks =
    detailEdit.adminRemarks !== undefined ? detailEdit.adminRemarks : (complaint.adminRemarks || '');
  const detailSaving = detailEdit.saving;
  const detailPhoto =
    complaint.imageUrl || complaint.image || complaint.photoUrl || complaint.attachment;
  const detailCitizenName =
    complaint.citizenName || complaint.name || (isHi ? 'गोपनीय' : 'Confidential');
  const detailWardText = isHi
    ? `वार्ड ${complaint.wardNumber ?? complaint.ward ?? '—'}`
    : `Ward ${complaint.wardNumber ?? complaint.ward ?? '—'}`;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? 'शिकायत विवरण' : 'Complaint Details'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full sm:max-w-lg max-h-[90%] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Charcoal Navy Drawer Header */}
        <div className="shrink-0 rounded-t-2xl px-4 py-4 bg-[#0F172A] border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white truncate">
              {isHi ? 'शिकायत विवरण' : 'Complaint Details'}
            </h3>
            <p className="text-[11px] text-slate-300 font-mono truncate mt-0.5">
              #{complaint.trackingId || detailId} • {formatDashboardDate(complaint.createdAt, isHi)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            aria-label={isHi ? 'बंद करें' : 'Close'}
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <div
          className="min-h-0 flex-1 overflow-y-auto rounded-b-2xl px-4 py-4 space-y-3.5 bg-white touch-pan-y"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* 1. Citizen, Ward & Status */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <span className="text-slate-500 font-medium shrink-0">{isHi ? 'नाम' : 'Name'}</span>
              <span className="min-w-0 text-sm font-bold text-slate-900 text-right break-words">{detailCitizenName}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium shrink-0">{isHi ? 'वार्ड' : 'Ward'}</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-800 whitespace-nowrap">
                {detailWardText}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500 font-medium shrink-0">{isHi ? 'स्थिति' : 'Status'}</span>
              <div className="min-w-0 max-w-full">
                <StatusBadge status={complaint.status} />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500 font-medium shrink-0">{isHi ? 'समर्थन / प्राथमिकता' : 'Support / Priority'}</span>
              <SupportBadge supportCount={complaint.supportCount} isHi={isHi} showLabel />
            </div>
          </div>

          {/* 2. Phone & Call Action */}
          <div className="p-3.5 rounded-xl border border-slate-200/90 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">{isHi ? 'फोन' : 'Phone'}</p>
              <a
                href={`tel:+91${complaint.phone}`}
                className="text-sm font-mono font-bold text-slate-900 hover:underline block truncate"
              >
                {complaint.phone}
              </a>
            </div>
            <a
              href={`tel:+91${complaint.phone}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              <span>{isHi ? 'कॉल करें' : 'Call'}</span>
            </a>
          </div>

          {/* 3. Issue Category & Description */}
          <div className="p-3.5 rounded-xl border border-slate-200/90 space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-500 font-medium shrink-0">{isHi ? 'श्रेणी' : 'Category'}</span>
              <span className="font-semibold text-slate-800 text-right">
                {getCategoryDisplay(complaint.category, lang)}
              </span>
            </div>
            {complaint.description && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-500 mb-1">
                  {isHi ? 'विवरण' : 'Description'}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {complaint.description}
                </p>
              </div>
            )}
          </div>

          {/* 4. Location Status & Google Maps Link */}
          <div className="p-3.5 rounded-xl border border-slate-200/90 space-y-2">
            <p className="text-[11px] font-semibold text-slate-500">{isHi ? 'लोकेशन' : 'Location'}</p>
            <LocationBadge location={complaint.location} isHi={isHi} />
          </div>

          {/* 5. Complaint Photo */}
          <div className="p-3.5 rounded-xl border border-slate-200/90 space-y-2.5">
            <p className="text-[11px] font-semibold text-slate-500">{isHi ? 'फोटो' : 'Photo'}</p>
            {detailPhoto ? (
              <div className="flex items-center gap-3">
                <img
                  src={detailPhoto}
                  alt={isHi ? 'शिकायत फोटो' : 'Complaint Photo'}
                  className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0 cursor-pointer"
                  onClick={() => onViewImage(detailPhoto)}
                />
                <button
                  type="button"
                  onClick={() => onViewImage(detailPhoto)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>{isHi ? 'फोटो देखें' : 'View Photo'}</span>
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <ImageOff className="w-4 h-4 shrink-0" />
                <span>{isHi ? 'फोटो उपलब्ध नहीं' : 'No Photo'}</span>
              </span>
            )}
          </div>

          {/* 6. Status Update, Official Remark & Save */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div>
              <label
                htmlFor="mobile-detail-status"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                {isHi ? 'स्थिति बदलें' : 'Update Status'}
              </label>
              <select
                id="mobile-detail-status"
                value={detailStatus}
                onChange={(e) => onStatusChange(detailId, e.target.value)}
                disabled={detailSaving}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-[#0F172A] disabled:opacity-60"
              >
                {detailStatusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mobile-detail-remarks"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                {detailStatus === STATUS_KEYS.REJECTED
                  ? (isHi ? 'अस्वीकृति का कारण' : 'Reason for Rejection')
                  : (isHi ? 'आधिकारिक टिप्पणी / नोट (वैकल्पिक)' : 'Official Remark / Note (Optional)')}
              </label>
              <textarea
                id="mobile-detail-remarks"
                rows={3}
                value={detailRemarks}
                onChange={(e) => onRemarksChange(detailId, e.target.value)}
                placeholder={
                  detailStatus === STATUS_KEYS.REJECTED
                    ? (isHi ? 'अस्वीकृति का कारण लिखें...' : 'Enter reason for rejection...')
                    : (isHi
                        ? 'उदा. 15वें वित्त आयोग की किस्त में शामिल / JVVNL लाइनमैन को भेजा गया'
                        : 'e.g. Included in 15th Finance Commission grant / Forwarded to JVVNL lineman')
                }
                disabled={detailSaving}
                className={`w-full px-3 py-2 rounded-xl border bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  detailStatus === STATUS_KEYS.REJECTED
                    ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-300 focus:ring-slate-900/10 focus:border-[#0F172A]'
                }`}
              />
            </div>

            <button
              type="button"
              disabled={detailSaving}
              onClick={() => onSaveStatus(complaint)}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {detailSaving
                ? (isHi ? 'सुरक्षित हो रहा है...' : 'Saving...')
                : (isHi ? 'सुरक्षित करें' : 'Save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Fast full-screen image lightbox (no backdrop-blur for smooth mobile rendering)
const ImageLightbox = ({ imageUrl, isHi, onClose }) => (
  <div
    className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 p-4"
    onClick={onClose}
    onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    tabIndex={-1}
    role="dialog"
    aria-modal="true"
    aria-label={isHi ? 'शिकायत फोटो देखें' : 'View complaint photo'}
  >
    <button
      type="button"
      onClick={onClose}
      className="absolute top-4 right-4 z-10 w-10 h-10 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
      aria-label={isHi ? 'बंद करें' : 'Close'}
    >
      <XIcon className="w-5 h-5" />
    </button>

    <img
      src={imageUrl}
      alt={isHi ? 'शिकायत साक्ष्य फोटो' : 'Complaint evidence photo'}
      className="max-h-[85vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    />

    <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-xs text-white/70 select-none whitespace-nowrap">
      {isHi ? 'बाहर क्लिक करें या Esc दबाएं — बंद करें' : 'Click outside or press Esc to close'}
    </p>
  </div>
);

const AdminDashboard = () => {
  const { logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const isHi = lang === 'hi';
  const navigate = useNavigate();

  // Active tab: 'complaints' | 'analytics' | 'notices'
  const [activeTab, setActiveTab] = useState('complaints');
  const [avatarError, setAvatarError] = useState(false);

  // Stats state (Stale-While-Revalidate via sessionStorage)
  const [stats, setStats] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_stats');
      if (cached) return JSON.parse(cached);
    } catch {
      // Ignore storage errors
    }
    return INITIAL_STATS;
  });
  const [loadingStats, setLoadingStats] = useState(false);

  // Complaints list & pagination state
  const [complaints, setComplaints] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_complaints');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [loadingComplaints, setLoadingComplaints] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'support'
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [totalComplaints, setTotalComplaints] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_complaints');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed.length;
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  });

  // Inline edit map: { [complaintId]: { status, adminRemarks, saving } }
  const [editState, setEditState] = useState({});
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const selectedComplaint = selectedComplaintId
    ? complaints.find((c) => (c._id || c.id) === selectedComplaintId) || null
    : null;

  // Notices state
  const [notices, setNotices] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_notices');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(enrichNotice);
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [loadingNotices, setLoadingNotices] = useState(false);
  const [newNotice, setNewNotice] = useState({
    titleHi: '',
    titleEn: '',
    descriptionHi: '',
    descriptionEn: '',
    category: NOTICE_CATEGORIES[0].id,
    isImportant: false,
  });
  const [noticeFormLang, setNoticeFormLang] = useState('hi');
  const [creatingNotice, setCreatingNotice] = useState(false);

  // Ward Analytics state
  const [analyticsData, setAnalyticsData] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_analytics');
      if (cached) return JSON.parse(cached);
    } catch {
      // Ignore storage errors
    }
    return {
      wardBreakdown: [],
      categoryDistribution: [],
      resolutionMetrics: {},
      criticalWard: 1,
    };
  });
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [syncNotice, setSyncNotice] = useState(false);

  // Lock background scroll & support Escape key while the mobile detail drawer is open
  useEffect(() => {
    if (!selectedComplaintId) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !selectedImage) {
        setSelectedComplaintId(null);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedComplaintId, selectedImage]);

  // Show a gentle sync notice if backend cold-start exceeds 5 seconds
  useEffect(() => {
    let timer = null;
    if (loadingStats || loadingComplaints || loadingAnalytics) {
      timer = setTimeout(() => setSyncNotice(true), 5000);
    } else {
      setSyncNotice(false);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [loadingStats, loadingComplaints, loadingAnalytics]);

  // Clear cached admin data and sign out
  const handleLogout = () => {
    try {
      sessionStorage.removeItem('cached_admin_stats');
      sessionStorage.removeItem('cached_admin_complaints');
      sessionStorage.removeItem('cached_admin_notices');
      sessionStorage.removeItem('cached_admin_analytics');
    } catch {
      // Ignore storage errors
    }
    logout();
    toast.success(isHi ? 'आप सफलतापूर्वक लॉगआउट हो गए हैं' : 'Logged out successfully');
    navigate('/admin/login');
  };

  // Fetch dashboard KPI counters (falls back to computing from complaints list if unavailable)
  const fetchDashboardStats = async (fallbackList = null) => {
    try {
      setLoadingStats(true);
      const data = await getStats();
      const statsData = data?.data || data?.stats || data;
      if (
        statsData &&
        (statsData.total !== undefined || statsData.totalComplaints !== undefined)
      ) {
        const nextStats = {
          total: Number(statsData.total ?? statsData.totalComplaints ?? 0),
          pending: Number(statsData.pending ?? 0),
          under_review: Number(statsData.under_review ?? 0),
          scheduled: Number(statsData.scheduled ?? 0),
          forwarded: Number(statsData.forwarded ?? 0),
          inProgress: Number(statsData.inProgress ?? statsData.in_progress ?? 0),
          resolved: Number(statsData.resolved ?? 0),
          rejected: Number(statsData.rejected ?? 0),
        };
        setStats(nextStats);
        try {
          sessionStorage.setItem('cached_admin_stats', JSON.stringify(nextStats));
        } catch {
          // Ignore storage errors
        }
        return;
      }
    } catch (err) {
      console.warn('Stats fetch notice:', err?.message);
    } finally {
      setLoadingStats(false);
    }

    const derived = calculateStatsFromComplaints(fallbackList || complaints);
    if (derived) {
      setStats(derived);
      try {
        sessionStorage.setItem('cached_admin_stats', JSON.stringify(derived));
      } catch {
        // Ignore storage errors
      }
    }
  };

  // Fetch paginated complaints list with optional ward/status/sort overrides
  const fetchComplaintsList = async (
    pageNumber = 1,
    wardOverride = null,
    statusOverride = null,
    sortOverride = null
  ) => {
    try {
      setLoadingComplaints(true);
      const params = { page: pageNumber, limit: 10 };
      const activeWard = wardOverride !== null ? wardOverride : wardFilter;
      const activeStatus = statusOverride !== null ? statusOverride : statusFilter;
      const activeSort = sortOverride !== null ? sortOverride : sortBy;

      if (activeStatus) params.status = activeStatus;
      if (activeWard) params.wardNumber = activeWard;
      if (activeSort === 'support') params.sortBy = 'support';

      const data = await getComplaints(params);
      const items = Array.isArray(data)
        ? data
        : data?.complaints || data?.data || [];

      if (items.length > 0) {
        setComplaints(items);
        setTotalPages(data?.totalPages || data?.pages || 1);
        setTotalComplaints(data?.total || data?.pagination?.total || items.length);

        if (!activeStatus && !activeWard && activeSort === 'newest' && pageNumber === 1) {
          try {
            sessionStorage.setItem('cached_admin_complaints', JSON.stringify(items));
          } catch {
            // Ignore storage errors
          }
        }

        if (!activeStatus && !activeWard) {
          setStats((prev) => {
            if (prev.total === 0) {
              const derived = calculateStatsFromComplaints(items);
              if (derived) {
                try {
                  sessionStorage.setItem('cached_admin_stats', JSON.stringify(derived));
                } catch {
                  // Ignore storage errors
                }
                return derived;
              }
            }
            return prev;
          });
        }
      } else if (activeStatus || activeWard || pageNumber > 1) {
        setComplaints([]);
        setTotalPages(1);
        setTotalComplaints(0);
      }
    } catch (err) {
      console.warn('Complaints fetch notice:', err?.message);
    } finally {
      setLoadingComplaints(false);
    }
  };

  // Fetch active public notices
  const fetchNoticesList = async () => {
    try {
      setLoadingNotices(true);
      const data = await getNotices();
      const list = Array.isArray(data)
        ? data
        : data?.notices || data?.data || [];
      if (list.length > 0) {
        const enrichedList = list.map(enrichNotice);
        setNotices(enrichedList);
        try {
          sessionStorage.setItem('cached_admin_notices', JSON.stringify(enrichedList));
        } catch {
          // Ignore storage errors
        }
      }
    } catch (err) {
      console.warn('Notices fetch notice:', err?.message);
    } finally {
      setLoadingNotices(false);
    }
  };

  // Fetch Ward Analytics & Heatmap insights
  const fetchWardAnalyticsData = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await getWardInsights();
      if (res?.data) {
        setAnalyticsData(res.data);
        try {
          sessionStorage.setItem('cached_admin_analytics', JSON.stringify(res.data));
        } catch {
          // Ignore storage errors
        }
      }
    } catch (err) {
      console.warn('Ward analytics fetch notice:', err?.message);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Initial load for stats, notices, and analytics
  useEffect(() => {
    fetchDashboardStats();
    fetchNoticesList();
    fetchWardAnalyticsData();
  }, []);

  // Re-fetch complaints whenever filter, sort order, page, or tab changes
  useEffect(() => {
    if (activeTab === 'complaints' || activeTab === 'grievances') {
      fetchComplaintsList(page, wardFilter, statusFilter, sortBy);
    }
  }, [wardFilter, statusFilter, sortBy, page, activeTab]);

  // Refresh all dashboard panels at once
  const handleRefreshAll = () => {
    fetchDashboardStats();
    fetchComplaintsList(page);
    fetchNoticesList();
    fetchWardAnalyticsData();
    toast.success(isHi ? 'डेटा रीफ्रेश किया गया' : 'Data refreshed');
  };

  // Jump from a Ward Analytics heatmap card straight to that ward's complaints
  const handleSelectWardFromHeatmap = (wardNumber) => {
    const wardStr = String(wardNumber);
    setWardFilter(wardStr);
    setPage(1);
    setActiveTab('complaints');
    fetchComplaintsList(1, wardStr, statusFilter);
    toast.success(
      isHi
        ? `वार्ड ${wardNumber} की शिकायतें फ़िल्टर की गईं`
        : `Filtered complaints for Ward ${wardNumber}`
    );
  };

  // Inline edit state updaters
  const handleStatusChange = (id, newStatus) => {
    setEditState((prev) => ({
      ...prev,
      [id]: { ...prev[id], status: newStatus },
    }));
  };

  const handleRemarksChange = (id, newRemarks) => {
    setEditState((prev) => ({
      ...prev,
      [id]: { ...prev[id], adminRemarks: newRemarks },
    }));
  };

  // Persist complaint status & public official remark; requires reason only for legacy Rejected
  const handleSaveStatus = async (complaintItem) => {
    const id = complaintItem._id || complaintItem.id;
    const currentEdit = editState[id] || {};
    const statusToSave = normalizeStatusKey(
      currentEdit.status !== undefined ? currentEdit.status : complaintItem.status
    );
    const remarksToSave =
      currentEdit.adminRemarks !== undefined
        ? currentEdit.adminRemarks
        : complaintItem.adminRemarks || '';

    if (statusToSave === STATUS_KEYS.REJECTED && !remarksToSave.trim()) {
      toast.error(isHi ? 'अस्वीकृति का कारण लिखें' : 'Please provide a reason for rejection');
      return;
    }

    setEditState((prev) => ({
      ...prev,
      [id]: { ...prev[id], saving: true },
    }));

    try {
      await updateStatus(id, {
        status: statusToSave,
        adminRemarks: remarksToSave,
      });

      toast.success(isHi ? 'स्थिति सफलतापूर्वक अपडेट की गई!' : 'Status updated successfully!');

      const updatedComplaints = complaints.map((c) =>
        (c._id || c.id) === id
          ? { ...c, status: statusToSave, adminRemarks: remarksToSave }
          : c
      );
      setComplaints(updatedComplaints);

      setEditState((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });

      await fetchDashboardStats(updatedComplaints);
      fetchWardAnalyticsData();
    } catch (err) {
      console.warn('Update status error:', err);
      toast.error(
        err?.response?.data?.message ||
          (isHi ? 'स्थिति अपडेट करने में समस्या आई' : 'Failed to update status')
      );
    } finally {
      setEditState((prev) => ({
        ...prev,
        [id]: { ...(prev[id] || {}), saving: false },
      }));
    }
  };

  // Publish a new bilingual public notice
  const handleCreateNotice = async (e) => {
    e.preventDefault();
    const hiTitle = newNotice.titleHi.trim();
    const enTitle = newNotice.titleEn.trim();
    const hiDesc = newNotice.descriptionHi.trim();
    const enDesc = newNotice.descriptionEn.trim();

    if ((!hiTitle && !enTitle) || (!hiDesc && !enDesc)) {
      toast.error(
        isHi
          ? 'कृपया सूचना का शीर्षक और विवरण दोनों दर्ज करें।'
          : 'Please enter both the notice title and description'
      );
      return;
    }

    const primaryTitle = hiTitle || enTitle;
    const primaryDesc = hiDesc || enDesc;
    const categoryObj = NOTICE_CATEGORIES.find((c) => c.id === newNotice.category) || NOTICE_CATEGORIES[0];

    setCreatingNotice(true);
    try {
      await createNotice({
        title: primaryTitle,
        description: primaryDesc,
        titleHi: hiTitle || primaryTitle,
        titleEn: enTitle || primaryTitle,
        descriptionHi: hiDesc || primaryDesc,
        descriptionEn: enDesc || primaryDesc,
        category: newNotice.category,
        categoryHi: categoryObj.hi,
        categoryEn: categoryObj.en,
        isImportant: newNotice.isImportant,
      });

      toast.success(
        isHi ? 'नई सार्वजनिक सूचना सफलतापूर्वक प्रकाशित की गई!' : 'New notice published successfully!'
      );
      setNewNotice({
        titleHi: '',
        titleEn: '',
        descriptionHi: '',
        descriptionEn: '',
        category: NOTICE_CATEGORIES[0].id,
        isImportant: false,
      });
      await fetchNoticesList();
    } catch (err) {
      console.warn('Create notice error:', err);
      toast.error(
        err?.response?.data?.message ||
          (isHi ? 'सूचना प्रकाशित करने में समस्या आई' : 'Failed to publish notice')
      );
    } finally {
      setCreatingNotice(false);
    }
  };

  // Delete a notice after admin confirmation
  const handleDeleteNotice = async (id) => {
    const confirmed = window.confirm(
      isHi ? 'क्या आप वाकई इस सूचना को हटाना चाहते हैं?' : 'Are you sure you want to delete this notice?'
    );
    if (!confirmed) return;

    try {
      await deleteNotice(id);
      toast.success(isHi ? 'सूचना सफलतापूर्वक हटा दी गई' : 'Notice deleted successfully');
      setNotices((prev) => prev.filter((n) => (n._id || n.id) !== id));
      await fetchNoticesList();
    } catch (err) {
      console.warn('Delete notice error:', err);
      toast.error(
        err?.response?.data?.message ||
          (isHi ? 'सूचना हटाने में समस्या आई' : 'Failed to delete notice')
      );
    }
  };

  // Filter controls
  const handleApplyFilter = (e) => {
    e?.preventDefault();
    setPage(1);
    fetchComplaintsList(1, wardFilter, statusFilter);
  };

  const handleResetFilter = () => {
    setStatusFilter('');
    setWardFilter('');
    setPage(1);
    fetchComplaintsList(1, '', '');
  };

  const handleStatClick = (targetStatus) => {
    setPage(1);
    if (targetStatus === '' || statusFilter === targetStatus) {
      setStatusFilter('');
    } else {
      setStatusFilter(targetStatus);
    }
  };

  // Pre-filled single-language WhatsApp link for admin bug reports
  const reportMessage = isHi
    ? 'नमस्ते, ग्राम पंचायत सहरी एडमिन पोर्टल में मुझे एक तकनीकी समस्या आई है। कृपया स्क्रीनशॉट देखें।'
    : 'Hello, I found a technical issue in the Gram Panchayat Sahari Admin Portal. Please see the attached screenshot.';
  const reportIssueWhatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(reportMessage)}`;

  const statCards = getStatCards(stats, isHi);
  const filterChips = getAdminFilterChips(isHi);
  const navTabs = [
    {
      id: 'complaints',
      label: isHi ? 'शिकायतें' : 'Complaints',
      Icon: FileText,
      count: totalComplaints > 0 ? totalComplaints : null,
      isActive: activeTab === 'complaints' || activeTab === 'grievances',
    },
    {
      id: 'analytics',
      label: isHi ? 'वार्ड एनालिटिक्स' : 'Ward Analytics',
      Icon: Activity,
      count: null,
      isActive: activeTab === 'analytics',
    },
    {
      id: 'notices',
      label: isHi ? 'सूचनाएं' : 'Notices',
      Icon: Bell,
      count: notices.length > 0 ? notices.length : null,
      isActive: activeTab === 'notices',
    },
  ];

  const isAnyFilterActive = Boolean(statusFilter || wardFilter);

  return (
    <div className="w-full max-w-full overflow-x-hidden min-h-screen bg-slate-50 font-devanagari flex flex-col">

      {/* 1. Deep Charcoal Navy Sticky Admin Header */}
      <header className="sticky top-0 z-40 w-full bg-gradient-to-r from-[#0F172A] via-[#16213E] to-[#0F172A] shadow-sm shadow-slate-950/15">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Clickable Portal Identity (navigates to Home without logging out) */}
          <Link
            to="/"
            className="group flex items-center gap-2 sm:gap-2.5 min-w-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
            title={isHi ? 'मुख्य पृष्ठ पर जाएं' : 'Go to Home Page'}
            aria-label={isHi ? 'मुख्य पृष्ठ पर जाएं' : 'Go to Home Page'}
          >
            {avatarError ? (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 border border-white/20 text-indigo-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            ) : (
              <img
                src="/sarpanch.png"
                alt={isHi ? 'श्री लखन गुर्जर (सरपंच)' : 'Shree Lakhan Gurjar (Sarpanch)'}
                onError={() => setAvatarError(true)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover object-[center_20%] border border-white/20 bg-slate-800 shrink-0 group-hover:border-indigo-300/60 transition-colors"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-white group-hover:text-indigo-100 tracking-tight truncate transition-colors">
                  {isHi ? 'ग्राम पंचायत सहरी' : 'Gram Panchayat Sahari'}
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-400/15 border border-indigo-300/30 text-indigo-200 text-[10px] font-bold tracking-wider uppercase shrink-0">
                  {isHi ? 'प्रशासन' : 'Admin'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-tight truncate hidden sm:block">
                {isHi ? 'प्रशासनिक नियंत्रण डैशबोर्ड' : 'Administration Control Console'}
              </p>
            </div>
          </Link>

          {/* Right: Utility Capsule + Home + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-full border border-white/15 bg-white/10 p-1">
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={loadingStats || loadingComplaints}
                className="group p-1.5 rounded-full hover:bg-white/15 text-slate-200 hover:text-white transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                title={isHi ? 'डेटा रीफ्रेश करें' : 'Refresh Data'}
                aria-label={isHi ? 'डेटा रीफ्रेश करें' : 'Refresh Data'}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-180 ${
                    loadingStats || loadingComplaints ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <span className="h-4 w-px bg-white/15 mx-0.5" aria-hidden="true" />

              <div className="inline-flex items-center gap-0.5" role="group" aria-label="Language switcher">
                <button
                  type="button"
                  onClick={() => { if (lang !== 'hi') toggleLang(); }}
                  className={`rounded-full px-2 sm:px-2.5 py-1 text-xs transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    isHi
                      ? 'bg-white text-[#0F172A] font-semibold'
                      : 'text-slate-300 hover:text-white font-medium'
                  }`}
                  aria-pressed={isHi}
                >
                  हिंदी
                </button>
                <button
                  type="button"
                  onClick={() => { if (lang !== 'en') toggleLang(); }}
                  className={`rounded-full px-2 sm:px-2.5 py-1 text-xs transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    !isHi
                      ? 'bg-white text-[#0F172A] font-semibold'
                      : 'text-slate-300 hover:text-white font-medium'
                  }`}
                  aria-pressed={!isHi}
                >
                  EN
                </button>
              </div>
            </div>

            <Link
              to="/"
              className="px-2 sm:px-3 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              aria-label={isHi ? 'मुख्य पृष्ठ' : 'Home'}
              title={isHi ? 'मुख्य पृष्ठ पर जाएं' : 'Go to Home Page'}
            >
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isHi ? 'मुख्य पृष्ठ' : 'Home'}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              aria-label={isHi ? 'लॉगआउट' : 'Logout'}
              title={isHi ? 'लॉगआउट' : 'Logout'}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isHi ? 'लॉगआउट' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {/* Crisp bottom accent line */}
        <div className="h-[2px] w-full bg-gradient-to-r from-slate-800 via-indigo-400/70 to-slate-800" aria-hidden="true" />
      </header>

      {/* 2. Clean Navigation Tabs */}
      <nav className="w-full bg-white border-b border-slate-200/90 px-3 sm:px-6" aria-label="Dashboard sections">
        <div className="max-w-7xl mx-auto flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar py-2">
          {navTabs.map(({ id, label, Icon, count, isActive }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`shrink-0 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-full whitespace-nowrap transition-colors duration-150 inline-flex items-center gap-2 cursor-pointer ${
                isActive
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-300' : 'text-slate-500'}`} />
              <span>{label}</span>
              {count !== null && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums leading-none ${
                    isActive ? 'bg-white/15 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* 3. Main Content Container */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1 space-y-4">
        {/* Cold-start background sync alert */}
        {syncNotice && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <RefreshCw className="w-3.5 h-3.5 text-amber-700 animate-spin shrink-0" />
              <span className="truncate">
                {isHi
                  ? 'सर्वर से कनेक्ट हो रहा है (कृपया प्रतीक्षा करें)...'
                  : 'Connecting to server (please wait)...'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer"
            >
              {isHi ? 'पुनः प्रयास' : 'Retry'}
            </button>
          </div>
        )}

        <main className="w-full max-w-full">

          {/* ================= TAB 1: COMPLAINTS ================= */}
          {(activeTab === 'complaints' || activeTab === 'grievances') && (
            <div className="space-y-4">
              {/* Clickable KPI Filter Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                {statCards.map((card) => {
                  const isSelected = statusFilter === card.statusValue;
                  const CardIcon = card.Icon;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => handleStatClick(card.statusValue)}
                      title={card.title}
                      className={`group flex items-center justify-between gap-2 p-3 sm:p-3.5 rounded-2xl border text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-2xs ${
                        isSelected
                          ? card.activeClass
                          : 'bg-white border-slate-200/90 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-[11px] font-semibold text-slate-500 truncate">
                          {card.label}
                        </span>
                        <span className={`block text-xl sm:text-2xl font-bold tabular-nums tracking-tight mt-0.5 ${card.valueClass}`}>
                          {card.value}
                        </span>
                      </div>
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}>
                        <CardIcon className="w-4 h-4" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Status Quick-Filter Chips */}
              <div
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
                role="tablist"
                aria-label={isHi ? 'स्थिति फ़िल्टर चिप्स' : 'Status filter chips'}
              >
                {filterChips.map((chip) => {
                  const isActive = statusFilter === chip.value;
                  return (
                    <button
                      key={chip.value || 'all'}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setPage(1);
                        setStatusFilter(chip.value);
                      }}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#0F172A]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Sleek Collapsible Filter Bar */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-[#0F172A] flex items-center justify-center shrink-0">
                      <SlidersHorizontal className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {isHi ? 'फ़िल्टर एवं खोज' : 'Filters & Search'}
                    </span>
                    {isAnyFilterActive && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0F172A] text-white shrink-0">
                        {isHi ? 'सक्रिय' : 'Active'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isAnyFilterActive && (
                      <button
                        type="button"
                        onClick={handleResetFilter}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline px-1.5 py-1 cursor-pointer"
                      >
                        {isHi ? 'रीसेट' : 'Reset'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsFilterOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>{isFilterOpen ? (isHi ? 'छिपाएं' : 'Hide') : (isHi ? 'फ़िल्टर' : 'Filter')}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isFilterOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {isFilterOpen && (
                  <div className="px-4 pb-4 pt-3 border-t border-slate-100 bg-slate-50/50">
                    <form onSubmit={handleApplyFilter} className="flex flex-col md:flex-row items-stretch md:items-end gap-3">
                      <div className="flex-1 min-w-0">
                        <label htmlFor="filter-status" className="block text-xs font-semibold text-slate-700 mb-1">
                          {isHi ? 'स्थिति फ़िल्टर' : 'Filter by Status'}
                        </label>
                        <select
                          id="filter-status"
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-[#0F172A]"
                        >
                          <option value="">{isHi ? 'सभी स्थितियां' : 'All Status'}</option>
                          <option value={STATUS_KEYS.PENDING}>{isHi ? 'लंबित' : 'Pending Review'}</option>
                          <option value={STATUS_KEYS.UNDER_REVIEW}>{isHi ? 'जांच में / सत्यापित' : 'Under Review / Verified'}</option>
                          <option value={STATUS_KEYS.SCHEDULED}>{isHi ? 'योजना में शामिल' : 'Scheduled / In Queue'}</option>
                          <option value={STATUS_KEYS.FORWARDED}>{isHi ? 'विभाग को भेजा गया' : 'Forwarded to Department'}</option>
                          <option value={STATUS_KEYS.RESOLVED}>{isHi ? 'समाधान हो गया' : 'Resolved'}</option>
                          <option value={STATUS_KEYS.REJECTED}>{isHi ? 'अस्वीकृत' : 'Rejected'}</option>
                        </select>
                      </div>

                      <div className="flex-1 min-w-0">
                        <label htmlFor="filter-ward" className="block text-xs font-semibold text-slate-700 mb-1">
                          {isHi ? 'वार्ड संख्या (वार्ड 1–7)' : 'Ward Number (1–7)'}
                        </label>
                        <input
                          id="filter-ward"
                          type="number"
                          min="1"
                          max="7"
                          value={wardFilter}
                          onChange={(e) => setWardFilter(e.target.value)}
                          placeholder={isHi ? 'वार्ड 1–7 (उदा. 4)' : 'Ward 1–7 (e.g. 4)'}
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-[#0F172A]"
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="flex-1 md:flex-none min-h-[40px] px-5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>{isHi ? 'लागू करें' : 'Apply'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Complaints List Card (Mobile Summary Cards + Desktop Table) */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-[#0F172A] tracking-tight truncate">
                      {isHi ? 'शिकायत निवारण सूची' : 'Complaint Redressal List'}
                    </h2>
                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full tabular-nums shrink-0">
                      {isHi ? `कुल: ${totalComplaints}` : `Total: ${totalComplaints}`}
                    </span>
                  </div>

                  {/* Sort Toggle: Newest First vs Most Supported */}
                  <div
                    className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 border border-slate-200/80 self-start sm:self-auto shrink-0"
                    role="group"
                    aria-label={isHi ? 'क्रम बदलें' : 'Sort complaints'}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 ml-1.5 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => {
                        setPage(1);
                        setSortBy('newest');
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        sortBy === 'newest'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {isHi ? 'नवीनतम पहले' : 'Newest First'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPage(1);
                        setSortBy('support');
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        sortBy === 'support'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {isHi ? 'सर्वाधिक समर्थित' : 'Most Supported'}
                    </button>
                  </div>
                </div>

                {loadingComplaints && complaints.length === 0 ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3, 4].map((idx) => (
                      <div key={idx} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
                    ))}
                    <div className="flex items-center justify-center gap-2 pt-2 text-xs font-semibold text-slate-500">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F172A]" />
                      <span>{isHi ? 'शिकायतें लोड हो रही हैं...' : 'Loading complaints...'}</span>
                    </div>
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="p-12 text-center text-slate-500">
                    <AlertCircle className="w-11 h-11 mx-auto text-slate-300 mb-3" />
                    <p className="text-base font-bold text-slate-700">
                      {isHi ? 'कोई शिकायत उपलब्ध नहीं है' : 'No complaints available'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {isHi ? 'वर्तमान फ़िल्टर के अनुसार कोई रिकॉर्ड नहीं मिला।' : 'No records found matching current filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => fetchComplaintsList(page)}
                      className="mt-4 px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] text-white rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isHi ? 'पुनः लोड करें' : 'Retry'}</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <ComplaintMobileList
                      complaints={complaints}
                      isHi={isHi}
                      onSelectComplaint={setSelectedComplaintId}
                    />
                    <ComplaintDesktopTable
                      complaints={complaints}
                      editState={editState}
                      lang={lang}
                      isHi={isHi}
                      onStatusChange={handleStatusChange}
                      onRemarksChange={handleRemarksChange}
                      onSaveStatus={handleSaveStatus}
                      onViewImage={setSelectedImage}
                    />
                  </>
                )}

                {/* Pagination Bar */}
                <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {isHi ? `पृष्ठ ${page} / ${totalPages || 1}` : `Page ${page} of ${totalPages || 1}`}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1 || loadingComplaints}
                      onClick={() => {
                        const prevPage = Math.max(1, page - 1);
                        setPage(prevPage);
                        fetchComplaintsList(prevPage);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700 flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>{isHi ? 'पिछला' : 'Prev'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={page >= totalPages || loadingComplaints}
                      onClick={() => {
                        const nextPage = page + 1;
                        setPage(nextPage);
                        fetchComplaintsList(nextPage);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700 flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>{isHi ? 'अगला' : 'Next'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: WARD ANALYTICS ================= */}
          {activeTab === 'analytics' && (
            <div className="space-y-4 sm:space-y-5">
              {/* Sub-header with PDF Export & Refresh */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h2 className="text-base sm:text-xl font-bold text-[#0F172A] flex items-center gap-2">
                      <Activity className="w-5 h-5 text-indigo-600 shrink-0" />
                      <span>{t.analyticsHeading}</span>
                    </h2>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                      {isHi ? 'वार्ड 1–7' : 'Wards 1–7'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500">{t.analyticsSubtitle}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0 justify-between sm:justify-end">
                  <Suspense
                    fallback={
                      <button
                        type="button"
                        disabled
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F172A]/60 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 opacity-70 cursor-not-allowed"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>{isHi ? 'लोड हो रहा है...' : 'Loading PDF...'}</span>
                      </button>
                    }
                  >
                    <ExportReportButton analyticsData={analyticsData} stats={stats} />
                  </Suspense>
                  <button
                    type="button"
                    onClick={() => {
                      fetchWardAnalyticsData();
                      toast.success(isHi ? 'एनालिटिक्स रीफ्रेश किया गया' : 'Analytics refreshed');
                    }}
                    disabled={loadingAnalytics}
                    className="min-h-[40px] px-3 py-2 rounded-xl text-slate-700 hover:text-[#0F172A] hover:bg-slate-100 border border-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                    title={isHi ? 'एनालिटिक्स रीफ्रेश करें' : 'Refresh Analytics'}
                  >
                    <RefreshCw className={`w-4 h-4 shrink-0 ${loadingAnalytics ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{isHi ? 'रीफ्रेश' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              {/* 5 Analytics KPI Tiles */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                <div className="min-w-0 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 truncate">{t.kpiTotalWards}</span>
                    <Building className="w-4 h-4 text-slate-500 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A] tabular-nums">7</div>
                  <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                    {isHi ? 'वार्ड 1 से 7 सक्रिय' : 'Wards 1 to 7 active'}
                  </span>
                </div>

                <div className="min-w-0 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 truncate">
                      {isHi ? 'कुल शिकायतें' : 'Total Complaints'}
                    </span>
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
                    {analyticsData.resolutionMetrics?.totalAllComplaints || stats.total || 0}
                  </div>
                  <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                    {isHi ? 'सभी 7 वार्डों से' : 'Across all 7 wards'}
                  </span>
                </div>

                <div className="min-w-0 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-emerald-700 truncate">{t.kpiOverallRate}</span>
                    <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {analyticsData.resolutionMetrics?.overallResolutionRate ?? 0}%
                  </div>
                  <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                    {analyticsData.resolutionMetrics?.totalResolvedAll || stats.resolved || 0}{' '}
                    {isHi ? 'निस्तारित' : 'solved'}
                  </span>
                </div>

                <div className="min-w-0 bg-rose-50/70 p-3.5 sm:p-4 rounded-2xl border border-rose-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-rose-800 truncate">{t.kpiCriticalWard}</span>
                    <Flame className="w-4 h-4 text-rose-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-rose-700">
                    {isHi ? `वार्ड ${analyticsData.criticalWard || 1}` : `Ward ${analyticsData.criticalWard || 1}`}
                  </div>
                  <span className="text-[11px] text-rose-600 font-medium block mt-0.5 truncate">
                    {isHi ? 'अधिकतम लंबित मामले' : 'Most pending complaints'}
                  </span>
                </div>

                <div className="min-w-0 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs col-span-2 md:col-span-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 truncate">{t.kpiAvgDays}</span>
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
                    {analyticsData.resolutionMetrics?.averageResolutionDays || 2.4}{' '}
                    <span className="text-xs font-medium text-slate-500">{t.kpiDaysUnit}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                    {isHi ? 'औसत समाधान अवधि' : 'Average time to solve'}
                  </span>
                </div>
              </div>

              {/* Ward Severity Heatmap */}
              <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
                <WardHeatmap
                  wardBreakdown={analyticsData.wardBreakdown}
                  criticalWard={analyticsData.criticalWard}
                  selectedWard={wardFilter}
                  onSelectWard={handleSelectWardFromHeatmap}
                />
              </div>

              {/* Lazy-loaded Visual Charts */}
              <Suspense
                fallback={
                  <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                    <div className="w-8 h-8 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-500">
                      {isHi ? 'एनालिटिक्स चार्ट लोड हो रहे हैं...' : 'Loading analytics charts...'}
                    </p>
                  </div>
                }
              >
                <WardCharts
                  wardBreakdown={analyticsData.wardBreakdown}
                  categoryDistribution={analyticsData.categoryDistribution}
                />
              </Suspense>
            </div>
          )}

          {/* ================= TAB 3: NOTICES ================= */}
          {activeTab === 'notices' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Left: Publish Notice Form (Unified Charcoal Navy Theme) */}
              <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-[#0F172A] shadow-2xs p-4 sm:p-5 h-fit">
                <h2 className="text-base sm:text-lg font-bold text-[#0F172A] mb-4 flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-indigo-600 shrink-0" />
                  <span>{isHi ? 'नई सार्वजनिक सूचना बनाएं' : 'Publish Notice'}</span>
                </h2>

                <form onSubmit={handleCreateNotice} className="space-y-4">
                  {/* Category */}
                  <div>
                    <label htmlFor="notice-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {isHi ? 'श्रेणी चुनें' : 'Notice Category'}
                    </label>
                    <select
                      id="notice-cat"
                      value={newNotice.category}
                      onChange={(e) => setNewNotice({ ...newNotice, category: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A]"
                    >
                      {NOTICE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {isHi ? c.hi : c.en}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Bilingual Language Switcher */}
                  <div>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-full mb-3 w-fit">
                      <button
                        type="button"
                        onClick={() => setNoticeFormLang('hi')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          noticeFormLang === 'hi'
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        हिंदी
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoticeFormLang('en')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          noticeFormLang === 'en'
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        English
                      </button>
                    </div>

                    {noticeFormLang === 'hi' && (
                      <div className="space-y-3">
                        <div>
                          <label htmlFor="notice-title-hi" className="block text-xs font-semibold text-slate-700 mb-1">
                            सूचना शीर्षक (हिंदी) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id="notice-title-hi"
                            type="text"
                            value={newNotice.titleHi}
                            onChange={(e) => setNewNotice({ ...newNotice, titleHi: e.target.value })}
                            placeholder="सूचना का विषय या शीर्षक"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label htmlFor="notice-desc-hi" className="block text-xs font-semibold text-slate-700 mb-1">
                            सूचना विवरण (हिंदी) <span className="text-rose-500">*</span>
                          </label>
                          <textarea
                            id="notice-desc-hi"
                            rows={4}
                            value={newNotice.descriptionHi}
                            onChange={(e) => setNewNotice({ ...newNotice, descriptionHi: e.target.value })}
                            placeholder="सूचना का विवरण, समय-सारणी या आवश्यक निर्देश लिखें"
                            className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A]"
                          />
                        </div>
                      </div>
                    )}

                    {noticeFormLang === 'en' && (
                      <div className="space-y-3">
                        <div>
                          <label htmlFor="notice-title-en" className="block text-xs font-semibold text-slate-700 mb-1">
                            Notice Title (English)
                          </label>
                          <input
                            id="notice-title-en"
                            type="text"
                            value={newNotice.titleEn}
                            onChange={(e) => setNewNotice({ ...newNotice, titleEn: e.target.value })}
                            placeholder="Notice title or subject"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label htmlFor="notice-desc-en" className="block text-xs font-semibold text-slate-700 mb-1">
                            Notice Details (English)
                          </label>
                          <textarea
                            id="notice-desc-en"
                            rows={4}
                            value={newNotice.descriptionEn}
                            onChange={(e) => setNewNotice({ ...newNotice, descriptionEn: e.target.value })}
                            placeholder="Provide clear announcement details, schedule, or instructions"
                            className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A]"
                          />
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1.5">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                      <span>
                        {isHi
                          ? 'दोनों भाषाओं में भरें — जो भाषा नागरिक चुनें, वही दिखेगी।'
                          : 'Fill both languages — citizens will see the one they select.'}
                      </span>
                    </p>
                  </div>

                  {/* High Priority Checkbox */}
                  <label
                    htmlFor="notice-important"
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer"
                  >
                    <input
                      id="notice-important"
                      type="checkbox"
                      checked={newNotice.isImportant}
                      onChange={(e) => setNewNotice({ ...newNotice, isImportant: e.target.checked })}
                      className="w-4 h-4 rounded accent-[#0F172A] border-slate-300 cursor-pointer"
                    />
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700">
                      {isHi ? 'अति महत्वपूर्ण सूचना' : 'High Priority Notice'}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={creatingNotice}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <PlusCircle className="w-4 h-4 text-indigo-300 shrink-0" />
                    <span>
                      {creatingNotice
                        ? (isHi ? 'प्रकाशित कर रहे हैं...' : 'Publishing...')
                        : (isHi ? 'सूचना प्रकाशित करें' : 'Publish Notice')}
                    </span>
                  </button>
                </form>
              </div>

              {/* Right: Active Notices List */}
              <div className="lg:col-span-2 space-y-3">
                <div className="bg-white px-4 sm:px-5 py-3.5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-3">
                  <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
                    {isHi ? 'सक्रिय सूचनाएँ' : 'Active Notices'}
                  </h2>
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full tabular-nums">
                    {isHi ? `कुल: ${notices.length}` : `Total: ${notices.length}`}
                  </span>
                </div>

                {loadingNotices && notices.length === 0 ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((idx) => (
                      <div key={idx} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                    <div className="flex items-center justify-center gap-2 pt-2 text-xs font-semibold text-slate-500">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F172A]" />
                      <span>{isHi ? 'सूचनाएं लोड हो रही हैं...' : 'Loading notices...'}</span>
                    </div>
                  </div>
                ) : notices.length === 0 ? (
                  <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-500">
                    <Bell className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-bold text-slate-700">
                      {isHi ? 'कोई सूचना प्रकाशित नहीं है' : 'No notices published'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {isHi ? 'बाईं ओर दिए गए फॉर्म से नई सूचना जोड़ें।' : 'Add a new notice using the form on the left.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {notices.map((rawNotice) => {
                      const n = enrichNotice(rawNotice);
                      const noticeId = n._id || n.id;
                      const categoryText = isHi
                        ? (n.categoryHi || getCategoryDisplay(n.category, lang))
                        : (n.categoryEn || getCategoryDisplay(n.category, lang));

                      return (
                        <div
                          key={noticeId}
                          className={`bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 border-l-4 ${
                            n.isImportant ? 'border-l-rose-500' : 'border-l-[#0F172A]'
                          } shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                              {n.isImportant && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{isHi ? 'अति महत्वपूर्ण' : 'High Priority'}</span>
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                {categoryText}
                              </span>
                              <span className="text-xs text-slate-400">
                                {formatDashboardDate(n.createdAt, isHi)}
                              </span>
                            </div>

                            <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                              {isHi ? (n.titleHi || n.title) : (n.titleEn || n.title)}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                              {isHi
                                ? (n.descriptionHi || n.description || n.content)
                                : (n.descriptionEn || n.description || n.content)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteNotice(noticeId)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                            title={isHi ? 'सूचना हटाएं' : 'Delete notice'}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{isHi ? 'हटाएं' : 'Delete'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* Admin-only WhatsApp Support Bottom Bar */}
      <footer className="mt-auto w-full bg-white border-t border-slate-200/90 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500">
          <span>
            {isHi
              ? 'कोई तकनीकी समस्या या सुझाव? सीधे स्क्रीनशॉट के साथ भेजें।'
              : 'Found a technical issue or bug? Send it with a screenshot.'}
          </span>
          <a
            href={reportIssueWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold tracking-tight bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{isHi ? 'समस्या की रिपोर्ट करें' : 'Report an Issue'}</span>
          </a>
        </div>
      </footer>

      {/* Mobile Complaint Detail Drawer */}
      {selectedComplaint && (
        <ComplaintDetailDrawer
          complaint={selectedComplaint}
          editState={editState}
          lang={lang}
          isHi={isHi}
          onClose={() => setSelectedComplaintId(null)}
          onStatusChange={handleStatusChange}
          onRemarksChange={handleRemarksChange}
          onSaveStatus={handleSaveStatus}
          onViewImage={setSelectedImage}
        />
      )}

      {/* Full-screen Evidence Image Lightbox */}
      {selectedImage && (
        <ImageLightbox
          imageUrl={selectedImage}
          isHi={isHi}
          onClose={() => setSelectedImage(null)}
        />
      )}
    </div>
  );
};

export default AdminDashboard;
