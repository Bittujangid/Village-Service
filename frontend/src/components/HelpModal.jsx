import React, { useState, useEffect, useRef } from 'react';
import {
  HelpCircle,
  ChevronDown,
  Send,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  Camera,
  Mic,
  SearchCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from './ui/Modal';
import { useLang } from '../context/LanguageContext';
import { submitSupportAlert } from '../api/support';

const ISSUE_TYPES = [
  { value: 'OTP', labelHi: 'OTP प्राप्त नहीं हो रहा / सत्यापन समस्या', labelEn: 'OTP not received / verification issue' },
  { value: 'Photo Upload', labelHi: 'फोटो अपलोड या कैमरे में समस्या', labelEn: 'Photo upload or camera issue' },
  { value: 'Voice Typing', labelHi: 'बोलकर लिखने (Voice Typing) में समस्या', labelEn: 'Voice typing / microphone issue' },
  { value: 'Track Status', labelHi: 'शिकायत स्थिति / ट्रैकिंग समस्या', labelEn: 'Complaint tracking / status issue' },
  { value: 'Other', labelHi: 'अन्य तकनीकी समस्या', labelEn: 'Other technical issue' },
];

const FAQ_ITEMS = [
  {
    id: 'otp',
    icon: KeyRound,
    questionHi: 'OTP नहीं आ रहा है तो क्या करें?',
    questionEn: 'What if OTP is not received?',
    answerHi:
      'कृपया सही 10 अंकों का मोबाइल नंबर जांचें, मोबाइल नेटवर्क चेक करें और 30–60 सेकंड बाद "पुनः OTP भेजें" पर क्लिक करें। यदि फिर भी SMS न आए तो नीचे रिपोर्ट भेजें।',
    answerEn:
      'Check that your 10-digit mobile number is correct, confirm network signal, wait 30–60 seconds, and tap "Resend OTP". If SMS still fails, submit a report below.',
  },
  {
    id: 'photo',
    icon: Camera,
    questionHi: 'फोटो अपलोड नहीं हो रही है या कैमरा बंद हो जाता है?',
    questionEn: 'Photo upload fails or camera cancels?',
    answerHi:
      'केवल JPG, PNG या WebP फोटो चुनें (अधिकतम 5–10 MB)। आप सीधे गैलरी से भी फोटो चुन सकते हैं। यदि मोबाइल ब्राउज़र अटक जाए तो पेज को रीफ्रेश करके पुनः प्रयास करें।',
    answerEn:
      'Choose a JPG, PNG, or WebP image (max 5–10 MB). You can pick from Gallery as well as Camera. On low-memory phones, refresh once and try selecting a clearer, smaller photo.',
  },
  {
    id: 'voice',
    icon: Mic,
    questionHi: 'बोलकर लिखने (Voice Typing) में मदद चाहिए?',
    questionEn: 'Need help with Voice Typing?',
    answerHi:
      'ब्राउज़र में माइक्रोफ़ोन की अनुमति (Allow) दें और साफ़ आवाज़ में हिंदी या सामान्य अंग्रेज़ी में बोलें। यह सुविधा Google Chrome पर सबसे बेहतर चलती है; आप विवरण हाथ से भी लिख सकते हैं।',
    answerEn:
      'Allow microphone permission in your browser and speak clearly in Hindi or English. Works best in Google Chrome. You can always edit or type the description manually.',
  },
  {
    id: 'track',
    icon: SearchCheck,
    questionHi: 'अपनी शिकायत की स्थिति कैसे जांचें?',
    questionEn: 'How do I track my complaint status?',
    answerHi:
      'होम पेज पर "शिकायत की स्थिति जांचें" बटन दबाएं और अपनी ट्रैकिंग आईडी (जैसे GR-JZ11) या पंजीकृत 10 अंकों का मोबाइल नंबर दर्ज करके ताज़ा स्थिति व टिप्पणी देखें।',
    answerEn:
      'Tap "Track Complaint Status" on the Home page and enter your Tracking ID (e.g. GR-JZ11) or registered 10-digit mobile number to view live status and official remarks.',
  },
];

const INITIAL_FORM = {
  name: '',
  phone: '',
  ward: '',
  issueType: 'OTP',
  message: '',
};

const HelpModal = ({ isOpen, onClose }) => {
  const { lang } = useLang();
  const isHi = lang === 'hi';

  const [openFaqId, setOpenFaqId] = useState('otp');
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldError, setFieldError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState('');
  const [copiedTicket, setCopiedTicket] = useState(false);
  const submitLockRef = useRef(false);

  // Reset transient feedback whenever modal opens cleanly
  useEffect(() => {
    if (isOpen) {
      setFieldError('');
      setCopiedTicket(false);
    }
  }, [isOpen]);

  const handleClose = () => {
    if (submittedTicket) {
      setSubmittedTicket('');
      setForm(INITIAL_FORM);
    }
    setFieldError('');
    onClose();
  };

  const handleReset = () => {
    setSubmittedTicket('');
    setForm(INITIAL_FORM);
    setFieldError('');
    setCopiedTicket(false);
  };

  const handleCopyTicket = async () => {
    if (!submittedTicket) return;
    try {
      await navigator.clipboard.writeText(`#${submittedTicket}`);
      setCopiedTicket(true);
      toast.success(isHi ? 'टिकट आईडी कॉपी हो गई' : 'Ticket ID copied');
      setTimeout(() => setCopiedTicket(false), 2000);
    } catch {
      toast.error(isHi ? 'कॉपी नहीं हो सका' : 'Unable to copy');
    }
  };

  const handleChange = (field) => (event) => {
    const rawValue = event.target.value;
    const nextValue = field === 'phone' ? rawValue.replace(/\D/g, '').slice(0, 10) : rawValue;
    setForm((prev) => ({ ...prev, [field]: nextValue }));
    if (fieldError) setFieldError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    const trimmedName = form.name.trim();
    const trimmedPhone = form.phone.trim();
    const trimmedMessage = form.message.trim();

    if (!trimmedName) {
      setFieldError(
        isHi
          ? 'कृपया अपना नाम दर्ज करें।'
          : 'Please enter your name.'
      );
      return;
    }

    if (!trimmedPhone) {
      setFieldError(
        isHi
          ? 'कृपया अपना 10 अंकों का मोबाइल नंबर दर्ज करें।'
          : 'Please enter your 10-digit mobile number.'
      );
      return;
    }

    if (!/^[6-9]\d{9}$/.test(trimmedPhone)) {
      setFieldError(
        isHi
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }

    if (trimmedMessage.length < 5) {
      setFieldError(
        isHi
          ? 'कृपया अपनी समस्या का संक्षिप्त विवरण लिखें (कम से कम 5 अक्षर)।'
          : 'Please describe the issue briefly (at least 5 characters).'
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setFieldError('');

    try {
      const payload = {
        name: trimmedName,
        phone: trimmedPhone,
        ward: form.ward ? `Ward ${form.ward}` : '',
        issueType: form.issueType,
        message: trimmedMessage,
        pagePath: `${window.location.pathname}${window.location.search}`,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      };

      const data = await submitSupportAlert(payload);
      if (data?.success && data?.ticketId) {
        setSubmittedTicket(data.ticketId);
        toast.success(
          isHi
            ? `रिपोर्ट दर्ज हो गई (#${data.ticketId})`
            : `Support report submitted (#${data.ticketId})`
        );
      } else {
        throw new Error(data?.message || 'Unexpected response');
      }
    } catch (error) {
      const serverMsg = error?.response?.data?.message;
      const fallbackMsg = isHi
        ? 'रिपोर्ट भेजने में समस्या आई। कृपया कुछ समय बाद पुनः प्रयास करें।'
        : 'Unable to send your report right now. Please try again later.';
      setFieldError(serverMsg || fallbackMsg);
      toast.error(serverMsg || fallbackMsg);
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isHi ? 'तकनीकी सहायता एवं समर्थन' : 'Technical Help & Support'}
      subtitle={isHi ? 'ग्राम पंचायत सहरी ई-सेवा सहायता केंद्र' : 'Gram Panchayat Sahari Help Desk'}
      icon={<HelpCircle className="w-4 h-4" />}
      maxWidth="max-w-xl"
    >
      <div className="p-4 sm:p-6 space-y-5 text-slate-800">
        {submittedTicket ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h4 className="text-lg font-bold text-slate-900">
                {isHi ? 'आपकी तकनीकी रिपोर्ट प्राप्त हो गई है!' : 'Your Technical Report Has Been Sent!'}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
                {isHi
                  ? 'हमारी तकनीकी टीम को अलर्ट भेज दिया गया है। भविष्य में संदर्भ के लिए यह टिकट आईडी सुरक्षित रखें।'
                  : 'Our technical support team has been alerted. Please save this Ticket ID for future reference.'}
              </p>
            </div>

            <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white border border-emerald-200 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isHi ? 'टिकट आईडी' : 'Ticket ID'}
              </span>
              <span className="font-mono text-lg font-extrabold text-[#0F172A] tracking-wide">
                #{submittedTicket}
              </span>
              <button
                type="button"
                onClick={handleCopyTicket}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label={isHi ? 'टिकट आईडी कॉपी करें' : 'Copy ticket ID'}
              >
                {copiedTicket ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                {isHi ? 'अन्य समस्या बताएं' : 'Report Another Issue'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {isHi ? 'बंद करें' : 'Done / Close'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Section A: Quick Troubleshooting FAQs */}
            <section aria-labelledby="help-faq-heading">
              <h4
                id="help-faq-heading"
                className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5"
              >
                {isHi ? 'त्वरित समाधान (FAQs)' : 'Quick Troubleshooting (FAQs)'}
              </h4>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                {FAQ_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const expanded = openFaqId === item.id;
                  return (
                    <div key={item.id} className="bg-white">
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(expanded ? '' : item.id)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                        aria-expanded={expanded}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-[13px] font-semibold text-slate-800 leading-snug">
                            {isHi ? item.questionHi : item.questionEn}
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                            expanded ? 'rotate-180 text-indigo-600' : ''
                          }`}
                        />
                      </button>
                      {expanded && (
                        <div className="px-3.5 pb-3 pl-[3.25rem] text-xs text-slate-600 leading-relaxed">
                          {isHi ? item.answerHi : item.answerEn}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section B: Report a Technical Issue Form */}
            <section
              aria-labelledby="help-form-heading"
              className="pt-4 border-t border-slate-200"
            >
              <div className="mb-3">
                <h4
                  id="help-form-heading"
                  className="text-sm font-bold text-[#0F172A]"
                >
                  {isHi ? 'तकनीकी समस्या की रिपोर्ट करें' : 'Report a Technical Issue'}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isHi
                    ? 'यह शिकायत नहीं बल्कि वेबसाइट/ऐप की तकनीकी दिक्कत की सूचना है।'
                    : 'Use this form only for portal/app technical errors (not village grievances).'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="help-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {isHi ? 'नाम *' : 'Name *'}
                    </label>
                    <input
                      id="help-name"
                      type="text"
                      required
                      value={form.name}
                      onChange={handleChange('name')}
                      maxLength={100}
                      placeholder={isHi ? 'आपका नाम' : 'Your name'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="help-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {isHi ? 'मोबाइल नंबर *' : 'Phone *'}
                    </label>
                    <input
                      id="help-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      value={form.phone}
                      onChange={handleChange('phone')}
                      maxLength={10}
                      placeholder={isHi ? '10 अंकों का नंबर' : '10-digit number'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="help-issue-type"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {isHi ? 'समस्या का प्रकार *' : 'Issue Type *'}
                    </label>
                    <select
                      id="help-issue-type"
                      value={form.issueType}
                      onChange={handleChange('issueType')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {ISSUE_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>
                          {isHi ? type.labelHi : type.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="help-ward"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {isHi ? 'वार्ड (वैकल्पिक)' : 'Ward (Optional)'}
                    </label>
                    <select
                      id="help-ward"
                      value={form.ward}
                      onChange={handleChange('ward')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">{isHi ? 'चुनें (यदि लागू हो)' : 'Select (optional)'}</option>
                      {[1, 2, 3, 4, 5, 6, 7].map((wardNum) => (
                        <option key={wardNum} value={String(wardNum)}>
                          {isHi ? `वार्ड ${wardNum}` : `Ward ${wardNum}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="help-message"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {isHi ? 'समस्या का विवरण *' : 'Message / Issue Details *'}
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {form.message.length}/2000
                    </span>
                  </div>
                  <textarea
                    id="help-message"
                    required
                    rows={3}
                    maxLength={2000}
                    value={form.message}
                    onChange={handleChange('message')}
                    placeholder={
                      isHi
                        ? 'क्या समस्या आ रही है, संक्षेप में लिखें (जैसे: OTP दबाने के बाद एरर आया)...'
                        : 'Briefly explain what happened (e.g. error shown after tapping Send OTP)...'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y"
                  />
                </div>

                {fieldError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{fieldError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    {isHi
                      ? 'जांच में आसानी के लिए वर्तमान पेज का पता और ब्राउज़र जानकारी अपने-आप साथ भेजी जाएगी।'
                      : 'Current page path and basic browser/device info are attached automatically to help diagnose the issue.'}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isHi ? 'भेजा जा रहा है...' : 'Sending...'}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{isHi ? 'रिपोर्ट भेजें' : 'Send Report'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </section>
          </>
        )}
      </div>
    </Modal>
  );
};

export default HelpModal;
