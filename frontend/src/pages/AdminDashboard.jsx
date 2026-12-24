import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, /* baki icons */ } from 'lucide-react';
import {
  Bell,
  LogOut,
  Filter,
  RefreshCw,
  Phone,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  Trash2,
  CheckCircle,
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
  MessageSquare,
  Languages,
  Activity,
  BarChart3,
  Flame,
  Building,
  TrendingUp,
  Download,
  Eye,
  X as XIcon,
  XCircle,
  ImageOff,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LanguageContext';
import { getStats, getComplaints, updateStatus, getWardInsights } from '../api/admin';
import { getNotices, createNotice, deleteNotice } from '../api/notices';
import { enrichNotice } from '../components/NoticeBoard';
import StatusBadge from '../components/ui/StatusBadge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import WardHeatmap from '../components/admin/WardHeatmap';

// WhatsApp support number (with India country code 91) for admin bug reports
const SUPPORT_WHATSAPP_NUMBER = '918955559539';

// Displays server-calculated village geofence status and optional Google Maps link (single active language).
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

  // Outside village radius (>= VILLAGE_RADIUS_KM, default 4 km)
  if (status === 'outside') {
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
        <span>🚩</span>
        <span>
          {isHi
            ? `गांव से बाहर (${distanceLabel} किमी)`
            : `Outside Village (${distanceLabel} km)`}
        </span>
      </span>
    );
  } else if (status === 'verified') {
    // Verified inside village boundary (< VILLAGE_RADIUS_KM, default 4 km)
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <span>✓</span>
        <span>
          {isHi
            ? `गांव के अंदर (${distanceLabel} किमी)`
            : `Inside Village (${distanceLabel} km)`}
        </span>
      </span>
    );
  } else {
    // Permission denied, unsupported device, or older complaint without GPS data
    badgeElement = (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
        <span>{isHi ? 'लोकेशन उपलब्ध नहीं' : 'Location Not Shared'}</span>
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
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap"
        >
          <MapPin className="w-3 h-3 shrink-0" />
          <span>{isHi ? 'मैप पर देखें' : 'View on Map'}</span>
          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
        </a>
      )}
    </div>
  );
};

// Lazy-load heavy chart & PDF export dependencies so dashboard shell renders instantly
const WardCharts = lazy(() => import('../components/admin/WardCharts'));
const ExportReportButton = lazy(() => import('../components/admin/ExportReportButton'));

