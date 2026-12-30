import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Send,
  Sparkles,
  KeyRound,
  Check,
  Edit2,
  Copy,
  Download,
  Landmark,
  MapPin,
  Mic,
  MicOff,
  Square,
  User,
  Phone,
  Mail,
  Droplets,
  Zap,
  Route,
  Brush,
  ClipboardList,
  UploadCloud,
  ShieldCheck,
  ThumbsUp,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import html2canvas from 'html2canvas';
import confetti from 'canvas-confetti';
import { auth } from '../config/firebase';
import {
  submitComplaint,
  getSimilarComplaints,
  supportComplaint,
  parseVoiceComplaint,
} from '../api/complaints';
import { generateAiDescription } from '../api/ai';
import { useLang } from '../context/LanguageContext';
import StatusBadge from './ui/StatusBadge';

// Form defaults, validation limits, and OTP configuration
const TOTAL_WARDS = 7;
const WARDS = Array.from({ length: TOTAL_WARDS }, (_, index) => index + 1);
const PHONE_REGEX = /^[6-9]\d{9}$/;
const OTP_LENGTH = 6;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const ALLOW_DEV_OTP = import.meta.env.VITE_ALLOW_DEV_OTP === 'true';
const DEV_MODE_OTP_CODE = '123456';
const DEV_OTP_RESEND_COOLDOWN_SECONDS = 30;
const MIN_NAME_LENGTH = 3;
const MIN_DESCRIPTION_LENGTH = 10;
const MAX_IMAGE_SIZE_MB = 10;
const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;
const ALLOWED_IMAGE_MIME_PREFIX = 'image/';
const COMPRESSED_IMAGE_MAX_WIDTH = 1200;
const COMPRESSED_IMAGE_MAX_HEIGHT = 1200;
const COMPRESSED_IMAGE_QUALITY = 0.7;
const COMPRESSED_IMAGE_FALLBACK_QUALITY = 0.55;
const COMPRESSED_IMAGE_TARGET_MAX_BYTES = 500 * 1024; // ~500 KB target ceiling
const DESKTOP_BREAKPOINT_PX = 640;
const OTP_AUTOFOCUS_DELAY_MS = 150;
const COPY_FEEDBACK_DURATION_MS = 2500;
const RECEIPT_DOWNLOAD_SCALE = 2;

// Initial high-accuracy GPS options (15s timeout gives mobile GPS time to lock)
const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 30000,
};

// Fallback options used once automatically if the high-accuracy request times out
const GEOLOCATION_FALLBACK_OPTIONS = {
  enableHighAccuracy: false,
  timeout: 15000,
  maximumAge: 60000,
};

// Return a single-language message for a GeolocationPositionError code
const getGeolocationErrorMessage = (errorCode, isHi) => {
  if (errorCode === 1) {
    if (isHi) {
      return 'लोकेशन अनुमति अस्वीकार की गई। कृपया ब्राउज़र सेटिंग्स में लोकेशन अनुमति दें और पुनः प्रयास करें।';
    }
    return 'Location permission denied. Please allow location access in your browser settings and try again.';
  }

  if (errorCode === 3) {
    if (isHi) {
      return 'लोकेशन प्राप्त करने में अधिक समय लग रहा है। कृपया पुनः प्रयास करें।';
    }
    return 'Location request timed out. Please try again.';
  }

  // Code 2 (POSITION_UNAVAILABLE) or unsupported/unknown error
  if (isHi) {
    return 'लोकेशन प्राप्त नहीं हो सकी। कृपया डिवाइस का GPS / Location चालू करें और पुनः प्रयास करें।';
  }
  return 'Unable to fetch location. Please ensure device GPS / Location is turned on and try again.';
};

const INITIAL_FORM_DATA = {
  name: '',
  phone: '',
  ward: '',
  category: '',
  description: '',
  email: '',
};

const DEV_OTP_ERROR_CODES = [
  'auth/billing-not-enabled',
  'auth/operation-not-allowed',
  'auth/quota-exceeded',
  'auth/too-many-requests',
  'auth/internal-error',
];

const DEV_OTP_TOAST_STYLE = {
  background: '#064e3b',
  color: '#ecfdf5',
  fontWeight: '600',
  borderRadius: '12px',
  border: '1px solid #10b981',
};

const INPUT_ERROR_CLASSES =
  'border-red-400 bg-red-50/30 focus:border-red-500 focus:ring-4 focus:ring-red-500/10';
const INPUT_DEFAULT_CLASSES =
  'border-slate-200/90 bg-white hover:border-slate-300 focus:border-[#0F172A] focus:ring-4 focus:ring-slate-900/5';

// Return localized complaint categories with crisp Lucide icons and muted semantic accents
const getCategories = (lang) => {
  const isHi = lang === 'hi';
  return [
    {
      id: 'पानी / हैंडपंप',
      label: isHi ? 'पानी / हैंडपंप' : 'Water / Handpump',
      Icon: Droplets,
      iconBg: 'bg-sky-50 text-sky-600 border-sky-200/70',
      activeIconBg: 'bg-sky-600 text-white border-sky-600',
      sublabel: isHi ? 'पेयजल एवं जल आपूर्ति' : 'Water Supply',
    },
    {
      id: 'बिजली / स्ट्रीट लाइट',
      label: isHi ? 'बिजली / स्ट्रीट लाइट' : 'Electricity / Streetlight',
      Icon: Zap,
      iconBg: 'bg-amber-50 text-amber-600 border-amber-200/70',
      activeIconBg: 'bg-amber-500 text-white border-amber-500',
      sublabel: isHi ? 'विद्युत एवं प्रकाश' : 'Electricity & Lights',
    },
    {
      id: 'सड़क / नाली',
      label: isHi ? 'सड़क / नाली' : 'Road / Drainage',
      Icon: Route,
      iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-200/70',
      activeIconBg: 'bg-indigo-600 text-white border-indigo-600',
      sublabel: isHi ? 'सड़क एवं जल निकासी' : 'Roads & Drainage',
    },
    {
      id: 'सफाई व्यवस्था',
      label: isHi ? 'सफाई व्यवस्था' : 'Sanitation & Cleanliness',
      Icon: Brush,
      iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
      activeIconBg: 'bg-emerald-600 text-white border-emerald-600',
      sublabel: isHi ? 'कचरा एवं स्वच्छता' : 'Sanitation & Waste',
    },
    {
      id: 'अन्य',
      label: isHi ? 'अन्य समस्या' : 'Other Problem',
      Icon: ClipboardList,
      iconBg: 'bg-slate-100 text-slate-600 border-slate-200/80',
      activeIconBg: 'bg-[#0F172A] text-white border-[#0F172A]',
      sublabel: isHi ? 'अन्य सामान्य विषय' : 'Other General Issues',
    },
  ];
};

// Check whether a Firebase OTP error should fall back to Dev Mode (only when VITE_ALLOW_DEV_OTP === 'true')
const isDevOtpFallbackError = (error) => {
  if (!ALLOW_DEV_OTP) {
    return false;
  }

  if (error && DEV_OTP_ERROR_CODES.includes(error.code)) {
    return true;
  }

  if (error && error.message && error.message.toLowerCase().includes('billing')) {
    return true;
  }

  return false;
};

// Build a user-friendly error message when sending an SMS OTP fails
const getSendOtpErrorMessage = (error, isHi) => {
  if (error && error.code === 'auth/invalid-phone-number') {
    return isHi ? 'अमान्य मोबाइल नंबर दर्ज किया गया है।' : 'Invalid phone number format.';
  }

  if (error && error.code === 'auth/too-many-requests') {
    return isHi
      ? 'बहुत अधिक OTP अनुरोध किए गए हैं। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
      : 'Too many OTP requests. Please try again later.';
  }

  if (error && error.code === 'auth/quota-exceeded') {
    return isHi
      ? 'दैनिक SMS OTP सीमा समाप्त हो गई है। कृपया बाद में प्रयास करें।'
      : 'SMS OTP quota exceeded. Please try again later.';
  }

  if (error && (error.code === 'auth/billing-not-enabled' || error.code === 'auth/operation-not-allowed')) {
    return isHi
      ? 'Firebase Phone Authentication सक्षम नहीं है। कृपया प्रशासन से संपर्क करें।'
      : 'Firebase Phone Authentication is not enabled. Please contact the administrator.';
  }

  if (error && error.code === 'auth/captcha-check-failed') {
    return isHi
      ? 'reCAPTCHA सत्यापन विफल हुआ। कृपया पेज रीफ्रेश कर पुनः प्रयास करें।'
      : 'reCAPTCHA verification failed. Please refresh and try again.';
  }

  if (error && error.message) {
    return error.message;
  }

  if (isHi) {
    return 'OTP भेजने में विफल। कृपया पुनः प्रयास करें।';
  }
  return 'Failed to send OTP. Please try again.';
};

// Build a user-friendly error message when verifying an SMS OTP fails
const getVerifyOtpErrorMessage = (error, isHi) => {
  if (error && error.code === 'auth/invalid-verification-code') {
    if (isHi) {
      return 'गलत OTP कोड। कृपया SMS में प्राप्त 6-अंकीय कोड दर्ज करें।';
    }
    return 'Invalid OTP code. Please re-check the SMS code.';
  }

  if (error && error.code === 'auth/code-expired') {
    if (isHi) {
      return 'OTP की समय सीमा समाप्त हो गई है। कृपया पुनः नया OTP भेजें।';
    }
    return 'OTP expired. Please request a new OTP.';
  }

  if (error && error.message) {
    return error.message;
  }

  if (isHi) {
    return 'गलत OTP कोड। कृपया सही कोड दर्ज करें।';
  }
  return 'Invalid OTP code. Please enter the correct code.';
};

// Replace the original file extension with .jpg for compressed JPEG output
const replaceExtensionWithJpg = (filename) => {
  if (!filename) {
    return `photo-${Date.now()}.jpg`;
  }

  const lastDotIndex = filename.lastIndexOf('.');
  if (lastDotIndex === -1) {
    return `${filename}.jpg`;
  }

  return `${filename.slice(0, lastDotIndex)}.jpg`;
};

// Resize dimensions while preserving aspect ratio; never upscale smaller images
const calculateResizedDimensions = (width, height, maxWidth, maxHeight) => {
  if (width <= maxWidth && height <= maxHeight) {
    return { width, height };
  }

  const widthRatio = maxWidth / width;
  const heightRatio = maxHeight / height;
  const scale = Math.min(widthRatio, heightRatio);

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

// Load an object URL into an Image element so it can be drawn onto a canvas
const loadImageElement = (objectUrl) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for compression'));
    img.src = objectUrl;
  });
};

// Export a canvas element to a JPEG Blob at the requested quality
const canvasToJpegBlob = (canvas, quality) => {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas JPEG export failed'));
        }
      },
      'image/jpeg',
      quality
    );
  });
};

