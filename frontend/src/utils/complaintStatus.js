import {
  Clock,
  SearchCheck,
  CalendarClock,
  Forward,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

/**
 * Single source of truth for complaint status keys, bilingual labels,
 * colors, icons, and legacy alias normalization across the entire frontend.
 */

export const STATUS_KEYS = {
  PENDING: 'pending',
  UNDER_REVIEW: 'under_review',
  SCHEDULED: 'scheduled',
  FORWARDED: 'forwarded',
  RESOLVED: 'resolved',
  REJECTED: 'rejected', // Legacy status kept so older records still render cleanly
};

// All recognized aliases (canonical, legacy English, and Hindi) per status key
const STATUS_ALIAS_MAP = {
  [STATUS_KEYS.PENDING]: ['pending', 'pending review', 'लंबित'],
  [STATUS_KEYS.UNDER_REVIEW]: [
    'under_review',
    'under review',
    'under review / verified',
    'जांच में / सत्यापित',
    'समीक्षाधीन',
    'समीक्षा',
  ],
  [STATUS_KEYS.SCHEDULED]: [
    'scheduled',
    'scheduled / in queue',
    'in progress',
    'in_progress',
    'in-progress',
    'योजना में शामिल',
    'प्रगति पर',
    'जारी',
  ],
  [STATUS_KEYS.FORWARDED]: [
    'forwarded',
    'forwarded to department',
    'विभाग को भेजा गया',
  ],
  [STATUS_KEYS.RESOLVED]: [
    'resolved',
    'समाधान हो गया',
    'समाधान पूर्ण',
    'निस्तारित',
    'समाधान',
    'पूर्ण',
  ],
  [STATUS_KEYS.REJECTED]: ['rejected', 'अस्वीकृत'],
};

// Display metadata for every supported status key
export const STATUS_META = {
  [STATUS_KEYS.PENDING]: {
    key: STATUS_KEYS.PENDING,
    labelEn: 'Pending Review',
    labelHi: 'लंबित',
    shortEn: 'Pending',
    shortHi: 'लंबित',
    Icon: Clock,
    badgeClasses: 'bg-slate-100 text-slate-700 border-slate-300',
    iconColor: 'text-slate-600',
    remarkBoxClasses: 'bg-slate-50 border-slate-200 text-slate-800',
    remarkHeadingClasses: 'text-slate-800',
    remarkIconColor: 'text-slate-600',
    defaultRemarkEn:
      'Your complaint has been logged and is awaiting verification by the Panchayat office.',
    defaultRemarkHi:
      'आपकी शिकायत दर्ज हो चुकी है और पंचायत कार्यालय द्वारा सत्यापन की प्रतीक्षा में है।',
    stepIndex: 1,
  },
  [STATUS_KEYS.UNDER_REVIEW]: {
    key: STATUS_KEYS.UNDER_REVIEW,
    labelEn: 'Under Review / Verified',
    labelHi: 'जांच में / सत्यापित',
    shortEn: 'Under Review',
    shortHi: 'जांच में',
    Icon: SearchCheck,
    badgeClasses: 'bg-sky-50 text-sky-700 border-sky-200',
    iconColor: 'text-sky-600',
    remarkBoxClasses: 'bg-sky-50/80 border-sky-200 text-sky-950',
    remarkHeadingClasses: 'text-sky-900',
    remarkIconColor: 'text-sky-600',
    defaultRemarkEn:
      'Your complaint has been verified and is currently under review by the Panchayat office.',
    defaultRemarkHi:
      'आपकी शिकायत सत्यापित हो चुकी है और पंचायत कार्यालय द्वारा जांच की जा रही है।',
    stepIndex: 2,
  },
  [STATUS_KEYS.SCHEDULED]: {
    key: STATUS_KEYS.SCHEDULED,
    labelEn: 'Scheduled / In Queue',
    labelHi: 'योजना में शामिल',
    shortEn: 'Scheduled / In Queue',
    shortHi: 'योजना में शामिल',
    Icon: CalendarClock,
    badgeClasses: 'bg-amber-50 text-amber-800 border-amber-200',
    iconColor: 'text-amber-600',
    remarkBoxClasses: 'bg-amber-50/80 border-amber-200 text-amber-950',
    remarkHeadingClasses: 'text-amber-900',
    remarkIconColor: 'text-amber-600',
    defaultRemarkEn:
      'This work has been added to the Panchayat queue and will be taken up based on budget/grant availability.',
    defaultRemarkHi:
      'इस कार्य को पंचायत की योजना/प्रतीक्षा सूची में शामिल किया गया है। बजट या अनुदान उपलब्ध होते ही कार्य प्रारंभ किया जाएगा।',
    stepIndex: 3,
  },
  [STATUS_KEYS.FORWARDED]: {
    key: STATUS_KEYS.FORWARDED,
    labelEn: 'Forwarded to Department',
    labelHi: 'विभाग को भेजा गया',
    shortEn: 'Forwarded to Department',
    shortHi: 'विभाग को भेजा गया',
    Icon: Forward,
    badgeClasses: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    iconColor: 'text-indigo-600',
    remarkBoxClasses: 'bg-indigo-50/80 border-indigo-200 text-indigo-950',
    remarkHeadingClasses: 'text-indigo-900',
    remarkIconColor: 'text-indigo-600',
    defaultRemarkEn:
      'This issue has been forwarded to the concerned department (e.g., JVVNL / PHED / PWD) for action.',
    defaultRemarkHi:
      'आवश्यक कार्रवाई के लिए इस शिकायत को संबंधित विभाग (जैसे JVVNL / PHED / PWD) को भेजा गया है।',
    stepIndex: 3,
  },
  [STATUS_KEYS.RESOLVED]: {
    key: STATUS_KEYS.RESOLVED,
    labelEn: 'Resolved',
    labelHi: 'समाधान हो गया',
    shortEn: 'Resolved',
    shortHi: 'समाधान हो गया',
    Icon: CheckCircle2,
    badgeClasses: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconColor: 'text-emerald-600',
    remarkBoxClasses: 'bg-emerald-50/80 border-emerald-200 text-emerald-950',
    remarkHeadingClasses: 'text-emerald-900',
    remarkIconColor: 'text-emerald-600',
    defaultRemarkEn: 'This complaint has been resolved by Gram Panchayat Sahari.',
    defaultRemarkHi: 'ग्राम पंचायत सहरी द्वारा इस शिकायत का समाधान कर दिया गया है।',
    stepIndex: 4,
  },
  [STATUS_KEYS.REJECTED]: {
    key: STATUS_KEYS.REJECTED,
    labelEn: 'Rejected',
    labelHi: 'अस्वीकृत',
    shortEn: 'Rejected',
    shortHi: 'अस्वीकृत',
    Icon: XCircle,
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200',
    iconColor: 'text-rose-600',
    remarkBoxClasses: 'bg-rose-50 border-rose-200 text-rose-950',
    remarkHeadingClasses: 'text-rose-900',
    remarkIconColor: 'text-rose-600',
    defaultRemarkEn: 'Please review the official note above for details.',
    defaultRemarkHi: 'कृपया विवरण के लिए ऊपर दी गई आधिकारिक टिप्पणी देखें।',
    stepIndex: 0,
  },
};

/**
 * Convert any canonical, legacy English, or Hindi status string into a standard STATUS_KEYS value.
 * Defaults safely to 'pending' so raw database keys are never shown to users.
 */
export const normalizeStatusKey = (rawStatus) => {
  if (!rawStatus) {
    return STATUS_KEYS.PENDING;
  }

  const trimmed = rawStatus.toString().trim();
  const lower = trimmed.toLowerCase();

  for (const [key, aliases] of Object.entries(STATUS_ALIAS_MAP)) {
    if (aliases.some((alias) => alias === lower || alias === trimmed)) {
      return key;
    }
  }

  return STATUS_KEYS.PENDING;
};

/**
 * Return localized display metadata for any complaint status string.
 */
export const getStatusMeta = (rawStatus, isHi = false) => {
  const key = normalizeStatusKey(rawStatus);
  const meta = STATUS_META[key] || STATUS_META[STATUS_KEYS.PENDING];

  return {
    ...meta,
    label: isHi ? meta.labelHi : meta.labelEn,
    shortLabel: isHi ? meta.shortHi : meta.shortEn,
    defaultRemark: isHi ? meta.defaultRemarkHi : meta.defaultRemarkEn,
  };
};

// The 5 active governance stages shown in Admin status dropdowns
export const ADMIN_STATUS_OPTIONS = [
  STATUS_KEYS.PENDING,
  STATUS_KEYS.UNDER_REVIEW,
  STATUS_KEYS.SCHEDULED,
  STATUS_KEYS.FORWARDED,
  STATUS_KEYS.RESOLVED,
];

// Return status options for a specific complaint (includes legacy 'rejected' if already set)
export const getStatusOptionsForComplaint = (currentStatus, isHi = false) => {
  const normalized = normalizeStatusKey(currentStatus);
  const keys =
    normalized === STATUS_KEYS.REJECTED
      ? [...ADMIN_STATUS_OPTIONS, STATUS_KEYS.REJECTED]
      : ADMIN_STATUS_OPTIONS;

  return keys.map((key) => {
    const meta = STATUS_META[key];
    return {
      value: key,
      label: isHi ? meta.labelHi : meta.labelEn,
    };
  });
};

// Filter chips displayed above the Admin complaint list
export const getAdminFilterChips = (isHi = false) => [
  { value: '', label: isHi ? 'सभी' : 'All' },
  { value: STATUS_KEYS.UNDER_REVIEW, label: isHi ? 'जांच में' : 'Under Review' },
  { value: STATUS_KEYS.SCHEDULED, label: isHi ? 'योजना में शामिल' : 'Scheduled / In Queue' },
  { value: STATUS_KEYS.FORWARDED, label: isHi ? 'विभाग को भेजा गया' : 'Forwarded to Department' },
  { value: STATUS_KEYS.RESOLVED, label: isHi ? 'समाधान हो गया' : 'Resolved' },
];

// Count statuses across a complaints array (used only as a fallback when stats API is unavailable)
export const computeStatsFromList = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const counts = {
    total: items.length,
    pending: 0,
    under_review: 0,
    scheduled: 0,
    forwarded: 0,
    resolved: 0,
    rejected: 0,
    inProgress: 0,
  };

  for (const item of items) {
    const key = normalizeStatusKey(item?.status);
    if (key === STATUS_KEYS.PENDING) {
      counts.pending++;
    } else if (key === STATUS_KEYS.UNDER_REVIEW) {
      counts.under_review++;
      counts.inProgress++;
    } else if (key === STATUS_KEYS.SCHEDULED) {
      counts.scheduled++;
      counts.inProgress++;
    } else if (key === STATUS_KEYS.FORWARDED) {
      counts.forwarded++;
      counts.inProgress++;
    } else if (key === STATUS_KEYS.RESOLVED) {
      counts.resolved++;
    } else if (key === STATUS_KEYS.REJECTED) {
      counts.rejected++;
    }
  }

  return counts;
};