const INITIAL_STATS = {
  total: 0,
  pending: 0,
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

const getCategoryDisplay = (cat, lang) => {
  if (!cat) return lang === 'hi' ? 'सामान्य' : 'General';
  const match = NOTICE_CATEGORIES.find((c) => c.id === cat || c.hi === cat || c.en === cat);
  if (match) return lang === 'hi' ? match.hi : match.en;
  if (cat.includes('खेल') || cat.toLowerCase().includes('sport') || cat.toLowerCase().includes('cricket')) return lang === 'hi' ? 'खेलकूद व युवा' : 'Sports & Youth';
  if (cat.includes('पानी') || cat.toLowerCase().includes('water')) return lang === 'hi' ? 'पानी / हैंडपंप' : 'Water / Handpump';
  if (cat.includes('बिजली') || cat.toLowerCase().includes('electric')) return lang === 'hi' ? 'बिजली / स्ट्रीट लाइट' : 'Electricity & Lights';
  if (cat.includes('सड़क') || cat.toLowerCase().includes('road')) return lang === 'hi' ? 'सड़क / नाली' : 'Road & Drainage';
  if (cat.includes('सफाई') || cat.toLowerCase().includes('sanitat')) return lang === 'hi' ? 'सफाई व्यवस्था' : 'Sanitation & Waste';
  if (cat.includes('अन्य') || cat.toLowerCase().includes('other')) return lang === 'hi' ? 'अन्य समस्या' : 'Other Complaint';
  return cat;
};

const AdminDashboard = () => {
  const { logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const isHi = lang === 'hi';
  const navigate = useNavigate();

  // Active Tab: 'complaints' or 'notices' or 'analytics'
  const [activeTab, setActiveTab] = useState('complaints');

  // Stats state (Stale-While-Revalidate with sessionStorage)
  const [stats, setStats] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_stats');
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return INITIAL_STATS;
  });
  const [loadingStats, setLoadingStats] = useState(false);

  // Complaints state (Stale-While-Revalidate with sessionStorage)
  const [complaints, setComplaints] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_complaints');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });
  const [loadingComplaints, setLoadingComplaints] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const selectedWard = wardFilter;
  const setSelectedWard = setWardFilter;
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
    } catch (e) {}
    return 0;
  });

  // Status edit inline state map { [complaintId]: { status, adminRemarks, saving: boolean } }
  const [editState, setEditState] = useState({});

  // Lightbox: holds image URL to show in full-screen overlay, null = closed
  const [selectedImage, setSelectedImage] = useState(null);

  // Mobile detail drawer: stores the open complaint ID so updates sync live from complaints[]
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const selectedComplaint = selectedComplaintId
    ? complaints.find((c) => (c._id || c.id) === selectedComplaintId) || null
    : null;

  // Lock background scroll and allow Escape key to close the mobile detail drawer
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

  // Notices state (Stale-While-Revalidate with sessionStorage)
  const [notices, setNotices] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_notices');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(enrichNotice);
      }
    } catch (e) {}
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
  // Which language tab is active in the notice form: 'hi' or 'en'
  const [noticeFormLang, setNoticeFormLang] = useState('hi');
  const [creatingNotice, setCreatingNotice] = useState(false);

  // Ward Analytics & Heatmap state (Stale-While-Revalidate with sessionStorage)
  const [analyticsData, setAnalyticsData] = useState(() => {
    try {
      const cached = sessionStorage.getItem('cached_admin_analytics');
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return {
      wardBreakdown: [],
      categoryDistribution: [],
      resolutionMetrics: {},
      criticalWard: 1,
    };
  });
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [syncNotice, setSyncNotice] = useState(false);

  // Cold start timer indicator
  useEffect(() => {
    let timer = null;
    if (loadingStats || loadingComplaints || loadingAnalytics) {
      timer = setTimeout(() => {
        setSyncNotice(true);
      }, 5000);
    } else {
      setSyncNotice(false);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [loadingStats, loadingComplaints, loadingAnalytics]);

  // Logout handler
  const handleLogout = () => {
    try {
      sessionStorage.removeItem('cached_admin_stats');
      sessionStorage.removeItem('cached_admin_complaints');
      sessionStorage.removeItem('cached_admin_notices');
      sessionStorage.removeItem('cached_admin_analytics');
    } catch (e) {}
    logout();
    toast.success(isHi ? 'आप सफलतापूर्वक लॉगआउट हो गए हैं' : 'Logged out successfully');
    navigate('/admin/login');
  };

  // Helper to dynamically calculate stats from full complaints list with case-insensitive matching
  const calculateStatsFromComplaints = (items) => {
    if (!Array.isArray(items) || items.length === 0) return null;
    const totalComplaints = items.length;
    const pendingCount = items.filter(
      (c) => c.status?.toLowerCase() === 'pending' || c.status === 'लंबित'
    ).length;
    const inProgressCount = items.filter(
      (c) =>
        ['in-progress', 'in_progress', 'in progress'].includes(c.status?.toLowerCase()) ||
        c.status === 'प्रगति पर'
    ).length;
    const resolvedCount = items.filter(
      (c) =>
        c.status?.toLowerCase() === 'resolved' ||
        c.status === 'समाधान पूर्ण' ||
        c.status === 'निस्तारित'
    ).length;
    const rejectedCount = items.filter(
      (c) => c.status?.toLowerCase() === 'rejected' || c.status === 'अस्वीकृत'
    ).length;

    return {
      total: totalComplaints,
      pending: pendingCount,
      inProgress: inProgressCount,
      resolved: resolvedCount,
      rejected: rejectedCount,
    };
  };

  // 1. Fetch Stats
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
          inProgress: Number(statsData.inProgress ?? statsData.in_progress ?? 0),
          resolved: Number(statsData.resolved ?? 0),
          rejected: Number(statsData.rejected ?? 0),
        };
        setStats(nextStats);
        try {
          sessionStorage.setItem('cached_admin_stats', JSON.stringify(nextStats));
        } catch (e) {}
        return;
      }
    } catch (err) {
      console.warn('Stats fetch notice:', err?.message);
    } finally {
      setLoadingStats(false);
    }

    // Dynamic Fallback: calculate from full complaints list if backend stats returned 0 or failed
    const listToCompute = fallbackList || complaints;
    if (listToCompute && listToCompute.length > 0) {
      const derived = calculateStatsFromComplaints(listToCompute);
      if (derived) {
        setStats(derived);
        try {
          sessionStorage.setItem('cached_admin_stats', JSON.stringify(derived));
        } catch (e) {}
      }
    }
  };

  // 2. Fetch Complaints (supports explicit overrides for immediate reactivity)
  const fetchComplaintsList = async (
    pageNumber = 1,
    wardOverride = null,
    statusOverride = null
  ) => {
    try {
      setLoadingComplaints(true);
      const params = {
        page: pageNumber,
        limit: 10,
      };

      const activeWard = wardOverride !== null ? wardOverride : selectedWard;
      const activeStatus = statusOverride !== null ? statusOverride : statusFilter;

      if (activeStatus) params.status = activeStatus;
      if (activeWard) params.wardNumber = activeWard;

      const data = await getComplaints(params);

      const items = Array.isArray(data)
        ? data
        : data?.complaints || data?.data || [];

      if (items.length > 0) {
        setComplaints(items);
        setTotalPages(data?.totalPages || data?.pages || 1);
        const count = data?.total || data?.pagination?.total || items.length;
        setTotalComplaints(count);

        if (!activeStatus && !activeWard && pageNumber === 1) {
          try {
            sessionStorage.setItem('cached_admin_complaints', JSON.stringify(items));
          } catch (e) {}
        }

        // If global stats haven't been loaded yet or are 0, dynamically derive if no filters active
        if (!activeStatus && !activeWard) {
          setStats((prev) => {
            if (prev.total === 0) {
              const derived = calculateStatsFromComplaints(items);
              if (derived) {
                try {
                  sessionStorage.setItem('cached_admin_stats', JSON.stringify(derived));
                } catch (e) {}
                return derived;
              }
            }
            return prev;
          });
        }
      } else {
        // If filter is active or page is beyond 1, it's normal to have 0 results
        if (activeStatus || activeWard || pageNumber > 1) {
          setComplaints([]);
          setTotalPages(1);
          setTotalComplaints(0);
        }
      }
    } catch (err) {
      console.warn('Complaints fetch notice:', err?.message);
      // Keep existing cached complaints if network failed during cold-start
    } finally {
      setLoadingComplaints(false);
    }
  };

  // 3. Fetch Notices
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
        } catch (e) {}
      }
    } catch (err) {
      console.warn('Notices fetch notice:', err?.message);
    } finally {
      setLoadingNotices(false);
    }
  };

  // Fetch Ward-Wise Analytics & Heatmap data
  const fetchWardAnalyticsData = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await getWardInsights();
      if (res?.data) {
        setAnalyticsData(res.data);
        try {
          sessionStorage.setItem('cached_admin_analytics', JSON.stringify(res.data));
        } catch (e) {}
      }
    } catch (err) {
      console.warn('Ward analytics fetch notice:', err?.message);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Mount: fetch stats, notices, and analytics
  useEffect(() => {
    fetchDashboardStats();
    fetchNoticesList();
    fetchWardAnalyticsData();
  }, []);

  // Reactive complaints fetching on selectedWard, statusFilter, page, or activeTab change
  useEffect(() => {
    if (activeTab === 'complaints' || activeTab === 'grievances') {
      fetchComplaintsList(page, selectedWard, statusFilter);
    }
  }, [selectedWard, statusFilter, page, activeTab]);

  // When clicking a ward card in heatmap, filter complaints by that ward & switch tab immediately
  const handleSelectWardFromHeatmap = (wardNumber) => {
    const wardStr = String(wardNumber);
    setSelectedWard(wardStr);
    setPage(1);
    setActiveTab('complaints');
    // Immediately trigger fetch with explicit ward number so table updates without delay
    fetchComplaintsList(1, wardStr, statusFilter);
    toast.success(
      lang === 'hi'
        ? `वार्ड ${wardNumber} की शिकायतें फ़िल्टर की गईं`
        : `Filtered complaints for Ward ${wardNumber}`
    );
  };

  // Update Status
  const handleStatusChange = (id, newStatus) => {
    setEditState((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        status: newStatus,
      },
    }));
  };

  const handleRemarksChange = (id, newRemarks) => {
    setEditState((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        adminRemarks: newRemarks,
      },
    }));
  };

  const handleSaveStatus = async (complaintItem) => {
    const id = complaintItem._id || complaintItem.id;
    const currentEdit = editState[id] || {};
    const statusToSave = currentEdit.status || complaintItem.status || 'Pending';
    const remarksToSave =
      currentEdit.adminRemarks !== undefined
        ? currentEdit.adminRemarks
        : complaintItem.adminRemarks || '';

    // Require a clear reason in adminRemarks whenever rejecting a complaint
    if (statusToSave === 'Rejected' && !remarksToSave.trim()) {
      toast.error(
        isHi
          ? 'अस्वीकृति का कारण लिखें'
          : 'Please provide a reason for rejection'
      );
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

      // Immediately update local complaints state
      const updatedComplaints = complaints.map((c) =>
        (c._id || c.id) === id
          ? { ...c, status: statusToSave, adminRemarks: remarksToSave }
          : c
      );
      setComplaints(updatedComplaints);

      // Clear edit state for this item
      setEditState((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });

      // Immediately re-fetch summary counters and analytics from backend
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

  // Create Notice
  const handleCreateNotice = async (e) => {
    e.preventDefault();
    const hiTitle = newNotice.titleHi.trim();
    const enTitle = newNotice.titleEn.trim();
    const hiDesc  = newNotice.descriptionHi.trim();
    const enDesc  = newNotice.descriptionEn.trim();

    // At minimum, one language's title+description must be filled
    if ((!hiTitle && !enTitle) || (!hiDesc && !enDesc)) {
      toast.error(isHi
        ? 'कृपया सूचना का शीर्षक और विवरण दोनों दर्ज करें।'
        : 'Please enter both the notice title and description');
      return;
    }

    // Derive primary `title` / `description` (Hindi preferred, fallback to English)
    const primaryTitle = hiTitle || enTitle;
    const primaryDesc  = hiDesc  || enDesc;

    const categoryObj  = NOTICE_CATEGORIES.find((c) => c.id === newNotice.category) || NOTICE_CATEGORIES[0];

    setCreatingNotice(true);
    try {
      await createNotice({
        title:         primaryTitle,
        description:   primaryDesc,
        titleHi:       hiTitle || primaryTitle,
        titleEn:       enTitle || primaryTitle,
        descriptionHi: hiDesc  || primaryDesc,
        descriptionEn: enDesc  || primaryDesc,
        category:      newNotice.category,
        categoryHi:    categoryObj.hi,
        categoryEn:    categoryObj.en,
        isImportant:   newNotice.isImportant,
      });
      toast.success(isHi ? 'नई सार्वजनिक सूचना सफलतापूर्वक प्रकाशित की गई!' : 'New notice published successfully!');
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
      const msg = err?.response?.data?.message || (isHi ? 'सूचना प्रकाशित करने में समस्या आई' : 'Failed to publish notice');
      toast.error(msg);
    } finally {
      setCreatingNotice(false);
    }
  };

  // Delete Notice
  const handleDeleteNotice = async (id) => {
    if (!window.confirm(isHi ? 'क्या आप वाकई इस सूचना को हटाना चाहते हैं?' : 'Are you sure you want to delete this notice?')) {
      return;
    }

    try {
      await deleteNotice(id);
      toast.success(isHi ? 'सूचना सफलतापूर्वक हटा दी गई' : 'Notice deleted successfully');
      setNotices((prev) => prev.filter((n) => (n._id || n.id) !== id));
      await fetchNoticesList();
    } catch (err) {
      console.warn('Delete notice error:', err);
      const msg = err?.response?.data?.message || (isHi ? 'सूचना हटाने में समस्या आई' : 'Failed to delete notice');
      toast.error(msg);
    }
  };

  // Filter Apply
  const handleApplyFilter = (e) => {
    e?.preventDefault();
    setPage(1);
    fetchComplaintsList(1, selectedWard, statusFilter);
  };

  const handleResetFilter = () => {
    setStatusFilter('');
    setSelectedWard('');
    setPage(1);
    fetchComplaintsList(1, '', '');
  };

  const handleStatClick = (targetStatus) => {
    setPage(1);
    if (targetStatus === '') {
      setStatusFilter('');
    } else if (statusFilter === targetStatus) {
      // Toggle off if already selected
      setStatusFilter('');
    } else {
      setStatusFilter(targetStatus);
    }
  };

  const formatDate = (dateString) => {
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

  // Pre-filled single-language WhatsApp link for admins to report technical issues
  const reportMessage = isHi
    ? 'नमस्ते, ग्राम पंचायत सहरी एडमिन पोर्टल में मुझे एक तकनीकी समस्या आई है। कृपया स्क्रीनशॉट देखें।'
    : 'Hello, I found a technical issue in the Gram Panchayat Sahari Admin Portal. Please see the attached screenshot.';
  const reportIssueWhatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(reportMessage)}`;

  return (
    <div className="w-full max-w-full overflow-x-hidden min-h-screen bg-slate-50 flex flex-col">
      {/* 1. Sleek Sticky Navbar with gradient accent strip */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-100">
        {/* Top gradient accent strip */}
        <div className="h-[2px] w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500" />

        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          {/* Left: Branding */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm border border-blue-100 shrink-0 select-none">
              {isHi ? 'प' : 'P'}
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-sm font-bold text-slate-800 tracking-tight truncate">
                {isHi ? 'पंचायत सहरी' : 'Gram Panchayat Sahari'}
              </h1>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-200 shrink-0">
                {isHi ? 'प्रशासन' : 'Admin'}
              </span>
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
              title={isHi ? 'Switch to English' : 'हिंदी में देखें'}
              aria-label={isHi ? 'Switch to English' : 'हिंदी में देखें'}
            >
              <Languages className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>{isHi ? 'English' : 'हिंदी'}</span>
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => {
                fetchDashboardStats();
                fetchComplaintsList(page);
                fetchNoticesList();
                fetchWardAnalyticsData();
                toast.success(isHi ? 'डेटा रीफ्रेश किया गया' : 'Data refreshed');
              }}
              disabled={loadingStats || loadingComplaints}
              className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              title={isHi ? 'डेटा रीफ्रेश करें' : 'Refresh Data'}
              aria-label={isHi ? 'डेटा रीफ्रेश करें' : 'Refresh Data'}
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${(loadingStats || loadingComplaints) ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              aria-label={isHi ? 'लॉगआउट' : 'Logout'}
              title={isHi ? 'लॉगआउट' : 'Logout'}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isHi ? 'लॉगआउट' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Streamlined Horizontal Navigation Tabs */}
      <div className="w-full bg-white border-b border-slate-200 px-3 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
          <button
            type="button"
            onClick={() => setActiveTab('complaints')}
            className={`shrink-0 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition-all inline-flex items-center gap-1.5 cursor-pointer ${(activeTab === 'complaints' || activeTab === 'grievances')
                ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-600'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{isHi ? 'शिकायतें' : 'Complaints'}</span>
            {totalComplaints > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                (activeTab === 'complaints' || activeTab === 'grievances') ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {totalComplaints}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`shrink-0 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition-all inline-flex items-center gap-1.5 cursor-pointer ${activeTab === 'analytics'
                ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-600'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>{isHi ? 'वार्ड एनालिटिक्स' : 'Ward Analytics'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notices')}
            className={`shrink-0 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition-all inline-flex items-center gap-1.5 cursor-pointer ${activeTab === 'notices'
                ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-600'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>{isHi ? 'सूचनाएं' : 'Notices'}</span>
            {notices.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'notices' ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}>
                {notices.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 3. Main Body Container */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-5 flex-1 space-y-3 sm:space-y-4">
        {/* Cold-Start Background Sync Notice */}
        {syncNotice && (
          <div className="bg-amber-50/90 border border-amber-200 text-amber-900 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2 min-w-0">
              <RefreshCw className="w-3.5 h-3.5 text-amber-700 animate-spin shrink-0" />
              <span className="truncate">
                {lang === 'hi'
                  ? 'सर्वर से कनेक्ट हो रहा है (कृपया प्रतीक्षा करें)...'
                  : 'Connecting to server (please wait)...'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                fetchDashboardStats();
                fetchComplaintsList(page);
                fetchWardAnalyticsData();
                fetchNoticesList();
              }}
              className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'पुनः प्रयास' : 'Retry'}
            </button>
          </div>
        )}

        <main className="w-full max-w-full">
          {/* ================= TAB 1: COMPLAINTS / GRIEVANCES ================= */}
          {(activeTab === 'complaints' || activeTab === 'grievances') && (
            <div className="space-y-3 sm:space-y-4 animate-fadeIn">
              {/* 1. Modern Civic Stats Bar Upgrade */}
              <div className="bg-white/90 backdrop-blur-xs rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(0,0,0,0.06)] p-2.5 sm:p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
                {/* Stat 1: Total */}
                <button
                  type="button"
                  onClick={() => handleStatClick('')}
                  className={`group relative col-span-2 sm:col-span-1 flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer border ${
                    statusFilter === ''
                      ? 'bg-slate-100/90 border-slate-300 ring-2 ring-slate-400/30 shadow-2xs'
                      : 'bg-slate-50/60 border-slate-200/60 hover:bg-slate-100/60'
                  }`}
                  title={isHi ? 'सभी शिकायतें देखें' : 'View all complaints'}
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 mb-1" />
                  <span className="text-base sm:text-lg font-bold text-slate-900 group-hover:scale-105 transition-transform">
                    {stats.total}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500">
                    {isHi ? 'कुल' : 'Total'}
                  </span>
                </button>

                {/* Stat 2: Pending */}
                <button
                  type="button"
                  onClick={() => handleStatClick('Pending')}
                  className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer bg-amber-50/70 border border-amber-200/60 ${
                    statusFilter === 'Pending'
                      ? 'ring-2 ring-amber-400 bg-amber-100/80 shadow-2xs'
                      : 'hover:bg-amber-100/50'
                  }`}
                  title={isHi ? 'लंबित शिकायतें फ़िल्टर करें' : 'Filter by Pending'}
                >
                  <Clock className="w-3.5 h-3.5 text-amber-500 mb-1" />
                  <span className="text-amber-600 font-bold text-base sm:text-lg group-hover:scale-105 transition-transform">
                    {stats.pending}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-amber-700">
                    {isHi ? 'लंबित' : 'Pending'}
                  </span>
                </button>

                {/* Stat 3: In Progress */}
                <button
                  type="button"
                  onClick={() => handleStatClick('In Progress')}
                  className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer bg-blue-50/70 border border-blue-200/60 ${
                    statusFilter === 'In Progress'
                      ? 'ring-2 ring-blue-400 bg-blue-100/80 shadow-2xs'
                      : 'hover:bg-blue-100/50'
                  }`}
                  title={isHi ? 'प्रगति पर शिकायतें फ़िल्टर करें' : 'Filter by In Progress'}
                >
                  <Clock className="w-3.5 h-3.5 text-blue-500 mb-1" />
                  <span className="text-blue-600 font-bold text-base sm:text-lg group-hover:scale-105 transition-transform">
                    {stats.inProgress}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-blue-700">
                    {isHi ? 'प्रगति' : 'In Progress'}
                  </span>
                </button>

                {/* Stat 4: Solved */}
                <button
                  type="button"
                  onClick={() => handleStatClick('Resolved')}
                  className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer bg-emerald-50/70 border border-emerald-200/60 ${
                    statusFilter === 'Resolved'
                      ? 'ring-2 ring-emerald-400 bg-emerald-100/80 shadow-2xs'
                      : 'hover:bg-emerald-100/50'
                  }`}
                  title={isHi ? 'पूर्ण शिकायतें फ़िल्टर करें' : 'Filter by Solved'}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mb-1" />
                  <span className="text-emerald-600 font-bold text-base sm:text-lg group-hover:scale-105 transition-transform">
                    {stats.resolved}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-emerald-700">
                    {isHi ? 'पूर्ण' : 'Solved'}
                  </span>
                </button>

                {/* Stat 5: Rejected */}
                <button
                  type="button"
                  onClick={() => handleStatClick('Rejected')}
                  className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer bg-rose-50/70 border border-rose-200/60 ${
                    statusFilter === 'Rejected'
                      ? 'ring-2 ring-rose-400 bg-rose-100/80 shadow-2xs'
                      : 'hover:bg-rose-100/50'
                  }`}
                  title={isHi ? 'अस्वीकृत शिकायतें फ़िल्टर करें' : 'Filter by Rejected'}
                >
                  <XCircle className="w-3.5 h-3.5 text-rose-500 mb-1" />
                  <span className="text-rose-600 font-bold text-base sm:text-lg group-hover:scale-105 transition-transform">
                    {stats.rejected ?? 0}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-rose-700">
                    {isHi ? 'अस्वीकृत' : 'Rejected'}
                  </span>
                </button>
              </div>

              {/* 2. Sleek Filter Bar */}
              <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs mb-4 overflow-hidden">
                <div className="px-4 py-2.5 flex items-center justify-between">
                  {/* Left side */}
                  <div className="flex items-center">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 mr-2.5">
                      <Filter className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-slate-800">
                      {isHi ? 'फ़िल्टर एवं खोज' : 'Filters & Search'}
                    </span>
                    {(statusFilter || wardFilter) && (
                      <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                        {isHi ? 'सक्रिय' : 'Active'}
                      </span>
                    )}
                  </div>

                  {/* Right side (Toggle Trigger Button) */}
                  <div className="flex items-center gap-1.5">
                    {(statusFilter || wardFilter) && (
                      <button
                        type="button"
                        onClick={handleResetFilter}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline px-2 py-1 cursor-pointer mr-0.5"
                      >
                        {isHi ? 'रीसेट' : 'Reset'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsFilterOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100/90 hover:bg-slate-200/70 text-slate-700 text-xs font-medium transition active:scale-95 cursor-pointer"
                    >
                      <span>
                        {isFilterOpen
                          ? (isHi ? 'छिपाएं' : 'Hide')
                          : (isHi ? 'फ़िल्टर' : 'Filter')}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isFilterOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Collapsible Form Body */}
                {isFilterOpen && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 animate-fadeIn">
                    <form onSubmit={handleApplyFilter} className="flex flex-col md:flex-row items-stretch md:items-end gap-2.5 sm:gap-3 pt-1">
                      {/* Status Dropdown */}
                      <div className="flex-1 min-w-0">
                        <label htmlFor="filter-status" className="block text-[11px] sm:text-xs font-semibold text-slate-700 mb-1">
                          {isHi ? 'स्थिति फ़िल्टर' : 'Filter by Status'}
                        </label>
                        <select
                          id="filter-status"
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                        >
                          <option value="">{isHi ? 'सभी स्थितियां' : 'All Status'}</option>
                          <option value="Pending">{isHi ? 'लंबित' : 'Pending'}</option>
                          <option value="In Progress">{isHi ? 'प्रगति पर' : 'In Progress'}</option>
                          <option value="Resolved">{isHi ? 'समाधान पूर्ण' : 'Resolved'}</option>
                          <option value="Rejected">{isHi ? 'अस्वीकृत' : 'Rejected'}</option>
                        </select>
                      </div>

                      {/* Ward Number Input */}
                      <div className="flex-1 min-w-0">
                        <label htmlFor="filter-ward" className="block text-[11px] sm:text-xs font-semibold text-slate-700 mb-1">
                          {isHi ? 'वार्ड संख्या (वार्ड 1-7)' : 'Ward Number (Ward 1-7)'}
                        </label>
                        <input
                          id="filter-ward"
                          type="number"
                          min="1"
                          max="7"
                          value={wardFilter}
                          onChange={(e) => setWardFilter(e.target.value)}
                          placeholder={isHi ? 'वार्ड 1-7 (उदा. 4)' : 'Ward 1-7 (e.g. 4)'}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-blue-900"
                        />
                      </div>

                      {/* Filter Buttons */}
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="submit"
                          className="flex-1 md:flex-none min-h-[38px] px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm shadow-xs flex items-center justify-center gap-1.5 focus:outline-none transition-all cursor-pointer active:scale-95"
                        >
                          <Filter className="w-3.5 h-3.5" />
                          <span>{isHi ? 'लागू करें' : 'Apply'}</span>
                        </button>

                        {(statusFilter || wardFilter) && (
                          <button
                            type="button"
                            onClick={handleResetFilter}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors cursor-pointer"
                          >
                            {isHi ? 'रीसेट' : 'Reset'}
                          </button>
                        )}
                      </div>
                    </form>
                  </div>
                )}
              </div>

            {/* Complaints Table Container (horizontally scrollable on mobile) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base sm:text-lg font-bold text-slate-800">
                  {isHi ? 'शिकायत निवारण सूची' : 'Complaint Redressal List'}
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  {isHi ? `कुल परिणाम: ${totalComplaints}` : `Total Results: ${totalComplaints}`}
                </span>
              </div>

              {loadingComplaints && complaints.length === 0 ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4, 5].map((idx) => (
                    <div key={idx} className="h-12 bg-slate-100 rounded-xl animate-pulse"></div>
                  ))}
                  <div className="flex items-center justify-center gap-2 pt-2 text-xs font-semibold text-slate-500">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                    <span>{isHi ? 'शिकायतें लोड हो रही हैं...' : 'Loading complaints...'}</span>
                  </div>
                </div>
              ) : complaints.length === 0 ? (
                <div className="p-12 text-center text-slate-500">
                  <AlertCircle className="w-12 h-12 mx-auto text-slate-400 mb-3" />
                  <p className="text-base font-bold">
                    {isHi ? 'कोई शिकायत उपलब्ध नहीं है' : 'No complaints available'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {isHi ? 'वर्तमान फ़िल्टर के अनुसार कोई रिकॉर्ड नहीं मिला।' : 'No records found matching current filters.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => fetchComplaintsList(page)}
                    className="mt-4 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isHi ? 'पुनः लोड करें' : 'Retry'}</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* ── Mobile Summary Cards (< md) ── */}
                  <div className="md:hidden p-3 bg-slate-50/60">
                    <div className="w-full max-w-[340px] mx-auto space-y-3">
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
                          onClick={() => setSelectedComplaintId(id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedComplaintId(id);
                            }
                          }}
                          className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden transition-all active:scale-[0.99] cursor-pointer hover:border-blue-300"
                        >
                          {/* Subtle Header: Tracking ID + Date */}
                          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50">
                            <span className="font-mono text-xs font-bold text-emerald-800 truncate">
                              #{item.trackingId || id}
                            </span>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                              {formatDate(item.createdAt)}
                            </span>
                          </div>

                          {/* Step-by-step labeled key-value rows */}
                          <div className="px-3.5 py-3 space-y-2.5 text-xs">
                            <div className="grid grid-cols-[100px_1fr] items-center gap-6">
                              <span className="text-slate-500 font-medium">
                                {isHi ? 'नाम' : 'Name'}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 truncate text-left">
                                {citizenName}
                              </span>
                            </div>

                            <div className="grid grid-cols-[100px_1fr] items-center gap-6">
                              <span className="text-slate-500 font-medium">
                                {isHi ? 'वार्ड' : 'Ward'}
                              </span>
                              <span className="justify-self-start inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-800 whitespace-nowrap">
                                {wardText}
                              </span>
                            </div>

                            <div className="grid grid-cols-[100px_1fr] items-center gap-6">
                              <span className="text-slate-500 font-medium">
                                {isHi ? 'स्थिति' : 'Status'}
                              </span>
                              <div className="justify-self-start">
                                <StatusBadge status={item.status} />
                              </div>
                            </div>

                            <div className="grid grid-cols-[100px_1fr] items-center gap-6">
                              <span className="text-slate-500 font-medium">
                                {isHi ? 'लोकेशन' : 'Location'}
                              </span>
                              <div className="justify-self-start">
                                <LocationBadge location={item.location} isHi={isHi} compact />
                              </div>
                            </div>
                          </div>

                          {/* Bottom Action Strip */}
                          <div className="px-3.5 py-2.5 bg-blue-50/50 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                            <span>{isHi ? 'विवरण व कार्रवाई देखें' : 'View Details'}</span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  </div>

                  {/* ── Desktop Table (≥ md) ── */}
                  <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[960px]">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'ट्रैकिंग आईडी' : 'Tracking ID'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'नागरिक नाम' : 'Citizen Name'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'फोन' : 'Phone'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'वार्ड' : 'Ward'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'लोकेशन' : 'Location'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'श्रेणी' : 'Category'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'फोटो' : 'Photo'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'दिनांक' : 'Date'}</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">{isHi ? 'स्थिति' : 'Status'}</th>
                        <th className="py-3 px-2.5 w-[205px] max-w-[215px] whitespace-nowrap">{isHi ? 'कार्रवाई एवं टिप्पणी' : 'Actions & Remarks'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {complaints.map((item) => {
                        const id = item._id || item.id;
                        const itemEdit = editState[id] || {};
                        const selectedStatus = itemEdit.status !== undefined ? itemEdit.status : item.status;
                        const currentRemarks = itemEdit.adminRemarks !== undefined ? itemEdit.adminRemarks : (item.adminRemarks || '');
                        const isSaving = itemEdit.saving;
                        const photoUrl = item.imageUrl || item.image || item.photoUrl || item.attachment;

                        return (
                          <tr key={id} className="hover:bg-slate-50/60 transition-colors">
                            {/* Tracking ID */}
                            <td className="py-3 px-2.5 font-mono font-bold text-emerald-800 whitespace-nowrap">
                              #{item.trackingId || id}
                            </td>

                            {/* Citizen Name */}
                            <td className="py-3 px-2.5 font-semibold text-slate-900">
                              {item.citizenName || item.name || (isHi ? 'गोपनीय' : 'Confidential')}
                            </td>

                            {/* Phone with Call Link */}
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              <a
                                href={`tel:${item.phone}`}
                                className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-mono font-medium underline"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.phone}</span>
                              </a>
                            </td>

                            {/* Ward */}
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              <span className="inline-flex items-center p-[3px] justify-center whitespace-nowrap rounded-md text-xs font-bold bg-slate-100 text-slate-800">
                                {isHi ? `वार्ड ${item.wardNumber ?? item.ward ?? 'अस्पष्ट'}` : `Ward ${item.wardNumber ?? item.ward ?? 'N/A'}`}
                              </span>
                            </td>

                            {/* Geofence Location Status & Map Link */}
                            <td className="py-3 px-2.5">
                              <LocationBadge location={item.location} isHi={isHi} />
                            </td>

                            {/* Category */}
                            <td className="py-3 px-2.5 text-xs font-semibold text-slate-700">
                              {getCategoryDisplay(item.category, lang)}
                            </td>

                            {/* Image Thumbnail / Lightbox Trigger */}
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              {photoUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedImage(photoUrl)}
                                  className="inline-flex items-center gap-1.5 group cursor-pointer"
                                  title={isHi ? 'फोटो देखें' : 'View Photo'}
                                >
                                  <img
                                    src={photoUrl}
                                    alt={isHi ? 'शिकायत फोटो' : 'Complaint Photo'}
                                    className="w-9 h-9 object-cover rounded-lg border border-slate-200 group-hover:scale-110 group-hover:shadow-md transition-all"
                                  />
                                  <span className="text-[11px] font-semibold text-blue-700 group-hover:text-blue-900 group-hover:underline transition-colors">
                                    {isHi ? 'देखें' : 'View'}
                                  </span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                  <ImageOff className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isHi ? 'उपलब्ध नहीं' : 'N/A'}</span>
                                </span>
                              )}
                            </td>

                            {/* Date */}
                            <td className="py-3 px-2.5 text-xs text-slate-500 whitespace-nowrap">
                              {formatDate(item.createdAt)}
                            </td>

                            {/* Status Badge */}
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              <StatusBadge status={item.status} />
                            </td>

                            {/* Compact Inline Actions & Remarks */}
                            <td className="py-3 px-2.5 w-[205px] max-w-[215px]">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={selectedStatus}
                                    onChange={(e) => handleStatusChange(id, e.target.value)}
                                    className="min-h-[34px] px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 flex-1 min-w-0 max-w-[120px]"
                                  >
                                    <option value="Pending">{isHi ? 'लंबित' : 'Pending'}</option>
                                    <option value="In Progress">{isHi ? 'प्रगति पर' : 'In Progress'}</option>
                                    <option value="Resolved">{isHi ? 'समाधान पूर्ण' : 'Resolved'}</option>
                                    <option value="Rejected">{isHi ? 'अस्वीकृत' : 'Rejected'}</option>
                                  </select>

                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSaveStatus(item)}
                                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-xs shadow-xs transition-colors focus:outline-none cursor-pointer shrink-0 whitespace-nowrap"
                                  >
                                    {isSaving ? '...' : (isHi ? 'सुरक्षित करें' : 'Save')}
                                  </button>
                                </div>

                                <textarea
                                  rows={1}
                                  value={currentRemarks}
                                  onChange={(e) => handleRemarksChange(id, e.target.value)}
                                  placeholder={
                                    selectedStatus === 'Rejected'
                                      ? (isHi ? 'अस्वीकृति का कारण लिखें...' : 'Reason for rejection...')
                                      : (isHi ? 'प्रशासनिक टिप्पणी लिखें...' : 'Add remarks...')
                                  }
                                  className={`w-full max-w-[200px] px-2 py-1 rounded-lg border text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 resize-none ${
                                    selectedStatus === 'Rejected'
                                      ? 'border-rose-300 focus:ring-rose-500'
                                      : 'border-slate-200 focus:ring-emerald-500'
                                  }`}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>{/* end hidden md:block desktop table */}
              </>
              )}

              {/* Pagination Controls */}
              <div className="p-4 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {isHi ? `पृष्ठ ${page} / ${totalPages || 1}` : `Page ${page} of ${totalPages || 1}`}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loadingComplaints}
                    onClick={() => {
                      const newP = Math.max(1, page - 1);
                      setPage(newP);
                      fetchComplaintsList(newP);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-slate-700 flex items-center gap-1 transition-colors touch-target-min cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{isHi ? 'पिछला' : 'Prev'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={page >= totalPages || loadingComplaints}
                    onClick={() => {
                      const newP = page + 1;
                      setPage(newP);
                      fetchComplaintsList(newP);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-slate-700 flex items-center gap-1 transition-colors touch-target-min cursor-pointer"
                  >
                    <span>{isHi ? 'अगला' : 'Next'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: WARD ANALYTICS & HEATMAP ================= */}
        {activeTab === 'analytics' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header / Sub-nav bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="w-full sm:w-auto">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 mb-1">
                  <h2 className="text-base sm:text-xl font-black text-slate-900 flex items-center gap-2">
                    <Activity className="w-5 h-5 sm:w-6 sm:h-6 text-blue-900 shrink-0" />
                    <span>{t.analyticsHeading}</span>
                  </h2>
                  <span className="self-start sm:self-auto inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
                    Wards 1–7
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500">
                  {t.analyticsSubtitle}
                </p>
              </div>

              {/* Action Buttons: Download PDF Report & Refresh */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
                <Suspense
                  fallback={
                    <button
                      type="button"
                      disabled
                      className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-blue-900/60 text-white text-xs sm:text-sm font-bold flex items-center gap-2 opacity-70 cursor-not-allowed"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{isHi ? 'रिपोर्ट लोड हो रही है...' : 'Loading PDF...'}</span>
                    </button>
                  }
                >
                  <ExportReportButton
                    analyticsData={analyticsData}
                    stats={stats}
                  />
                </Suspense>
                <button
                  type="button"
                  onClick={() => {
                    fetchWardAnalyticsData();
                    toast.success(isHi ? 'एनालिटिक्स रीफ्रेश किया गया' : 'Analytics refreshed');
                  }}
                  disabled={loadingAnalytics}
                  className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl text-slate-600 hover:text-blue-900 hover:bg-slate-100 border border-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors touch-target-min shrink-0 cursor-pointer"
                  title={isHi ? 'एनालिटिक्स रीफ्रेश करें' : 'Refresh Analytics'}
                >
                  <RefreshCw className={`w-4 h-4 shrink-0 ${loadingAnalytics ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{isHi ? 'रीफ्रेश' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {/* Top 5 KPI Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
              {/* Card 1: Total Wards */}
              <div className="min-w-0 bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">{t.kpiTotalWards}</span>
                  <Building className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-slate-900">7</div>
                <span className="text-[11px] text-slate-400 block mt-0.5 truncate">{isHi ? 'वार्ड 1 से 7 सक्रिय' : 'Wards 1 to 7 active'}</span>
              </div>

              {/* Card 2: Total Complaints */}
              <div className="min-w-0 bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">{isHi ? 'कुल शिकायतें' : 'TOTAL COMPLAINTS'}</span>
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-slate-900">
                  {analyticsData.resolutionMetrics?.totalAllComplaints || stats.total || 0}
                </div>
                <span className="text-[11px] text-slate-400 block mt-0.5 truncate">{isHi ? 'सभी 7 वार्डों से' : 'Across all 7 wards'}</span>
              </div>

              {/* Card 3: Overall Resolution Rate */}
              <div className="min-w-0 bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 truncate">{t.kpiOverallRate}</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-700">
                  {analyticsData.resolutionMetrics?.overallResolutionRate ?? 0}%
                </div>
                <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                  {analyticsData.resolutionMetrics?.totalResolvedAll || stats.resolved || 0} {isHi ? 'निस्तारित' : 'solved'}
                </span>
              </div>

              {/* Card 4: Critical Ward */}
              <div className="min-w-0 bg-rose-50/70 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-rose-200 shadow-xs">
                <div className="flex items-center justify-between text-rose-500 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 truncate">{t.kpiCriticalWard}</span>
                  <Flame className="w-4 h-4 text-rose-600 animate-pulse shrink-0" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-rose-700">
                  {isHi ? `वार्ड ${analyticsData.criticalWard || 1}` : `Ward ${analyticsData.criticalWard || 1}`}
                </div>
                <span className="text-[11px] text-rose-600 font-semibold block mt-0.5 truncate">{isHi ? 'अधिकतम लंबित मामले' : 'Most pending complaints'}</span>
              </div>

              {/* Card 5: Average Resolution Time */}
              <div className="min-w-0 bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs col-span-2 md:col-span-1">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">{t.kpiAvgDays}</span>
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <div className="flex items-baseline justify-between mt-1 sm:block">
                  <div className="text-xl sm:text-2xl font-black text-slate-900">
                    {analyticsData.resolutionMetrics?.averageResolutionDays || 2.4} <span className="text-xs font-normal text-slate-500">{t.kpiDaysUnit}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 block sm:mt-0.5 truncate">{isHi ? 'औसत समाधान अवधि' : 'Average time to solve'}</span>
                </div>
              </div>
            </div>

            {/* Ward Severity Heatmap */}
            <div className="bg-white p-3.5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs">
              <WardHeatmap
                wardBreakdown={analyticsData.wardBreakdown}
                criticalWard={analyticsData.criticalWard}
                selectedWard={wardFilter}
                onSelectWard={handleSelectWardFromHeatmap}
              />
            </div>

            {/* Ward Visual Charts (Clustered Bar + Category Donut) */}
            <Suspense
              fallback={
                <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                  <div className="w-8 h-8 border-3 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                  <p className="text-xs font-semibold text-slate-500">
                    {lang === 'hi' ? 'एनालिटिक्स चार्ट लोड हो रहे हैं...' : 'Loading analytics charts...'}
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 animate-fadeIn">
            {/* Left: Create Notice Form */}
            <div className="lg:col-span-1 bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs h-fit">
              <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-pink-600" />
                <span>{isHi ? 'नई सार्वजनिक सूचना बनाएं' : 'Publish Notice'}</span>
              </h3>

              <form onSubmit={handleCreateNotice} className="space-y-4">
                {/* Category */}
                <div>
                  <label htmlFor="notice-cat" className="block text-xs font-bold text-slate-700 mb-1">
                    {isHi ? 'श्रेणी चुनें' : 'Notice Category'}
                  </label>
                  <select
                    id="notice-cat"
                    value={newNotice.category}
                    onChange={(e) => setNewNotice({ ...newNotice, category: e.target.value })}
                    className="w-full min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
                  >
                    {NOTICE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isHi ? c.hi : c.en}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bilingual Tab Switcher */}
                <div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-3 w-fit">
                    <button
                      type="button"
                      onClick={() => setNoticeFormLang('hi')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        noticeFormLang === 'hi'
                          ? 'bg-white text-pink-600 shadow-sm border border-slate-200'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      हिंदी
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoticeFormLang('en')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        noticeFormLang === 'en'
                          ? 'bg-white text-pink-600 shadow-sm border border-slate-200'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      English
                    </button>
                  </div>

                  {/* Hindi fields */}
                  {noticeFormLang === 'hi' && (
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="notice-title-hi" className="block text-xs font-bold text-slate-700 mb-1">
                          सूचना शीर्षक (हिंदी) <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="notice-title-hi"
                          type="text"
                          value={newNotice.titleHi}
                          onChange={(e) => setNewNotice({ ...newNotice, titleHi: e.target.value })}
                          placeholder="सूचना का विषय या शीर्षक"
                          className="w-full min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="notice-desc-hi" className="block text-xs font-bold text-slate-700 mb-1">
                          सूचना विवरण (हिंदी) <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          id="notice-desc-hi"
                          rows={4}
                          value={newNotice.descriptionHi}
                          onChange={(e) => setNewNotice({ ...newNotice, descriptionHi: e.target.value })}
                          placeholder="सूचना का विवरण, समय-सारणी या आवश्यक निर्देश लिखें"
                          className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* English fields */}
                  {noticeFormLang === 'en' && (
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="notice-title-en" className="block text-xs font-bold text-slate-700 mb-1">
                          Notice Title (English)
                        </label>
                        <input
                          id="notice-title-en"
                          type="text"
                          value={newNotice.titleEn}
                          onChange={(e) => setNewNotice({ ...newNotice, titleEn: e.target.value })}
                          placeholder="Notice title or subject"
                          className="w-full min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="notice-desc-en" className="block text-xs font-bold text-slate-700 mb-1">
                          Notice Details (English)
                        </label>
                        <textarea
                          id="notice-desc-en"
                          rows={4}
                          value={newNotice.descriptionEn}
                          onChange={(e) => setNewNotice({ ...newNotice, descriptionEn: e.target.value })}
                          placeholder="Provide clear announcement details, schedule, or instructions"
                          className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Bilingual fill hint */}
                  <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-pink-500 shrink-0"></span>
                    {isHi
                      ? 'दोनों भाषाओं में भरें — जो भाषा नागरिक चुनें, वही दिखेगी।'
                      : 'Fill both languages — citizens will see the one they select.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    id="notice-important"
                    type="checkbox"
                    checked={newNotice.isImportant}
                    onChange={(e) => setNewNotice({ ...newNotice, isImportant: e.target.checked })}
                    className="w-4 h-4 rounded text-pink-500 focus:ring-pink-500 border-slate-300 cursor-pointer"
                  />
                  <label htmlFor="notice-important" className="text-xs font-bold text-slate-700 cursor-pointer">
                    {isHi ? '⚠️ अति महत्वपूर्ण सूचना (High Priority)' : '⚠️ High Priority Notice'}
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={creatingNotice}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-pink-500 hover:bg-pink-600 disabled:bg-pink-300 text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 touch-target-min cursor-pointer"
                >
                  {creatingNotice ? (
                    <span>{isHi ? 'प्रकाशित कर रहे हैं...' : 'Publishing...'}</span>
                  ) : (
                    <>
                      <PlusCircle className="w-4 h-4" />
                      <span>{isHi ? 'सूचना प्रकाशित करें' : 'Publish Notice'}</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Right: Existing Notices List */}
            <div className="lg:col-span-2 space-y-3 sm:space-y-4">
              <div className="bg-white p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                <h3 className="text-base sm:text-lg font-bold text-slate-800">
                  {isHi ? 'सक्रिय सूचनाएँ' : 'Active Notices'}
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  {isHi ? `कुल: ${notices.length}` : `Total: ${notices.length}`}
                </span>
              </div>

              {loadingNotices && notices.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="h-20 bg-slate-100 rounded-xl animate-pulse"></div>
                  ))}
                  <div className="flex items-center justify-center gap-2 pt-2 text-xs font-semibold text-slate-500">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                    <span>{isHi ? 'सूचनाएं लोड हो रही हैं...' : 'Loading notices...'}</span>
                  </div>
                </div>
              ) : notices.length === 0 ? (
                <div className="bg-white p-8 sm:p-10 rounded-xl sm:rounded-2xl border border-slate-200 text-center text-slate-500">
                  <Bell className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                  <p className="font-bold">{isHi ? 'कोई सूचना प्रकाशित नहीं है' : 'No notices published'}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {isHi ? 'बाईं ओर दिए गए फॉर्म से नई सूचना जोड़ें।' : 'Add a new notice using the form on the left.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notices.map((rawNotice) => {
                    const n = enrichNotice(rawNotice);
                    const noticeId = n._id || n.id;
                    return (
                      <div
                        key={noticeId}
                        className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            {n.isImportant && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
                                {isHi ? '⚠️ अति महत्वपूर्ण' : '⚠️ High Priority'}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-pink-100 text-pink-800 border border-pink-200">
                              {isHi ? (n.categoryHi || getCategoryDisplay(n.category, lang)) : (n.categoryEn || getCategoryDisplay(n.category, lang))}
                            </span>
                            <span className="text-xs text-slate-400">
                              {formatDate(n.createdAt)}
                            </span>
                          </div>

                          <h4 className="text-base font-bold text-slate-900">
                            {isHi ? (n.titleHi || n.title) : (n.titleEn || n.title)}
                          </h4>
                          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                            {isHi ? (n.descriptionHi || n.description || n.content) : (n.descriptionEn || n.description || n.content)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteNotice(noticeId)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold flex items-center gap-1.5 transition-colors touch-target-min cursor-pointer"
                          title={isHi ? 'सूचना हटाएं' : 'Delete notice'}
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Admin-only Support Bottom Bar */}
      <footer className="mt-auto w-full bg-white border-t border-slate-200 px-4 py-3">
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
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold tracking-tight bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-all duration-200 shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{isHi ? 'समस्या की रिपोर्ट करें' : 'Report an Issue'}</span>
          </a>
        </div>
      </footer>

      {/* ── Mobile Complaint Detail Bottom Drawer / Modal ── */}
      {selectedComplaint && (() => {
        const detailId = selectedComplaint._id || selectedComplaint.id;
        const detailEdit = editState[detailId] || {};
        const detailStatus = detailEdit.status !== undefined ? detailEdit.status : selectedComplaint.status;
        const detailRemarks = detailEdit.adminRemarks !== undefined ? detailEdit.adminRemarks : (selectedComplaint.adminRemarks || '');
        const detailSaving = detailEdit.saving;
        const detailPhoto =
          selectedComplaint.imageUrl ||
          selectedComplaint.image ||
          selectedComplaint.photoUrl ||
          selectedComplaint.attachment;
        const detailCitizenName =
          selectedComplaint.citizenName ||
          selectedComplaint.name ||
          (isHi ? 'गोपनीय' : 'Confidential');
        const detailWardText = isHi
          ? `वार्ड ${selectedComplaint.wardNumber ?? selectedComplaint.ward ?? '—'}`
          : `Ward ${selectedComplaint.wardNumber ?? selectedComplaint.ward ?? '—'}`;

        return (
          <div
            className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={isHi ? 'शिकायत विवरण' : 'Complaint Details'}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedComplaintId(null);
            }}
          >
            <div
              className="relative w-full sm:max-w-lg max-h-[90%] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Pinned Drawer Header */}
              <div className="shrink-0 px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {isHi ? 'शिकायत विवरण' : 'Complaint Details'}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                    #{selectedComplaint.trackingId || detailId} • {formatDate(selectedComplaint.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedComplaintId(null)}
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                  aria-label={isHi ? 'बंद करें' : 'Close'}
                >
                  <XIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Drawer Content */}
              <div
                className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-white touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                {/* 1. Citizen, Ward & Status */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500 font-medium">{isHi ? 'नाम' : 'Name'}</span>
                    <span className="text-sm font-bold text-slate-900 text-right">{detailCitizenName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500 font-medium">{isHi ? 'वार्ड' : 'Ward'}</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-white border border-slate-200 text-slate-800">
                      {detailWardText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500 font-medium">{isHi ? 'स्थिति' : 'Status'}</span>
                    <StatusBadge status={selectedComplaint.status} />
                  </div>
                </div>

                {/* 2. Phone & Call Action */}
                <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500">
                      {isHi ? 'फोन' : 'Phone'}
                    </p>
                    <a
                      href={`tel:+91${selectedComplaint.phone}`}
                      className="text-sm font-mono font-bold text-slate-900 hover:underline block truncate"
                    >
                      {selectedComplaint.phone}
                    </a>
                  </div>
                  <a
                    href={`tel:+91${selectedComplaint.phone}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>{isHi ? 'कॉल करें' : 'Call'}</span>
                  </a>
                </div>

                {/* 3. Issue Category & Description */}
                <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-500 font-medium shrink-0">
                      {isHi ? 'श्रेणी' : 'Category'}
                    </span>
                    <span className="font-bold text-slate-800 text-right">
                      {getCategoryDisplay(selectedComplaint.category, lang)}
                    </span>
                  </div>
                  {selectedComplaint.description && (
                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-[11px] font-semibold text-slate-500 mb-1">
                        {isHi ? 'विवरण' : 'Description'}
                      </p>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {selectedComplaint.description}
                      </p>
                    </div>
                  )}
                </div>

                {/* 4. Location Status & Google Maps Link */}
                <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {isHi ? 'लोकेशन' : 'Location'}
                  </p>
                  <LocationBadge location={selectedComplaint.location} isHi={isHi} />
                </div>

                {/* 5. Complaint Photo */}
                <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {isHi ? 'फोटो' : 'Photo'}
                  </p>
                  {detailPhoto ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={detailPhoto}
                        alt={isHi ? 'शिकायत फोटो' : 'Complaint Photo'}
                        className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0 cursor-pointer"
                        onClick={() => setSelectedImage(detailPhoto)}
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedImage(detailPhoto)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-colors cursor-pointer"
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

                {/* 6. Status Update, Remarks & Save */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div>
                    <label
                      htmlFor="mobile-detail-status"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      {isHi ? 'स्थिति बदलें' : 'Update Status'}
                    </label>
                    <select
                      id="mobile-detail-status"
                      value={detailStatus}
                      onChange={(e) => handleStatusChange(detailId, e.target.value)}
                      disabled={detailSaving}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                    >
                      <option value="Pending">{isHi ? 'लंबित' : 'Pending'}</option>
                      <option value="In Progress">{isHi ? 'प्रगति पर' : 'In Progress'}</option>
                      <option value="Resolved">{isHi ? 'समाधान पूर्ण' : 'Resolved'}</option>
                      <option value="Rejected">{isHi ? 'अस्वीकृत' : 'Rejected'}</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mobile-detail-remarks"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      {detailStatus === 'Rejected'
                        ? (isHi ? 'अस्वीकृति का कारण' : 'Reason for Rejection')
                        : (isHi ? 'प्रशासनिक टिप्पणी' : 'Remarks')}
                    </label>
                    <textarea
                      id="mobile-detail-remarks"
                      rows={3}
                      value={detailRemarks}
                      onChange={(e) => handleRemarksChange(detailId, e.target.value)}
                      placeholder={
                        detailStatus === 'Rejected'
                          ? (isHi ? 'अस्वीकृति का कारण लिखें...' : 'Enter reason for rejection...')
                          : (isHi ? 'प्रशासनिक टिप्पणी लिखें...' : 'Add remarks...')
                      }
                      disabled={detailSaving}
                      className={`w-full px-3 py-2 rounded-xl border bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                        detailStatus === 'Rejected'
                          ? 'border-rose-300 focus:ring-rose-500'
                          : 'border-slate-300 focus:ring-emerald-500'
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={detailSaving}
                    onClick={() => handleSaveStatus(selectedComplaint)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-sm shadow-xs transition-colors cursor-pointer"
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
      })()}

      {/* ── Image Lightbox Overlay ── */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-sm"
          onClick={() => setSelectedImage(null)}
          onKeyDown={(e) => { if (e.key === 'Escape') setSelectedImage(null); }}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? 'शिकायत फोटो देखें' : 'View complaint photo'}
        >
          {/* Close button */}
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            className="absolute top-4 right-4 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/30 text-white transition-colors cursor-pointer"
            aria-label={isHi ? 'बंद करें' : 'Close'}
          >
            <XIcon className="w-5 h-5" />
          </button>

          {/* Image */}
          <img
            src={selectedImage}
            alt={isHi ? 'शिकायत साक्ष्य फोटो' : 'Complaint evidence photo'}
            className="max-h-[85vh] max-w-[90vw] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Bottom hint */}
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-xs text-white/60 select-none whitespace-nowrap">
            {isHi ? 'बाहर क्लिक करें या Esc दबाएं — बंद करें' : 'Click outside or press Esc to close'}
          </p>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