// Compress a phone photo client-side using HTML5 <canvas> and export as JPEG.
// Falls back to the original file if compression produces a larger file.
const compressImage = async (
  file,
  {
    maxWidth = COMPRESSED_IMAGE_MAX_WIDTH,
    maxHeight = COMPRESSED_IMAGE_MAX_HEIGHT,
    quality = COMPRESSED_IMAGE_QUALITY,
  } = {}
) => {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const sourceWidth = img.naturalWidth || img.width;
    const sourceHeight = img.naturalHeight || img.height;
    const { width, height } = calculateResizedDimensions(
      sourceWidth,
      sourceHeight,
      maxWidth,
      maxHeight
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    // Fill a white backdrop so transparent PNGs do not turn black as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let bestBlob = await canvasToJpegBlob(canvas, quality);

    // Try one more pass at lower quality if the photo is still over ~500 KB
    if (
      bestBlob.size > COMPRESSED_IMAGE_TARGET_MAX_BYTES &&
      quality > COMPRESSED_IMAGE_FALLBACK_QUALITY
    ) {
      const secondPassBlob = await canvasToJpegBlob(
        canvas,
        COMPRESSED_IMAGE_FALLBACK_QUALITY
      );
      if (secondPassBlob.size < bestBlob.size) {
        bestBlob = secondPassBlob;
      }
    }

    // Keep the original file if the compressed output is not smaller
    if (bestBlob.size >= file.size) {
      return file;
    }

    const compressedName = replaceExtensionWithJpg(file.name);
    return new File([bestBlob], compressedName, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    // Always free the temporary object URL after load or error
    URL.revokeObjectURL(objectUrl);
  }
};

// Convert an image File into a base64 data URL string for the AI Vision endpoint
const readFileAsDataUrl = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (err) => reject(err);
  });
};

// Build the multipart FormData payload using the exact field names expected by the backend.
// Only raw latitude/longitude are sent; distance and status flags are computed on the server.
const buildComplaintFormData = (formData, imageFile, locationCoords) => {
  const payload = new FormData();
  payload.append('citizenName', formData.name.trim());
  payload.append('phone', formData.phone.trim());
  payload.append('wardNumber', String(formData.ward));
  payload.append('category', formData.category);
  payload.append('description', formData.description.trim());

  if (formData.email && formData.email.trim()) {
    payload.append('email', formData.email.trim().toLowerCase());
  }

  if (
    locationCoords &&
    typeof locationCoords.latitude === 'number' &&
    typeof locationCoords.longitude === 'number'
  ) {
    payload.append('latitude', String(locationCoords.latitude));
    payload.append('longitude', String(locationCoords.longitude));
  }

  if (imageFile) {
    payload.append('image', imageFile);
  }

  return payload;
};

// Extract the tracking ID from the backend response regardless of nesting depth
const extractTrackingId = (response) => {
  if (response && response.trackingId) {
    return response.trackingId;
  }

  if (response && response.data && response.data.trackingId) {
    return response.data.trackingId;
  }

  if (response && response.data && response.data.data && response.data.data.trackingId) {
    return response.data.data.trackingId;
  }

  if (response && response.complaint && response.complaint.trackingId) {
    return response.complaint.trackingId;
  }

  return '';
};

// Format the complaint submission timestamp for the digital receipt
const formatReceiptDate = (isoString, lang) => {
  try {
    const date = isoString ? new Date(isoString) : new Date();
    const locale = lang === 'hi' ? 'hi-IN' : 'en-US';
    return date.toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date().toLocaleDateString();
  }
};

// Copy text to clipboard using the modern API with a legacy textarea fallback
const copyTextToClipboard = async (text) => {
  if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
};

// Return border/focus Tailwind classes for text inputs based on validation state
const getFieldStateClasses = (hasError) => {
  if (hasError) {
    return INPUT_ERROR_CLASSES;
  }
  return INPUT_DEFAULT_CLASSES;
};

// Return the browser's built-in SpeechRecognition constructor, or null if unsupported
const getSpeechRecognitionConstructor = () => {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

// Celebratory palette: gold, saffron, emerald, and royal blue
const CELEBRATION_COLORS = ['#F59E0B', '#FBBF24', '#F97316', '#10B981', '#2563EB'];

// Cancel any queued firework timers and clear active confetti particles
const clearFireworks = (timersRef) => {
  if (timersRef.current.length > 0) {
    timersRef.current.forEach((timerId) => clearTimeout(timerId));
    timersRef.current = [];
  }
  try {
    confetti.reset();
  } catch {
    // Ignore cleanup errors if canvas is already detached
  }
};

// Smooth 3-wave confetti celebration (center burst + side cannons, ~3 seconds total)
// Respects prefers-reduced-motion so sensitive users are never distracted
const triggerFireworks = (timersRef) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    clearFireworks(timersRef);

    // Wave 1: Center burst immediately
    confetti({
      particleCount: 65,
      spread: 75,
      origin: { x: 0.5, y: 0.58 },
      colors: CELEBRATION_COLORS,
      ticks: 180,
      zIndex: 9999,
    });

    // Wave 2: Left and right side cannons
    const wave2 = setTimeout(() => {
      confetti({
        particleCount: 40,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.72 },
        colors: CELEBRATION_COLORS,
        ticks: 180,
        zIndex: 9999,
      });
      confetti({
        particleCount: 40,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.72 },
        colors: CELEBRATION_COLORS,
        ticks: 180,
        zIndex: 9999,
      });
    }, 450);

    // Wave 3: Closing dual side cannons + gentle center pop
    const wave3 = setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 65,
        spread: 50,
        origin: { x: 0.05, y: 0.65 },
        colors: CELEBRATION_COLORS,
        ticks: 170,
        zIndex: 9999,
      });
      confetti({
        particleCount: 35,
        angle: 115,
        spread: 50,
        origin: { x: 0.95, y: 0.65 },
        colors: CELEBRATION_COLORS,
        ticks: 170,
        zIndex: 9999,
      });
      confetti({
        particleCount: 45,
        spread: 90,
        origin: { x: 0.5, y: 0.45 },
        colors: CELEBRATION_COLORS,
        ticks: 180,
        zIndex: 9999,
      });
    }, 1250);

    timersRef.current.push(wave2, wave3);
  } catch {
    // Never break the success screen if confetti fails
  }
};

// Short, soft victory chime synthesized via native Web Audio API (zero downloaded audio files)
const playSuccessChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 major triad
    const startTime = ctx.currentTime;

    notes.forEach((frequency, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const noteStart = startTime + idx * 0.1;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, noteStart);

      gain.gain.setValueAtTime(0.001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.075, noteStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(noteStart);
      osc.stop(noteStart + 0.36);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore errors when audio is muted or blocked by browser autoplay policy
  }
};

// Gentle mobile haptic pulse on supported devices
const triggerHapticBuzz = () => {
  try {
    navigator.vibrate?.([80, 40, 120]);
  } catch {
    // Ignore unsupported vibration API errors
  }
};

/**
 * Citizen complaint registration form with Firebase Phone OTP verification,
 * photo upload, optional Gemini AI description writing, and digital receipt view.
 */
const GrievanceForm = ({ onSuccessClose }) => {
  const { lang, t } = useLang();
  const isHi = lang === 'hi';
  const categories = getCategories(lang);

  // Core form, upload, submission, and receipt states
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false); // Synchronous guard against rapid double-taps before re-render
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  // Pick the active language half from a bilingual "Hindi / English" backend message
  const pickActiveLangMessage = (rawMessage, fallbackHi, fallbackEn) => {
    if (typeof rawMessage === 'string' && rawMessage.trim()) {
      const parts = rawMessage.split(' / ');
      if (parts.length >= 2) {
        return isHi ? parts[0].trim() : parts.slice(1).join(' / ').trim();
      }
      return rawMessage.trim();
    }
    return isHi ? fallbackHi : fallbackEn;
  };

  // Voice-to-Complaint AI Auto-Fill states (kept separate from the description mic)
  const [voiceFillStatus, setVoiceFillStatus] = useState('idle'); // 'idle' | 'listening' | 'processing' | 'success' | 'error'
  const [voiceFillMessage, setVoiceFillMessage] = useState('');
  const [voiceFilledLabels, setVoiceFilledLabels] = useState([]);
  const voiceFillRecognitionRef = useRef(null);
  const voiceFillGotResultRef = useRef(false);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const isSpeechSupported = Boolean(getSpeechRecognitionConstructor());
  const [successResult, setSuccessResult] = useState(null);
  const [copiedId, setCopiedId] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const receiptRef = useRef(null);
  const celebrationTimersRef = useRef([]);

  // Mandatory GPS location states — submission is blocked without coordinates.
  // Users >= 1.3 km away can still submit; the server flags them as "outside".
  const [locationCoords, setLocationCoords] = useState(null);
  const [locationStatus, setLocationStatus] = useState('idle'); // 'idle' | 'fetching' | 'captured' | 'unavailable'
  const [locationErrorCode, setLocationErrorCode] = useState(null); // 1 | 2 | 3 | 'unsupported' | null
  const isMountedRef = useRef(true);
  const locationRequestIdRef = useRef(0);
  const hasValidLocation = Boolean(
    locationCoords &&
      typeof locationCoords.latitude === 'number' &&
      typeof locationCoords.longitude === 'number'
  );

  // Phone OTP verification states (Firebase Phone Auth + optional env-gated Dev Mode)
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [isDevOtp, setIsDevOtp] = useState(false);
  const [firebaseIdToken, setFirebaseIdToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const otpInputRef = useRef(null);
  const phoneInputRef = useRef(null);
  const recaptchaVerifierRef = useRef(null);

  // Duplicate complaint detection & "+1 Support" states
  const [similarComplaints, setSimilarComplaints] = useState([]);
  const [dismissedSimilarKey, setDismissedSimilarKey] = useState('');
  const [supportingId, setSupportingId] = useState(null);
  const [supportedReceipt, setSupportedReceipt] = useState(null);
  const currentSimilarKey =
    formData.ward && formData.category ? `${formData.ward}|${formData.category}` : '';

  // Clear and hide any Firebase reCAPTCHA verifier instance and floating badge
  const cleanupRecaptcha = () => {
    try {
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
    } catch (e) {
      console.warn('recaptchaVerifierRef clear notice:', e?.message);
    }

    try {
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        window.recaptchaVerifier = null;
      }
    } catch (e) {
      console.warn('window.recaptchaVerifier clear notice:', e?.message);
    }

    try {
      const badges = document.querySelectorAll('.grecaptcha-badge');
      badges.forEach((badge) => {
        badge.style.display = 'none';
        badge.style.visibility = 'hidden';
        badge.style.pointerEvents = 'none';
        badge.style.opacity = '0';
        badge.style.zIndex = '-9999';
        badge.classList.add('recaptcha-hidden');
      });

      document.body.classList.add('recaptcha-verified');

      const container = document.getElementById('recaptcha-container');
      if (container) {
        container.innerHTML = '';
      }
    } catch (e) {
      console.warn('Recaptcha DOM cleanup notice:', e?.message);
    }
  };

  // Reset phone OTP verification state when the user changes or edits the phone number
  const resetOtpState = () => {
    setIsPhoneVerified(false);
    setIsDevOtp(false);
    setFirebaseIdToken('');
    setOtpSent(false);
    setOtpCode('');
  };

  // Mark the mobile number as verified and clean up reCAPTCHA/mobile keyboard focus
  const markPhoneAsVerified = (successMessage) => {
    setIsPhoneVerified(true);
    setOtpSent(false);
    setOtpCode('');
    setErrors((prev) => ({ ...prev, phone: '' }));
    cleanupRecaptcha();

    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    toast.success(successMessage);
  };

  // Intentionally do NOT call window.scrollTo() on input blur — on Android Chrome
  // that triggers a viewport repaint that can collapse the modal height.
  const handleInputBlur = () => {};

  // Tick down the OTP resend cooldown timer once per second
  useEffect(() => {
    if (resendCooldown <= 0) {
      return undefined;
    }

    const timer = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev > 0) {
          return prev - 1;
        }
        return 0;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Clean up reCAPTCHA verifier and body class when the form unmounts
  useEffect(() => {
    return () => {
      cleanupRecaptcha();
      document.body.classList.remove('recaptcha-verified');
    };
  }, []);

  // Abort any active voice recognition on unmount so the microphone turns off when the modal closes
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors if already stopped
        }
        recognitionRef.current = null;
      }
      if (voiceFillRecognitionRef.current) {
        try {
          voiceFillRecognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors if already stopped
        }
        voiceFillRecognitionRef.current = null;
      }
    };
  }, []);

  // Safely stop the Voice-to-Complaint recording session (abort skips sending to backend)
  const stopVoiceFill = (shouldAbort = false) => {
    if (voiceFillRecognitionRef.current) {
      try {
        if (shouldAbort) {
          voiceFillRecognitionRef.current.abort();
        } else {
          voiceFillRecognitionRef.current.stop();
        }
      } catch {
        // Ignore errors if recognition already ended
      }
      if (shouldAbort) {
        voiceFillRecognitionRef.current = null;
      }
    }
    if (shouldAbort) {
      setVoiceFillStatus('idle');
      setVoiceFillMessage('');
    }
  };

  // Send spoken transcript to backend AI and auto-fill only valid non-empty fields
  const processVoiceFillTranscript = async (transcript) => {
    const cleanTranscript = (transcript || '').trim();
    if (!cleanTranscript) {
      setVoiceFillStatus('error');
      setVoiceFillMessage(
        isHi
          ? 'आवाज़ स्पष्ट नहीं सुनाई दी। कृपया दोबारा बोलकर प्रयास करें।'
          : 'Could not hear clearly. Please try speaking again.'
      );
      return;
    }

    setVoiceFillStatus('processing');
    setVoiceFillMessage('');

    try {
      const response = await parseVoiceComplaint(cleanTranscript, lang);
      const parsed = response?.data || {};
      const validCategoryIds = categories.map((cat) => cat.id);

      const updates = {};
      const filledLabels = [];

      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        updates.name = parsed.name.trim();
        filledLabels.push(isHi ? 'नाम' : 'Name');
      }

      if (parsed.ward !== undefined && parsed.ward !== null && String(parsed.ward).trim() !== '') {
        const parsedWard = parseInt(String(parsed.ward), 10);
        if (!isNaN(parsedWard) && WARDS.includes(parsedWard)) {
          updates.ward = parsedWard;
          filledLabels.push(isHi ? `वार्ड ${parsedWard}` : `Ward ${parsedWard}`);
        }
      }

      if (typeof parsed.category === 'string' && validCategoryIds.includes(parsed.category.trim())) {
        updates.category = parsed.category.trim();
        filledLabels.push(isHi ? 'श्रेणी' : 'Category');
      }

      if (typeof parsed.description === 'string' && parsed.description.trim()) {
        updates.description = parsed.description.trim();
        filledLabels.push(isHi ? 'विवरण' : 'Description');
      }

      if (filledLabels.length === 0) {
        setVoiceFillStatus('error');
        setVoiceFillMessage(
          isHi
            ? 'आवाज़ से शिकायत का विवरण स्पष्ट नहीं मिला। कृपया नाम, वार्ड और समस्या बताकर दोबारा प्रयास करें।'
            : 'No complaint details could be extracted. Please mention your name, ward, and issue.'
        );
        return;
      }

      // Merge ONLY non-empty AI fields so existing phone, email, and photo stay untouched
      setFormData((prev) => ({ ...prev, ...updates }));
      setErrors((prev) => {
        const next = { ...prev };
        Object.keys(updates).forEach((fieldKey) => {
          delete next[fieldKey];
        });
        return next;
      });

      setVoiceFilledLabels(filledLabels);
      setVoiceFillStatus('success');
      setVoiceFillMessage(
        isHi
          ? 'कृपया जानकारी जांच लें, फोटो/OTP पूरा करें और सबमिट दबाएं।'
          : 'Please review the filled fields, complete photo/OTP, and click Submit.'
      );
    } catch (error) {
      console.warn('Voice auto-fill API error:', error?.message);
      const serverMessage = error?.response?.data?.message;
      setVoiceFillStatus('error');
      setVoiceFillMessage(
        pickActiveLangMessage(
          serverMessage,
          'वॉयस ऑटो-फिल सेवा अभी उपलब्ध नहीं है। आप फॉर्म मैन्युअल रूप से भर सकते हैं।',
          'Voice auto-fill could not complete. You can continue filling the form manually.'
        )
      );
    }
  };

  // Start or stop full-form Hindi/Hinglish Voice-to-Complaint capture using Web Speech API
  const handleToggleVoiceFill = () => {
    if (voiceFillStatus === 'listening') {
      // Stop recording cleanly; browser will trigger onresult if speech was captured
      stopVoiceFill(false);
      return;
    }

    if (voiceFillStatus === 'processing') {
      return;
    }

    // Stop the inline description mic first so only one recognition session runs at a time
    if (isListening) {
      stopVoiceInput();
    }

    const SpeechRecognition = getSpeechRecognitionConstructor();
    if (!SpeechRecognition) {
      setVoiceFillStatus('error');
      setVoiceFillMessage(
        isHi
          ? 'आपका ब्राउज़र वॉयस इनपुट का समर्थन नहीं करता।'
          : 'Voice input is not supported in this browser.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'hi-IN';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      voiceFillGotResultRef.current = false;

      recognition.onresult = (event) => {
        voiceFillGotResultRef.current = true;
        voiceFillRecognitionRef.current = null;
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        processVoiceFillTranscript(transcript);
      };

      recognition.onerror = (event) => {
        voiceFillGotResultRef.current = true;
        voiceFillRecognitionRef.current = null;

        const errorCode = event?.error;
        if (errorCode === 'aborted') {
          setVoiceFillStatus('idle');
          setVoiceFillMessage('');
          return;
        }

        setVoiceFillStatus('error');
        if (errorCode === 'not-allowed' || errorCode === 'service-not-allowed') {
          setVoiceFillMessage(
            isHi
              ? 'माइक्रोफ़ोन अनुमति अस्वीकार की गई। कृपया ब्राउज़र सेटिंग्स में अनुमति दें।'
              : 'Microphone permission denied. Please allow access in your browser settings.'
          );
        } else if (errorCode === 'no-speech') {
          setVoiceFillMessage(
            isHi
              ? 'कोई आवाज़ नहीं सुनी गई। कृपया माइक के पास स्पष्ट बोलकर पुनः प्रयास करें।'
              : 'No speech detected. Please speak clearly and try again.'
          );
        } else if (errorCode === 'audio-capture') {
          setVoiceFillMessage(
            isHi
              ? 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया डिवाइस की जांच करें।'
              : 'Microphone not available. Please check your device.'
          );
        } else {
          setVoiceFillMessage(
            isHi
              ? 'आवाज़ रिकॉर्ड करने में समस्या आई। कृपया पुनः प्रयास करें।'
              : 'Voice recording failed. Please try again.'
          );
        }
      };

      recognition.onend = () => {
        voiceFillRecognitionRef.current = null;
        // If ended quietly without result or error, return cleanly to idle
        if (!voiceFillGotResultRef.current) {
          setVoiceFillStatus((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      voiceFillRecognitionRef.current = recognition;
      setVoiceFillMessage('');
      setVoiceFilledLabels([]);
      setVoiceFillStatus('listening');
      recognition.start();
    } catch (err) {
      console.warn('Failed to start voice auto-fill:', err?.message);
      voiceFillRecognitionRef.current = null;
      setVoiceFillStatus('error');
      setVoiceFillMessage(
        isHi
          ? 'वॉयस इनपुट शुरू नहीं हो सका। कृपया पुनः प्रयास करें।'
          : 'Could not start voice input. Please try again.'
      );
    }
  };

  // Safely stop an active voice-to-text recording session
  const stopVoiceInput = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore errors if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  // Start or stop Web Speech API voice-to-text and append recognized text to description
  const handleToggleVoiceInput = () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }

    // Stop full-form voice fill first if it happens to be listening
    if (voiceFillStatus === 'listening') {
      stopVoiceFill(true);
    }

    const SpeechRecognition = getSpeechRecognitionConstructor();
    if (!SpeechRecognition) {
      toast(
        isHi
          ? 'आपका ब्राउज़र वॉयस टाइपिंग का समर्थन नहीं करता।'
          : 'Voice typing is not supported in this browser.',
        { icon: '🎤' }
      );
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = isHi ? 'hi-IN' : 'en-IN';
      recognition.continuous = false; // Avoid duplicate word glitches on Android Chrome
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (!transcript) {
          return;
        }

        // Append cleanly after any text the user already typed
        setFormData((prev) => {
          const existingText = prev.description.trim();
          const updatedDescription = existingText
            ? `${existingText} ${transcript}`
            : transcript;
          return { ...prev, description: updatedDescription };
        });

        setErrors((prev) => {
          if (!prev.description) {
            return prev;
          }
          const next = { ...prev };
          delete next.description;
          return next;
        });
      };

      recognition.onerror = (event) => {
        console.warn('Speech recognition error:', event?.error);
        recognitionRef.current = null;
        setIsListening(false);

        const errorCode = event?.error;
        if (errorCode === 'aborted') {
          return;
        }
        if (errorCode === 'not-allowed' || errorCode === 'service-not-allowed') {
          toast.error(
            isHi
              ? 'माइक्रोफ़ोन अनुमति अस्वीकृत। कृपया अनुमति दें।'
              : 'Microphone permission denied. Please allow access.'
          );
        } else if (errorCode === 'no-speech') {
          toast(
            isHi
              ? 'कोई आवाज़ नहीं सुनी गई। कृपया पुनः प्रयास करें।'
              : 'No speech detected. Please try again.',
            { icon: '🎤' }
          );
        } else {
          toast.error(
            isHi
              ? 'वॉयस इनपुट में समस्या आई। कृपया पुनः प्रयास करें।'
              : 'Voice input failed. Please try again.'
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch (err) {
      console.warn('Failed to start speech recognition:', err?.message);
      recognitionRef.current = null;
      setIsListening(false);
      toast.error(
        isHi
          ? 'वॉयस इनपुट शुरू नहीं हो सका। कृपया पुनः प्रयास करें।'
          : 'Could not start voice input. Please try again.'
      );
    }
  };

  // Request fresh GPS coordinates; automatically retries once with lower accuracy on timeout (code 3)
  const requestUserLocation = async () => {
    if (!navigator || !navigator.geolocation) {
      setLocationCoords(null);
      setLocationErrorCode('unsupported');
      setLocationStatus('unavailable');
      return;
    }

    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    setLocationErrorCode(null);
    setLocationStatus('fetching');

    // Query Permissions API when available (non-blocking; Retry still invokes getCurrentPosition)
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        await navigator.permissions.query({ name: 'geolocation' });
      } catch {
        // Ignore unsupported or restricted Permissions API errors
      }
    }

    if (!isMountedRef.current || requestId !== locationRequestIdRef.current) {
      return;
    }

    const handleSuccess = (position) => {
      if (!isMountedRef.current || requestId !== locationRequestIdRef.current) {
        return;
      }
      setLocationCoords({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      setLocationErrorCode(null);
      setLocationStatus('captured');
    };

    const handleFailure = (errorCode, message) => {
      if (!isMountedRef.current || requestId !== locationRequestIdRef.current) {
        return;
      }
      console.warn(`Geolocation failed (code ${errorCode}):`, message);
      setLocationCoords(null);
      setLocationErrorCode(errorCode);
      setLocationStatus('unavailable');
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (geoError) => {
        if (!isMountedRef.current || requestId !== locationRequestIdRef.current) {
          return;
        }

        // On TIMEOUT (code 3), retry once automatically with network/low-accuracy options
        if (geoError && geoError.code === 3) {
          console.warn('Geolocation timed out; retrying once with enableHighAccuracy: false');
          navigator.geolocation.getCurrentPosition(
            handleSuccess,
            (fallbackError) => {
              handleFailure(fallbackError?.code || 3, fallbackError?.message);
            },
            GEOLOCATION_FALLBACK_OPTIONS
          );
          return;
        }

        handleFailure(geoError?.code || 2, geoError?.message);
      },
      GEOLOCATION_OPTIONS
    );
  };

  // Auto-fetch GPS location once when the complaint form opens
  useEffect(() => {
    isMountedRef.current = true;
    requestUserLocation();

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Keep the reCAPTCHA badge hidden after phone verification completes
  useEffect(() => {
    if (isPhoneVerified) {
      cleanupRecaptcha();
    }
  }, [isPhoneVerified]);

  // Autofocus the OTP field on desktop only (avoids mobile keyboard viewport jumps)
  useEffect(() => {
    if (otpSent && !isPhoneVerified && window.innerWidth >= DESKTOP_BREAKPOINT_PX) {
      const timer = setTimeout(() => {
        otpInputRef.current?.focus();
      }, OTP_AUTOFOCUS_DELAY_MS);
      return () => clearTimeout(timer);
    }

    return undefined;
  }, [otpSent, isPhoneVerified]);

  // Check for existing active complaints when both Ward and Category are chosen.
  // Fails silently on network/API errors so submission is never blocked.
  useEffect(() => {
    if (!formData.ward || !formData.category) {
      setSimilarComplaints([]);
      setSupportedReceipt(null);
      return undefined;
    }

    let isCancelled = false;

    const loadSimilar = async () => {
      try {
        const res = await getSimilarComplaints(formData.ward, formData.category);
        if (isCancelled) return;

        const list = Array.isArray(res?.complaints) ? res.complaints : [];
        setSimilarComplaints(list);
      } catch (err) {
        if (!isCancelled) {
          console.warn('Similar complaints check skipped:', err?.message);
          setSimilarComplaints([]);
        }
      }
    };

    setSupportedReceipt(null);
    loadSimilar();

    return () => {
      isCancelled = true;
    };
  }, [formData.ward, formData.category]);

  // Record a citizen's "+1 Support" vote on an existing complaint instead of filing a duplicate
  const handleSupportSimilar = async (item) => {
    const cleanPhone = formData.phone.trim();

    if (!cleanPhone || !PHONE_REGEX.test(cleanPhone)) {
      const phonePrompt = isHi
        ? 'समर्थन जोड़ने के लिए कृपया पहले अपना 10 अंकों का मोबाइल नंबर दर्ज करें।'
        : 'Please enter your 10-digit mobile number first to support this issue.';
      setErrors((prev) => ({ ...prev, phone: phonePrompt }));
      toast(phonePrompt, { icon: '📱' });
      phoneInputRef.current?.focus();
      phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const complaintId = item._id || item.id;
    setSupportingId(complaintId);

    try {
      const res = await supportComplaint(complaintId, cleanPhone);
      const updatedCount = Math.max(1, Number(res?.supportCount) || (Number(item.supportCount) || 1) + 1);
      const trackingId = res?.trackingId || item.trackingId;

      setSimilarComplaints((prev) =>
        prev.map((c) => ((c._id || c.id) === complaintId ? { ...c, supportCount: updatedCount } : c))
      );
      setSupportedReceipt({
        trackingId,
        supportCount: updatedCount,
        alreadySupported: false,
      });

      toast.success(
        isHi
          ? `समर्थन दर्ज! ट्रैकिंग ID: #${trackingId}`
          : `Support added! Tracking ID: #${trackingId}`
      );
    } catch (err) {
      const statusCode = err?.response?.status;
      const errData = err?.response?.data;

      if (statusCode === 409 || errData?.alreadySupported) {
        const trackingId = errData?.trackingId || item.trackingId;
        const count = Math.max(1, Number(errData?.supportCount) || Number(item.supportCount) || 1);
        setSupportedReceipt({
          trackingId,
          supportCount: count,
          alreadySupported: true,
        });
        toast(
          isHi
            ? `आप पहले ही शिकायत #${trackingId} का समर्थन कर चुके हैं।`
            : `You have already supported complaint #${trackingId}.`,
          { icon: 'ℹ️' }
        );
      } else {
        toast.error(
          errData?.message ||
            (isHi
              ? 'समर्थन दर्ज नहीं हो सका। आप नई शिकायत दर्ज कर सकते हैं।'
              : 'Could not record support. You can continue filing a new complaint.')
        );
      }
    } finally {
      setSupportingId(null);
    }
  };

  // Initialize a fresh invisible Firebase RecaptchaVerifier for SMS OTP
  const initRecaptchaVerifier = () => {
    cleanupRecaptcha();
    document.body.classList.remove('recaptcha-verified');

    const container = document.getElementById('recaptcha-container');
    if (!container) {
      return null;
    }

    try {
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
        callback: () => {
          // reCAPTCHA solved automatically
        },
        'expired-callback': () => {
          toast.error(
            isHi
              ? 'reCAPTCHA सत्यापन समाप्त हो गया। कृपया पुनः प्रयास करें।'
              : 'reCAPTCHA expired. Please try again.'
          );
        },
      });
      recaptchaVerifierRef.current = verifier;
      window.recaptchaVerifier = verifier;
      return verifier;
    } catch (err) {
      console.warn('Recaptcha init error:', err);
      return null;
    }
  };

  // Validate the mobile number and send a real SMS OTP via Firebase Phone Auth
  const handleSendOtp = async () => {
    const cleanPhone = formData.phone.trim();

    // Step 1: Make sure the mobile number is a valid 10-digit Indian number
    if (!cleanPhone || !PHONE_REGEX.test(cleanPhone)) {
      setErrors((prev) => ({
        ...prev,
        phone: isHi
          ? 'कृपया 10 अंकों का वैध मोबाइल नंबर दर्ज करें (6-9 से शुरू)'
          : 'Please enter a valid 10-digit mobile number starting with 6-9',
      }));
      return;
    }

    setIsSendingOtp(true);
    setOtpCode('');
    setIsDevOtp(false);
    setFirebaseIdToken('');

    try {
      // Step 2: Initialize invisible reCAPTCHA and ask Firebase to send the SMS code
      const verifier = initRecaptchaVerifier();
      if (!verifier) {
        throw new Error(
          isHi
            ? 'reCAPTCHA लोड नहीं हो सका। कृपया पुनः प्रयास करें।'
            : 'reCAPTCHA could not be initialized. Please try again.'
        );
      }

      const formattedPhone = `+91${cleanPhone}`;
      const confirmation = await signInWithPhoneNumber(auth, formattedPhone, verifier);

      setConfirmationResult(confirmation);
      setIsDevOtp(false);
      setOtpSent(true);
      setOtpCode('');
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      toast.success(
        t.otpSentSuccess ||
          (isHi ? 'OTP आपके मोबाइल पर भेज दिया गया है।' : 'OTP has been sent to your mobile.')
      );
    } catch (error) {
      console.warn('Firebase send OTP error:', error?.code || error?.message);

      // Step 3: Fall back to Dev Mode test OTP ONLY when VITE_ALLOW_DEV_OTP === 'true'
      if (isDevOtpFallbackError(error)) {
        setIsDevOtp(true);
        setConfirmationResult(null);
        setOtpSent(true);
        setOtpCode('');
        setResendCooldown(DEV_OTP_RESEND_COOLDOWN_SECONDS);

        toast('Dev Mode Active: Please use test code 123456 to verify.', {
          icon: 'ℹ️',
          duration: 6000,
          style: DEV_OTP_TOAST_STYLE,
        });
      } else {
        toast.error(getSendOtpErrorMessage(error, isHi));
      }

      // Clear failed verifier so the next OTP request starts cleanly
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // Ignore cleanup errors from an already-disposed verifier
        }
        window.recaptchaVerifier = null;
      }
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Verify the entered 6-digit OTP via Firebase (or Dev Mode 123456 when env-enabled)
  const handleVerifyOtp = async () => {
    const cleanOtp = otpCode.trim();

    if (!cleanOtp || cleanOtp.length !== OTP_LENGTH) {
      toast.error(isHi ? 'कृपया 6 अंकों का OTP दर्ज करें' : 'Please enter a 6-digit OTP');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      // Case 1: Env-gated Dev Mode fallback verification
      if (ALLOW_DEV_OTP && isDevOtp) {
        if (cleanOtp === DEV_MODE_OTP_CODE) {
          setFirebaseIdToken('');
          markPhoneAsVerified(
            isHi ? 'नंबर सफलतापूर्वक सत्यापित (Dev Mode)' : 'Phone Verified (Dev Mode)'
          );
          return;
        }

        throw new Error(
          isHi
            ? 'अमान्य OTP कोड। Dev Mode में 123456 दर्ज करें।'
            : 'Invalid OTP code. In Dev Mode, please enter 123456.'
        );
      }

      // Case 2: Live Firebase SMS OTP verification
      if (!confirmationResult) {
        throw new Error(
          isHi ? 'कृपया पहले "OTP भेजें" पर क्लिक करें।' : 'Please send OTP first.'
        );
      }

      const userCredential = await confirmationResult.confirm(cleanOtp);
      const idToken = await userCredential.user.getIdToken();
      setFirebaseIdToken(idToken);

      markPhoneAsVerified(
        t.otpVerifySuccess ||
          (isHi ? 'मोबाइल नंबर सफलतापूर्वक सत्यापित हुआ!' : 'Mobile number verified successfully!')
      );
    } catch (error) {
      console.error('Firebase verify OTP error:', error);
      toast.error(getVerifyOtpErrorMessage(error, isHi));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Update a single form field value and clear its validation error if present
  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  // Update phone digits only and reset OTP status if the verified/sent number changes
  const handlePhoneInputChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '');
    handleChange('phone', digitsOnly);
    if (isPhoneVerified || otpSent) {
      resetOtpState();
    }
  };

  // Validate photo type and file size; return an error message string or null
  const validateImageFile = (file) => {
    if (!file.type.startsWith(ALLOWED_IMAGE_MIME_PREFIX)) {
      if (isHi) {
        return 'कृपया केवल फोटो (Image file) चुनें';
      }
      return 'Please select an image file only';
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      if (isHi) {
        return 'फोटो का आकार 10MB से कम होना चाहिए';
      }
      return 'Image size must be under 10MB';
    }

    return null;
  };

  // Handle photo selection and compress large camera photos; return early on cancel
  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];

    // Clear input value so canceling or re-selecting the same photo works cleanly
    e.target.value = '';

    if (!file) {
      return;
    }

    const validationError = validateImageFile(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setIsCompressingImage(true);
    try {
      // Compress the photo with HTML5 canvas for faster 4G/5G uploads
      let finalFile = file;
      try {
        finalFile = await compressImage(file, {
          maxWidth: COMPRESSED_IMAGE_MAX_WIDTH,
          maxHeight: COMPRESSED_IMAGE_MAX_HEIGHT,
          quality: COMPRESSED_IMAGE_QUALITY,
        });
      } catch (compressionErr) {
        console.warn('Image compression fallback to original file:', compressionErr?.message);
        finalFile = file;
      }

      setImageFile(finalFile);
      setImagePreview((prevPreview) => {
        if (prevPreview) {
          URL.revokeObjectURL(prevPreview);
        }
        return URL.createObjectURL(finalFile);
      });

      if (errors.photo) {
        setErrors((prev) => ({ ...prev, photo: '' }));
      }
    } finally {
      setIsCompressingImage(false);
    }
  };

  // Clear the selected photo file and revoke its temporary preview URL
  const handleRemoveImage = () => {
    setImageFile(null);
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
      setImagePreview(null);
    }
  };

  // Ask Gemini Vision AI to draft a complaint description from the uploaded photo
  const handleAiGenerateDescription = async () => {
    // Step 1: Ensure a photo is attached before calling the AI service
    if (!imageFile) {
      const missingPhotoMessage = isHi
        ? 'कृपया पहले समस्या की फोटो संलग्न करें'
        : 'Please attach a photo first';
      toast(missingPhotoMessage, { icon: '📸' });
      setErrors((prev) => ({ ...prev, photo: missingPhotoMessage }));
      return;
    }

    setIsGeneratingAi(true);
    try {
      // Step 2: Convert the image to base64 and send it to the backend AI API
      const base64Data = await readFileAsDataUrl(imageFile);
      const res = await generateAiDescription({
        imageBase64: base64Data,
        ward: formData.ward,
        category: formData.category,
        language: lang,
      });

      // Step 3: Fill the description textarea when the AI returns text
      if (res && res.description) {
        setFormData((prev) => ({
          ...prev,
          description: res.description,
        }));
        setErrors((prev) => {
          const next = { ...prev };
          delete next.description;
          return next;
        });
        toast.success(
          t.aiGeneratedSuccess ||
            (isHi ? 'AI द्वारा विवरण लिखा गया!' : 'Description generated with AI!')
        );
      }
    } catch (err) {
      console.warn('AI generate description error:', err);
      const errorMessage =
        err?.response?.data?.message ||
        (isHi ? 'AI विवरण तैयार करने में समस्या आई' : 'Failed to generate AI description');
      toast.error(errorMessage);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Validate every required complaint field and return a map of field error messages
  const buildValidationErrors = () => {
    const newErrors = {};

    const trimmedName = formData.name.trim();
    if (!trimmedName || trimmedName.length < MIN_NAME_LENGTH) {
      newErrors.name = isHi
        ? 'कृपया अपना पूरा नाम लिखें (न्यूनतम 3 अक्षर)'
        : 'Please enter your full name (minimum 3 characters)';
    }

    const trimmedPhone = formData.phone.trim();
    if (!trimmedPhone) {
      newErrors.phone = isHi ? 'मोबाइल नंबर अनिवार्य है' : 'Mobile number is required';
    } else if (!PHONE_REGEX.test(trimmedPhone)) {
      newErrors.phone = isHi
        ? 'कृपया 10 अंकों का वैध मोबाइल नंबर दर्ज करें (6-9 से शुरू)'
        : 'Please enter a valid 10-digit mobile number starting with 6-9';
    } else if (!isPhoneVerified) {
      newErrors.phone = t.otpRequired;
    }

    if (!formData.ward) {
      newErrors.ward = isHi ? 'कृपया अपना वार्ड नंबर चुनें' : 'Please select your ward number';
    }

    if (!formData.category) {
      newErrors.category = isHi ? 'कृपया समस्या का प्रकार चुनें' : 'Please select the issue category';
    }

    const trimmedDescription = formData.description.trim();
    if (!trimmedDescription || trimmedDescription.length < MIN_DESCRIPTION_LENGTH) {
      newErrors.description = isHi
        ? 'कृपया समस्या का विस्तृत विवरण लिखें (न्यूनतम 10 अक्षर)'
        : 'Please describe the issue in detail (minimum 10 characters)';
    }

    if (!imageFile) {
      newErrors.photo = 'कृपया समस्या की फोटो अपलोड करें (Photo is required)';
    }

    return newErrors;
  };

  // Run form validation, update inline error messages, and return whether the form is valid
  const validate = () => {
    const newErrors = buildValidationErrors();
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Validate inputs, upload the complaint + photo, and switch to the receipt view on success
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Ignore rapid double-taps synchronously before React flushes disabled state
    if (submitLockRef.current) {
      return;
    }

    // Wait until client-side image compression finishes before submitting
    if (isCompressingImage) {
      return;
    }

    // Guard against submitting without captured GPS coordinates
    if (!hasValidLocation) {
      toast.error(
        locationErrorCode
          ? getGeolocationErrorMessage(locationErrorCode, isHi)
          : (isHi
            ? "शिकायत दर्ज करने के लिए लोकेशन (GPS) अनुमति अनिवार्य है। कृपया लोकेशन ऑन करके 'पुनः प्रयास' दबाएं।"
            : 'Location (GPS) permission is required to submit a complaint. Please enable location and click Retry.')
      );
      return;
    }

    // Step 1: Ensure a photo is attached before running full validation
    if (!imageFile) {
      toast.error('कृपया समस्या की फोटो अपलोड करें (Photo is required)');
      return;
    }

    // Step 2: Validate all form fields and phone OTP status
    if (!validate()) {
      if (!isPhoneVerified) {
        toast.error(t.otpRequired);
      } else {
        toast.error(
          isHi ? 'कृपया फॉर्म में दी गई त्रुटियों को ठीक करें' : 'Please fix the errors in the form'
        );
      }
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      // Step 3: Attach Firebase ID Token (or phone header ONLY in env-gated Dev Mode)
      let response;
      const payload = buildComplaintFormData(formData, imageFile, locationCoords);

      if (ALLOW_DEV_OTP && isDevOtp) {
        response = await submitComplaint(payload, null, formData.phone.trim());
      } else {
        const idToken = auth?.currentUser
          ? await auth.currentUser.getIdToken()
          : firebaseIdToken;

        if (!idToken) {
          resetOtpState();
          toast.error(
            isHi
              ? 'मोबाइल OTP सत्यापन आवश्यक है। कृपया दोबारा OTP सत्यापित करें।'
              : 'Mobile OTP verification is required. Please verify OTP again.'
          );
          return;
        }

        response = await submitComplaint(payload, idToken);
      }
      const trackingId = extractTrackingId(response);

      if (!trackingId) {
        throw new Error(
          isHi ? 'सर्वर से ट्रैकिंग ID प्राप्त नहीं हुई।' : 'Did not receive Tracking ID from server.'
        );
      }

      // Step 4: Store submitted details to display the digital civic receipt
      const isFirstComplaint =
        response?.isFirstComplaint === true || response?.data?.isFirstComplaint === true;

      setSuccessResult({
        trackingId,
        citizenName: formData.name.trim(),
        phone: formData.phone.trim(),
        ward: formData.ward,
        category: formData.category,
        description: formData.description.trim(),
        submittedAt: new Date().toISOString(),
        isFirstComplaint,
      });

      toast.success(
        isHi ? 'आपकी शिकायत सफलतापूर्वक दर्ज कर ली गई है!' : 'Complaint submitted successfully!'
      );
    } catch (error) {
      console.error('Complaint submit error:', error);
      // Keep form data intact on error/timeout so the citizen can retry safely
      const isTimeout =
        error?.code === 'ECONNABORTED' ||
        (typeof error?.message === 'string' && error.message.toLowerCase().includes('timeout'));
      const isNetworkDrop = !error?.response && !isTimeout;

      let errorMessage;
      if (isTimeout) {
        errorMessage = isHi
          ? 'नेटवर्क धीमा होने से अनुरोध में अधिक समय लग गया। आपकी जानकारी सुरक्षित है, कृपया पुनः प्रयास करें।'
          : 'Request timed out due to slow network. Your form details are safe—please try again.';
      } else if (isNetworkDrop) {
        errorMessage = isHi
          ? 'इंटरनेट कनेक्शन बाधित हो गया। आपकी जानकारी सुरक्षित है, कृपया कनेक्शन जांचकर पुनः प्रयास करें।'
          : 'Network connection failed. Your form details are safe—please check your internet and retry.';
      } else {
        errorMessage =
          error?.response?.data?.message ||
          error?.message ||
          (isHi
            ? 'शिकायत दर्ज नहीं हो सकी। कृपया दोबारा कोशिश करें।'
            : 'Failed to submit complaint. Please try again.');
      }
      toast.error(errorMessage);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Trigger confetti, haptic pulse, and soft chime on EVERY successful complaint submission
  useEffect(() => {
    if (!successResult) {
      return undefined;
    }

    triggerFireworks(celebrationTimersRef);
    triggerHapticBuzz();
    playSuccessChime();

    return () => {
      clearFireworks(celebrationTimersRef);
    };
  }, [successResult]);

  // Reset every field, photo preview, error message, and OTP state for a new complaint
  const handleResetForm = () => {
    clearFireworks(celebrationTimersRef);
    stopVoiceInput();
    stopVoiceFill(true);
    setVoiceFilledLabels([]);
    cleanupRecaptcha();
    document.body.classList.remove('recaptcha-verified');
    setFormData(INITIAL_FORM_DATA);
    handleRemoveImage();
    setIsCompressingImage(false);
    setErrors({});
    setSuccessResult(null);
    resetOtpState();
    setConfirmationResult(null);
    setResendCooldown(0);
    setLocationCoords(null);
    setLocationErrorCode(null);
    setLocationStatus('idle');
    setSimilarComplaints([]);
    setDismissedSimilarKey('');
    setSupportingId(null);
    setSupportedReceipt(null);
    requestUserLocation();
  };

  // Copy the submitted complaint's tracking ID and show temporary confirmation state
  const handleCopyId = async () => {
    if (!successResult) {
      return;
    }

    try {
      await copyTextToClipboard(successResult.trackingId);
      setCopiedId(true);
      toast.success(
        t.receiptCopied || (isHi ? 'ट्रैकिंग आईडी कॉपी हो गई!' : 'Tracking ID copied!')
      );
      setTimeout(() => setCopiedId(false), COPY_FEEDBACK_DURATION_MS);
    } catch {
      toast.error(isHi ? 'कॉपी विफल रहा' : 'Failed to copy');
    }
  };

  // Render the receipt DOM node to a PNG image and trigger a browser download
  const handleDownloadReceipt = async () => {
    if (!receiptRef.current || !successResult) {
      return;
    }

    setIsDownloading(true);
    const loadingToast = toast.loading(
      t.receiptDownloading || (isHi ? 'पावती तैयार हो रही है...' : 'Generating receipt slip...')
    );

    try {
      const canvas = await html2canvas(receiptRef.current, {
        scale: RECEIPT_DOWNLOAD_SCALE,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      const link = document.createElement('a');
      link.download = `Sahari_Panchayat_Receipt_${successResult.trackingId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.dismiss(loadingToast);
      toast.success(
        t.receiptDownloadSuccess || (isHi ? 'पावती डाउनलोड हो गई!' : 'Receipt downloaded successfully!')
      );
    } catch (err) {
      console.error('Download receipt error:', err);
      toast.dismiss(loadingToast);
      toast.error(isHi ? 'पावती डाउनलोड विफल हुआ' : 'Failed to download receipt');
    } finally {
      setIsDownloading(false);
    }
  };

  // Close the modal after submission when a close callback is provided, otherwise reset
  const handleReceiptDoneClick = () => {
    if (onSuccessClose) {
      onSuccessClose();
    } else {
      handleResetForm();
    }
  };

  // ================= SUCCESS VIEW (1-CLICK DIGITAL CIVIC RECEIPT) =================
  if (successResult) {
    const trackUrl = `${window.location.origin}?track=${encodeURIComponent(successResult.trackingId)}`;

    let shareMessage = `Hello, my complaint is registered on Gram Panchayat Sahari Portal.\n\n📋 Tracking ID: ${successResult.trackingId}\n🏛️ Ward: ${successResult.ward}\n🔍 Track Status: ${trackUrl}`;
    if (isHi) {
      shareMessage = `नमस्ते, मेरी शिकायत ग्राम पंचायत सहरी पोर्टल पर दर्ज हो गई है।\n\n📋 ट्रैकिंग आईडी: ${successResult.trackingId}\n🏛️ वार्ड: ${successResult.ward}\n🔍 स्थिति जांचें: ${trackUrl}`;
    }

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

    return (
      <div className="p-3.5 sm:p-6 space-y-4 animate-fadeIn">
        {/* Printable Official Civic Receipt Slip */}
        <div
          ref={receiptRef}
          className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-4 sm:p-6 shadow-xs relative overflow-hidden text-left"
        >
          {/* Subtle Decorative Civic Gradient Glow */}
          <div className="absolute -top-10 -right-10 w-32 h-32 bg-blue-50/60 rounded-full blur-xl pointer-events-none" />

          {/* Header with Civic Emblem */}
          <div className="text-center pb-4 border-b border-slate-100 relative">
            <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 border border-blue-200/90 text-blue-900 flex items-center justify-center shadow-2xs mb-2">
              <Landmark className="w-6 h-6 stroke-[2.2]" />
            </div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-snug">
              {t.receiptTitle || (lang === 'hi' ? 'ग्राम पंचायत सहरी - ई-शिकायत पावती' : 'Gram Panchayat Sahari - Civic Receipt')}
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 font-semibold tracking-wide uppercase mt-0.5">
              {t.receiptSubtitle || (lang === 'hi' ? 'लोक शिकायत निवारण प्रणाली' : 'Public Grievance Redressal System')}
            </p>

            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t.receiptVerified || (lang === 'hi' ? 'सफलतापूर्वक दर्ज (Registered)' : 'Successfully Registered')}</span>
            </div>
          </div>

          {/* Celebration Badge: First-Time Digital Citizen vs. Repeat Submission Thank-You */}
          <div className="mt-4 p-4 rounded-xl bg-gradient-to-br from-[#0F172A] via-[#16213E] to-[#1E293B] border border-amber-400/60 shadow-[0_6px_22px_-4px_rgba(245,158,11,0.32)] text-center">
            {successResult.isFirstComplaint ? (
              <>
                <p className="text-sm sm:text-base font-extrabold text-amber-300 tracking-tight">
                  {isHi ? '🏆 प्रथम डिजिटल नागरिक!' : '🏆 First-Time Digital Citizen!'}
                </p>
                <p className="mt-1 text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                  {isHi
                    ? '🎉 डिजिटल ग्राम पंचायत सहारी में आपका स्वागत है — आपकी पहली शिकायत सफलतापूर्वक दर्ज हो गई है।'
                    : '🎉 Welcome to Digital Gram Panchayat Sahari — your first complaint has been filed successfully.'}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm sm:text-base font-extrabold text-amber-300 tracking-tight">
                  {isHi ? 'धन्यवाद — आपकी शिकायत दर्ज हो गई!' : 'Thank you — Complaint Registered!'}
                </p>
                <p className="mt-1 text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                  {isHi
                    ? '🎉 ग्राम पंचायत सहरी को बेहतर बनाने में सहयोग के लिए धन्यवाद।'
                    : '🎉 Thank you for helping improve Gram Panchayat Sahari.'}
                </p>
              </>
            )}
          </div>

          {/* Reference ID Highlight Banner */}
          <div className="mt-4 p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-blue-50/70 via-slate-50 to-blue-50/70 border border-blue-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
            <div>
              <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500 block">
                {lang === 'hi' ? 'शिकायत संदर्भ आईडी (Tracking ID)' : 'Complaint Reference ID'}
              </span>
              <div className="text-2xl sm:text-3xl font-black font-mono text-blue-950 tracking-wider mt-0.5">
                #{successResult.trackingId}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyId}
              className={`w-full sm:w-auto min-h-[42px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-2xs ${
                copiedId
                  ? 'bg-emerald-600 text-white border border-emerald-600'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
              }`}
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>{t.receiptCopied || (lang === 'hi' ? 'कॉपी हुआ!' : 'Copied!')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                  <span>{t.receiptCopyId || (lang === 'hi' ? 'आईडी कॉपी करें' : 'Copy ID')}</span>
                </>
              )}
            </button>
          </div>

          {/* Citizen & Grievance Information Grid */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 text-left">
            {/* Citizen Name */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {t.receiptCitizen || (lang === 'hi' ? 'नागरिक का नाम' : 'Citizen Name')}
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate mt-0.5">
                {successResult.citizenName || '—'}
              </span>
            </div>

            {/* Ward */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {t.receiptWard || (lang === 'hi' ? 'वार्ड नंबर' : 'Ward Number')}
              </span>
              <span className="text-xs sm:text-sm font-bold text-blue-900 block truncate mt-0.5">
                {lang === 'hi' ? `वार्ड ${successResult.ward}` : `Ward ${successResult.ward}`}
              </span>
            </div>

            {/* Category */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {t.receiptCategory || (lang === 'hi' ? 'समस्या श्रेणी' : 'Category')}
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate mt-0.5">
                {successResult.category || '—'}
              </span>
            </div>

            {/* Submission Date & Time */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/80 border border-slate-200/80">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {t.receiptDate || (lang === 'hi' ? 'पंजीकरण समय' : 'Date & Time')}
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-800 block truncate mt-0.5">
                {formatReceiptDate(successResult.submittedAt, lang)}
              </span>
            </div>
          </div>

          {/* Dynamic QR Code Box */}
          <div className="mt-4 p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5">
            <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs shrink-0 flex items-center justify-center">
              <QRCodeSVG value={trackUrl} size={84} level="M" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                {lang === 'hi' ? 'डिजिटल सत्यापन क्यूआर कोड' : 'Digital Verification QR'}
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                {t.receiptTrackNote || (lang === 'hi' ? 'स्कैन करके कभी भी स्थिति जांचें (Scan to track anytime)' : 'Scan anytime to track your complaint resolution progress.')}
              </p>
              <span className="text-[10px] text-blue-700 font-mono font-medium block truncate mt-1">
                {trackUrl}
              </span>
            </div>
          </div>

          {/* Civic Verification Footnote */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400">
            <span>ग्राम पंचायत सहरी, राजस्थान • डिजिटल भारत ई-सुविधा</span>
            <span className="font-mono">Gov-Tech Verified</span>
          </div>
        </div>

        {/* Actions Bottom Bar */}
        <div className="space-y-2.5 pt-1">
          <div className={`grid grid-cols-1 ${successResult.isFirstComplaint ? '' : 'sm:grid-cols-2'} gap-2.5`}>
            {/* 1. WhatsApp Share Button (omitted on the first-complaint celebration card) */}
            {!successResult.isFirstComplaint && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-semibold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                <span>{t.receiptShareWhatsApp || (lang === 'hi' ? 'WhatsApp पर शेयर करें' : 'Share on WhatsApp')}</span>
              </a>
            )}

            {/* 2. Download Receipt Button */}
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownloadReceipt}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 active:scale-95 text-slate-800 border border-slate-300 font-semibold text-xs sm:text-sm shadow-2xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{isDownloading ? (t.receiptDownloading || (lang === 'hi' ? 'डाउनलोड हो रहा है...' : 'Downloading...')) : (t.receiptDownload || (lang === 'hi' ? 'पावती डाउनलोड करें' : 'Download Receipt'))}</span>
            </button>
          </div>

          {/* 3. Done / Register Another Action Links */}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleReceiptDoneClick}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              {t.receiptDone || (lang === 'hi' ? 'समाप्त / बंद करें' : 'Done / Close')}
            </button>
            <span className="text-slate-300 select-none">•</span>
            <button
              type="button"
              onClick={handleResetForm}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
            >
              {t.fileAnother || (lang === 'hi' ? 'अन्य शिकायत दर्ज करें' : 'Register Another Complaint')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= FORM VIEW =================
  const isPhoneComplete = PHONE_REGEX.test(formData.phone.trim());

  return (
    <form onSubmit={handleSubmit} className="flex flex-col" noValidate>
      {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
      <div id="recaptcha-container"></div>

      {/* ── Form Fields Body (scrolls inside Modal's scrollable body) ── */}
      <div className="px-4 sm:px-6 py-5 space-y-4 bg-white">

        {/* Voice-to-Complaint AI Auto-Fill (hidden gracefully if Web Speech API is unsupported) */}
        {isSpeechSupported && (
          <div className="space-y-2">
            {voiceFillStatus === 'listening' ? (
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-rose-500 border border-rose-300/50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_26px_-6px_rgba(225,29,72,0.52),inset_0_1px_0_rgba(255,255,255,0.25)]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.24)_0%,rgba(255,255,255,0)_70%)]"
                />
                <div className="relative flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white text-rose-600 flex items-center justify-center shrink-0 animate-pulse shadow-[0_0_16px_rgba(255,255,255,0.45)]">
                    <Mic className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-white leading-tight">
                      {isHi ? 'सुन रहे हैं...' : 'Listening...'}
                    </p>
                    <p className="text-[11px] text-rose-100 leading-snug mt-0.5">
                      {isHi
                        ? 'अपना नाम, वार्ड नंबर और समस्या बोलकर बताएं।'
                        : 'Speak your name, ward number, and issue clearly.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleVoiceFill}
                  className="relative w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-rose-50 active:scale-95 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-[0_4px_12px_rgba(15,23,42,0.2)] transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>{isHi ? 'रोकें' : 'Stop'}</span>
                </button>
              </div>
            ) : voiceFillStatus === 'processing' ? (
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 border border-indigo-300/40 px-4 py-3.5 flex items-center gap-3 text-white shadow-[0_10px_28px_-6px_rgba(79,70,229,0.5),inset_0_1px_0_rgba(255,255,255,0.28)]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.26)_0%,rgba(255,255,255,0)_70%)]"
                />
                <span className="relative w-10 h-10 rounded-xl bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5 text-amber-200 animate-spin" />
                </span>
                <div className="relative min-w-0">
                  <p className="text-[13px] font-bold text-white">
                    {isHi ? 'फॉर्म भरा जा रहा है...' : 'Auto-filling form...'}
                  </p>
                  <p className="text-[11px] text-indigo-100 leading-snug">
                    {isHi
                      ? 'कृपया कुछ क्षण प्रतीक्षा करें।'
                      : 'Please wait a moment while we extract details.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 border border-indigo-300/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_28px_-6px_rgba(79,70,229,0.5),inset_0_1px_0_rgba(255,255,255,0.28)]">
                {/* Lightweight radial glow orb (zero blur filter for smooth Android rendering) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-8 w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.28)_0%,rgba(255,255,255,0)_70%)]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-14 -left-10 w-40 h-40 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.32)_0%,rgba(255,255,255,0)_70%)]"
                />
                <div className="relative flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-white/20 border border-white/35 text-amber-200 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(253,224,71,0.32)]">
                    <Mic className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[13px] font-bold text-white leading-tight">
                        {isHi ? 'बोलकर शिकायत दर्ज करें' : 'Speak Complaint'}
                      </p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-300/20 border border-amber-200/45 text-amber-100 text-[10px] font-bold uppercase tracking-wider shrink-0">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{isHi ? 'स्मार्ट AI' : 'Smart AI'}</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-100 leading-snug mt-0.5">
                      {isHi
                        ? 'नाम, वार्ड और समस्या बताएं — फॉर्म अपने आप भर जाएगा'
                        : 'Speak your name, ward & issue to auto-fill the form'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleVoiceFill}
                  disabled={isSubmitting || isGeneratingAi}
                  className="relative w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 disabled:opacity-60 active:scale-95 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed shadow-[0_4px_14px_rgba(15,23,42,0.22)] transition-colors whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>
                    {voiceFillStatus === 'success'
                      ? (isHi ? 'दोबारा बोलें' : 'Speak Again')
                      : voiceFillStatus === 'error'
                        ? (isHi ? 'पुनः प्रयास करें' : 'Try Again')
                        : (isHi ? 'बोलना शुरू करें' : 'Start Speaking')}
                  </span>
                </button>
              </div>
            )}

            {/* Inline success confirmation (never auto-submits) */}
            {voiceFillStatus === 'success' && voiceFillMessage && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold leading-snug">
                    {isHi ? 'फॉर्म अपने आप भर गया है!' : 'Form auto-filled!'}
                  </p>
                  {voiceFilledLabels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {voiceFilledLabels.map((label) => (
                        <span
                          key={label}
                          className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[11px] font-semibold text-emerald-800"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-emerald-800 leading-snug">
                    {voiceFillMessage}
                  </p>
                </div>
              </div>
            )}

            {/* Inline error banner (keeps all existing form fields intact) */}
            {voiceFillStatus === 'error' && voiceFillMessage && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p className="leading-snug">{voiceFillMessage}</p>
              </div>
            )}
          </div>
        )}

        {/* Section 01: Citizen Details */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70">
            <span className="w-6 h-6 rounded-md bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
              01
            </span>
            <h4 className="text-[13px] font-bold text-slate-900 tracking-tight">
              {isHi ? 'नागरिक विवरण' : 'Citizen Details'}
            </h4>
          </div>

          {/* Full Name */}
          <div>
            <label htmlFor="grievance-name" className="block text-[13px] font-semibold text-slate-800 mb-1.5">
              {t.labelName} <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="grievance-name"
                type="text"
                required
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                onBlur={handleInputBlur}
                placeholder={t.labelNameHint}
                className={`w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border ${getFieldStateClasses(
                  errors.name
                )} text-slate-900 placeholder-slate-400 focus:outline-none transition-[border-color,box-shadow,background-color] duration-150 text-sm`}
              />
            </div>
            {errors.name && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.name}
              </p>
            )}
          </div>

          {/* Mobile Number with OTP */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="grievance-phone" className="block text-[13px] font-semibold text-slate-800">
                {t.labelPhone} <span className="text-rose-500">*</span>
              </label>
              {isPhoneVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.otpVerified}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                  <KeyRound className="w-3 h-3 text-amber-600" />
                  <span>{lang === 'hi' ? 'OTP सत्यापन आवश्यक' : 'OTP Required'}</span>
                </span>
              )}
            </div>

            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <span className="absolute left-9 top-1/2 -translate-y-1/2 text-slate-600 font-semibold text-sm pointer-events-none select-none border-r border-slate-200 pr-2">
                +91
              </span>
              <input
                ref={phoneInputRef}
                id="grievance-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                disabled={isPhoneVerified}
                required
                value={formData.phone}
                onChange={handlePhoneInputChange}
                onBlur={handleInputBlur}
                placeholder={t.labelPhoneHint}
                className={`w-full min-h-[46px] pl-[78px] ${
                  isPhoneVerified ? 'pr-24 bg-slate-100 border-slate-200 text-slate-700' : 'pr-28 bg-white hover:border-slate-300 text-slate-900'
                } py-2.5 rounded-xl border ${
                  errors.phone && !isPhoneVerified
                    ? 'border-red-400 bg-red-50/30 focus:border-red-500 focus:ring-4 focus:ring-red-500/10'
                    : 'border-slate-200/90 focus:border-[#0F172A] focus:ring-4 focus:ring-slate-900/5'
                } placeholder-slate-400 focus:outline-none transition-[border-color,box-shadow,background-color] duration-150 text-sm font-mono`}
              />

              {/* Inline Action Button */}
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                {isPhoneVerified ? (
                  <button
                    type="button"
                    onClick={resetOtpState}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A] rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                    title={lang === 'hi' ? 'नंबर बदलें' : 'Change Phone'}
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>{lang === 'hi' ? 'बदलें' : 'Change'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isPhoneComplete || isSendingOtp}
                    onClick={handleSendOtp}
                    className="px-3.5 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] disabled:bg-slate-200 disabled:text-slate-400 active:scale-95 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isSendingOtp ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{t.sendingOtp}</span>
                      </>
                    ) : (
                      <span>{otpSent ? t.resendOtp : t.sendOtp}</span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {errors.phone && !isPhoneVerified && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.phone}
              </p>
            )}

            {/* OTP Verification Box */}
            {otpSent && !isPhoneVerified && (
              <div className="mt-3 p-3.5 sm:p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span className="flex items-center gap-1.5 text-[#0F172A]">
                    <KeyRound className="w-4 h-4 shrink-0 text-indigo-600" />
                    <span>{t.otpLabel}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 font-semibold">
                    +91 {formData.phone}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
                  <input
                    ref={otpInputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={OTP_LENGTH}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    onBlur={handleInputBlur}
                    placeholder="------"
                    className="flex-1 min-w-0 w-full sm:w-auto min-h-[42px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-center text-lg tracking-widest font-bold focus:outline-none focus:bg-white focus:ring-4 focus:ring-slate-900/5 focus:border-[#0F172A] transition-[border-color,box-shadow,background-color] duration-150"
                  />
                  <button
                    type="button"
                    disabled={otpCode.length !== OTP_LENGTH || isVerifyingOtp}
                    onClick={handleVerifyOtp}
                    className="w-full sm:w-auto shrink-0 min-h-[42px] px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs sm:text-sm rounded-lg transition-colors flex items-center justify-center gap-1.5 active:scale-95 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isVerifyingOtp ? (
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isVerifyingOtp ? t.verifyingOtp : t.verifyOtp}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                  <span>
                    {resendCooldown > 0 ? (
                      <span className="text-slate-500 font-medium">
                        {lang === 'hi' ? `पुनः भेजें (${resendCooldown}s)` : `Resend in ${resendCooldown}s`}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="text-indigo-700 font-semibold hover:underline cursor-pointer"
                      >
                        {t.resendOtp}
                      </button>
                    )}
                  </span>
                  <span className="text-slate-400">
                    {ALLOW_DEV_OTP && isDevOtp ? (
                      <span className="text-emerald-700 font-semibold">Dev Mode (123456)</span>
                    ) : (
                      'SMS OTP via Firebase'
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Email (Optional) — for resolution notification */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="grievance-email" className="block text-[13px] font-semibold text-slate-800">
                {lang === 'hi' ? 'ईमेल पता' : 'Email Address'}
              </label>
              <span className="text-[11px] font-medium text-slate-400">
                {lang === 'hi' ? 'वैकल्पिक' : 'Optional'}
              </span>
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="grievance-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                onBlur={handleInputBlur}
                placeholder={lang === 'hi' ? 'उदा. ram@example.com' : 'e.g. ram@example.com'}
                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0F172A] focus:ring-4 focus:ring-slate-900/5 transition-[border-color,box-shadow] duration-150 text-sm"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {lang === 'hi'
                ? 'शिकायत निस्तारण होने पर ईमेल सूचना प्राप्त करने के लिए दर्ज करें।'
                : 'Get notified by email as soon as your complaint is resolved.'}
            </p>
            {errors.email && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.email}
              </p>
            )}
          </div>
        </section>

        {/* Section 02: Location & Issue Type */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70">
            <span className="w-6 h-6 rounded-md bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
              02
            </span>
            <h4 className="text-[13px] font-bold text-slate-900 tracking-tight">
              {isHi ? 'वार्ड और समस्या की श्रेणी' : 'Location & Issue Type'}
            </h4>
          </div>

          {/* Ward Selection (1-7) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[13px] font-semibold text-slate-800">
                {t.labelWard} (1–7) <span className="text-rose-500">*</span>
              </label>
              {formData.ward && (
                <span className="text-[11px] font-semibold text-[#0F172A] bg-white px-2 py-0.5 rounded-full border border-slate-200 shadow-2xs">
                  {lang === 'hi' ? `वार्ड ${formData.ward} चयनित` : `Ward ${formData.ward}`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mb-2.5">
              {lang === 'hi'
                ? 'ग्राम पंचायत सहरी का वह वार्ड चुनें जहां समस्या स्थित है:'
                : 'Select the ward where the issue is located:'}
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {WARDS.map((w) => {
                const isSelected = formData.ward === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleChange('ward', w)}
                    className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-semibold border transition-[background-color,color,border-color,transform] duration-150 flex items-center justify-center cursor-pointer active:scale-95 tabular-nums ${
                      isSelected
                        ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200/90 hover:border-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'hi' ? `वार्ड ${w}` : `Ward ${w}`}
                  </button>
                );
              })}
            </div>
            {errors.ward && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.ward}
              </p>
            )}
          </div>

          {/* Category Vector Icon Cards */}
          <div>
            <label className="block text-[13px] font-semibold text-slate-800 mb-2.5">
              {t.labelCategory} <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {categories.map((cat) => {
                const isSelected = formData.category === cat.id;
                const CategoryIcon = cat.Icon;
                return (
                  <div
                    key={cat.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={cat.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleChange('category', cat.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleChange('category', cat.id);
                      }
                    }}
                    className={`relative flex items-center gap-3 p-3 rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 select-none cursor-pointer active:scale-[0.99] ${
                      isSelected
                        ? 'border-[#0F172A] bg-white shadow-sm ring-1 ring-[#0F172A]/10'
                        : 'border-slate-200/90 bg-white hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                        isSelected ? cat.activeIconBg : cat.iconBg
                      }`}
                    >
                      <CategoryIcon className="w-[18px] h-[18px] stroke-[2]" />
                    </span>
                    <div className="min-w-0 flex-1 pr-5">
                      <p className={`text-[13px] font-bold leading-tight truncate ${
                        isSelected ? 'text-[#0F172A]' : 'text-slate-800'
                      }`}>
                        {cat.label}
                      </p>
                      <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                        {cat.sublabel}
                      </span>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                        isSelected
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'border-slate-300 bg-slate-50'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[2.8]" />}
                    </span>
                  </div>
                );
              })}
            </div>
            {errors.category && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.category}
              </p>
            )}
          </div>
        </section>

        {/* Duplicate Detection & "+1 Support" Prompt (shown when matching active issues exist) */}
        {(supportedReceipt ||
          (similarComplaints.length > 0 && dismissedSimilarKey !== currentSimilarKey)) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
            {supportedReceipt ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-slate-800 leading-snug">
                    <p className="font-bold text-emerald-800">
                      {supportedReceipt.alreadySupported
                        ? (isHi ? 'आप पहले ही इस समस्या का समर्थन कर चुके हैं' : 'You have already supported this issue')
                        : (isHi ? 'आपका +1 समर्थन दर्ज कर लिया गया है!' : 'Your +1 support has been recorded!')}
                    </p>
                    <p className="text-xs text-slate-700 mt-1">
                      {isHi ? (
                        <>
                          ट्रैकिंग आईडी:{' '}
                          <span className="font-mono font-bold text-[#0F172A]">
                            #{supportedReceipt.trackingId}
                          </span>{' '}
                          • कुल {supportedReceipt.supportCount} लोगों का समर्थन। इस आईडी से आप स्थिति कभी भी जांच सकते हैं।
                        </>
                      ) : (
                        <>
                          Tracking ID:{' '}
                          <span className="font-mono font-bold text-[#0F172A]">
                            #{supportedReceipt.trackingId}
                          </span>{' '}
                          • {supportedReceipt.supportCount}{' '}
                          {supportedReceipt.supportCount === 1 ? 'supporter' : 'supporters'}. You can track progress anytime with this ID.
                        </>
                      )}
                    </p>
                  </div>
                </div>
                {onSuccessClose && (
                  <button
                    type="button"
                    onClick={onSuccessClose}
                    className="px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                  >
                    {isHi ? 'बंद करें' : 'Done'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </span>
                    <h4 className="text-xs sm:text-[13px] font-bold text-amber-950">
                      {isHi
                        ? 'इस वार्ड में यह समस्या पहले से दर्ज है:'
                        : 'Similar issue(s) already reported in this ward:'}
                    </h4>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {similarComplaints.map((sim) => {
                    const simId = sim._id || sim.id;
                    const simSupportCount = Math.max(1, Number(sim.supportCount) || 1);
                    const isThisSupporting = supportingId === simId;

                    return (
                      <div
                        key={simId}
                        className="bg-white rounded-xl border border-amber-200/80 p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#0F172A]">
                            #{sim.trackingId}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={sim.status} className="text-[10px] px-2 py-0.5" />
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              <ThumbsUp className="w-3 h-3 text-[#0F172A] shrink-0" />
                              <span>
                                {isHi
                                  ? `${simSupportCount} लोगों का समर्थन`
                                  : `${simSupportCount} ${simSupportCount === 1 ? 'supporter' : 'supporters'}`}
                              </span>
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                          {sim.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={Boolean(supportingId)}
                            onClick={() => handleSupportSimilar(sim)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isThisSupporting ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <ThumbsUp className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                            )}
                            <span>
                              {isHi ? '+1 मुझे भी यह समस्या है' : '+1 I also have this issue'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDismissedSimilarKey(currentSimilarKey)}
                            className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {isHi ? 'मेरी समस्या अलग है' : 'My issue is different'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Section 03: Evidence & Details */}
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200/70">
            <span className="w-6 h-6 rounded-md bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
              03
            </span>
            <h4 className="text-[13px] font-bold text-slate-900 tracking-tight">
              {isHi ? 'फोटो और विवरण' : 'Evidence & Description'}
            </h4>
          </div>

          {/* Photo Upload (Above Description for AI Vision workflow) */}
          <div>
            <label className="block text-[13px] font-semibold text-slate-800 mb-1">
              {t.labelPhoto} <span className="text-rose-500">*</span>
            </label>
            <p className="text-[11px] text-slate-500 mb-2.5">
              {t.labelPhotoHint}
            </p>

            {imagePreview ? (
              <div className="inline-flex flex-col sm:flex-row sm:items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="relative rounded-lg overflow-hidden shrink-0">
                  <img
                    src={imagePreview}
                    alt="Selected Preview"
                    className="w-44 h-32 object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-2 right-2 bg-[#0F172A]/85 hover:bg-rose-600 text-white p-1.5 rounded-full shadow-md transition-colors focus:outline-none cursor-pointer"
                    title={lang === 'hi' ? 'फोटो हटाएं' : 'Remove photo'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="pr-2 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'hi' ? 'फोटो संलग्न' : 'Photo Attached'}</span>
                  </span>
                  <p className="text-[11px] text-slate-500 leading-snug max-w-[200px]">
                    {isHi
                      ? 'अब आप नीचे "AI से विवरण लिखें" का उपयोग कर सकते हैं।'
                      : 'You can now use "Write with AI" below to draft details.'}
                  </p>
                </div>
              </div>
            ) : (
              <label
                htmlFor="grievance-photo-input"
                className={`relative flex flex-col items-center justify-center border border-dashed ${
                  errors.photo
                    ? 'border-red-400 bg-red-50/30'
                    : 'border-slate-300 bg-white hover:border-[#0F172A]/50 hover:bg-slate-50/40'
                } rounded-xl px-4 py-6 transition-colors duration-150 group ${
                  isCompressingImage ? 'cursor-wait opacity-80' : 'cursor-pointer'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#0F172A] border border-slate-200/80 flex items-center justify-center group-hover:scale-105 group-hover:bg-[#0F172A] group-hover:text-white transition-[transform,background-color,color] duration-150 mb-2.5">
                  {isCompressingImage ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-5 h-5" />
                  )}
                </div>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-[#0F172A]">
                  {isCompressingImage
                    ? (isHi ? 'फोटो कंप्रेस हो रही है...' : 'Compressing photo...')
                    : (lang === 'hi' ? 'फोटो चुनें या कैमरे से खींचें' : 'Tap to upload or take a photo')}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  {isCompressingImage
                    ? (isHi ? 'कृपया कुछ क्षण प्रतीक्षा करें...' : 'Please wait a moment...')
                    : 'PNG, JPG, JPEG · Max 10MB'}
                </span>
                {/* Use className="hidden" instead of sr-only so Android Chrome does not jump scroll
                    to an absolute 1px input after the user cancels the camera picker */}
                <input
                  id="grievance-photo-input"
                  type="file"
                  accept="image/*"
                  disabled={isCompressingImage}
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
            )}
            {errors.photo && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.photo}
              </p>
            )}
          </div>

          {/* Description Textarea with Integrated AI & Voice Toolbar */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="grievance-desc" className="block text-[13px] font-semibold text-slate-800 shrink-0">
                {t.labelDescription} <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                {formData.description.length} {lang === 'hi' ? 'अक्षर' : 'chars'}
              </span>
            </div>

            <div
              className={`rounded-xl border overflow-hidden transition-[border-color,box-shadow] duration-150 ${
                errors.description
                  ? 'border-red-400 bg-red-50/20 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/10'
                  : 'border-slate-200/90 bg-white hover:border-slate-300 focus-within:border-[#0F172A] focus-within:ring-4 focus-within:ring-slate-900/5'
              }`}
            >
              <textarea
                id="grievance-desc"
                rows={4}
                required
                value={formData.description}
                onChange={(e) => handleChange('description', e.target.value)}
                onBlur={handleInputBlur}
                placeholder={t.labelDescriptionHint}
                className="w-full p-3.5 bg-transparent border-0 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-0 resize-none text-sm leading-relaxed"
              />

              {/* Subtle Integrated Assist Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 bg-slate-50/70">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAiGenerateDescription}
                    disabled={isGeneratingAi || isCompressingImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-indigo-700 bg-indigo-50/90 border border-indigo-200/80 shadow-2xs hover:bg-indigo-100/80 hover:border-indigo-300 active:scale-95 transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title={isHi ? 'फोटो देखकर AI से विवरण लिखवाएं' : 'Auto-write description from photo using AI'}
                  >
                    {isGeneratingAi ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                        <span>{t.aiAnalyzing || (isHi ? 'AI फोटो देख रहा है...' : 'Analyzing photo...')}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>{t.aiWriteDesc || (isHi ? 'AI से विवरण लिखें' : 'Write with AI')}</span>
                      </>
                    )}
                  </button>

                  {isSpeechSupported && (
                    <button
                      type="button"
                      onClick={handleToggleVoiceInput}
                      disabled={isSubmitting || isGeneratingAi}
                      aria-pressed={isListening}
                      title={
                        isListening
                          ? (isHi ? 'रिकॉर्डिंग रोकें' : 'Stop recording')
                          : (isHi ? 'बोलकर लिखें' : 'Speak')
                      }
                      className={
                        isListening
                          ? 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200 shadow-2xs animate-pulse active:scale-95 transition-colors duration-150 cursor-pointer'
                          : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 hover:border-slate-300 active:scale-95 transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                      }
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span>{isHi ? 'सुन रहा हूँ...' : 'Listening...'}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <span>{isHi ? 'बोलकर लिखें' : 'Speak'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <span className="text-[11px] text-slate-400">
                  {lang === 'hi' ? 'न्यूनतम 10 अक्षर' : 'Min 10 chars'}
                </span>
              </div>
            </div>

            {errors.description && (
              <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.description}
              </p>
            )}
          </div>
        </section>

      </div>{/* end scrollable body */}

      {/* ── Submit Footer ── */}
      <div
        className="shrink-0 sm:rounded-b-2xl px-4 sm:px-6 pt-3.5 border-t border-slate-200/80 bg-slate-50/80"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        {/* Mandatory GPS location status indicator */}
        {locationStatus !== 'idle' && (
          <div className="mb-3">
            {locationStatus === 'fetching' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200/70 text-[11px] text-blue-700 font-medium">
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{isHi ? 'लोकेशन जुड़ रही है...' : 'Fetching location...'}</span>
              </div>
            )}
            {locationStatus === 'captured' && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-700 font-semibold">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{isHi ? 'लोकेशन प्राप्त हुई' : 'Location captured'}</span>
              </div>
            )}
            {locationStatus === 'unavailable' && (
              <div className="flex items-start justify-between gap-2.5 p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700">
                <span className="flex items-start gap-1.5 min-w-0 leading-snug">
                  <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                  <span>
                    {getGeolocationErrorMessage(locationErrorCode, isHi)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={requestUserLocation}
                  className="px-2.5 py-1 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-100 font-semibold shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {isHi ? 'पुनः प्रयास' : 'Retry'}
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || isCompressingImage || !hasValidLocation}
          aria-busy={isSubmitting}
          className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm sm:text-[15px] shadow-[0_4px_14px_-2px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_6px_18px_-2px_rgba(15,23,42,0.45)] transition-[transform,background-color,box-shadow] duration-200 flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-slate-900/20 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span>{isHi ? 'दर्ज हो रहा है...' : 'Submitting...'}</span>
            </>
          ) : isCompressingImage ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{isHi ? 'फोटो तैयार हो रही है...' : 'Optimizing photo...'}</span>
            </>
          ) : !hasValidLocation && locationStatus === 'fetching' ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{isHi ? 'लोकेशन जुड़ रही है...' : 'Fetching location...'}</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4 text-indigo-300" />
              <span>{t.btnSubmit}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default GrievanceForm;
