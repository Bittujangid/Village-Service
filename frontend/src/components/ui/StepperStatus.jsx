import React from 'react';
import { Check, XCircle } from 'lucide-react';
import { useLang } from '../../context/LanguageContext';
import { STATUS_KEYS, normalizeStatusKey } from '../../utils/complaintStatus';

/**
 * Visual 4-stage complaint progress timeline for citizens.
 * Adapts Stage 3 dynamically to show either "Scheduled / In Queue" (amber)
 * or "Forwarded to Department" (indigo), and gracefully renders legacy "Rejected".
 */
const StepperStatus = ({ currentStatus }) => {
  const { lang } = useLang();
  const isHi = lang === 'hi';
  const statusKey = normalizeStatusKey(currentStatus);

  if (statusKey === STATUS_KEYS.REJECTED) {
    return (
      <div className="w-full py-2">
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-bold">
              {isHi ? 'शिकायत अस्वीकृत' : 'Complaint Rejected'}
            </p>
            <p className="text-rose-700 text-[11px] sm:text-xs mt-0.5 leading-relaxed">
              {isHi
                ? 'कृपया नीचे दी गई आधिकारिक टिप्पणी में अस्वीकृति का कारण देखें।'
                : 'Please review the reason in the official remark below.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Stage 3 reflects whether the complaint is queued locally or forwarded to another department
  const stage3Label =
    statusKey === STATUS_KEYS.SCHEDULED
      ? (isHi ? 'योजना में शामिल' : 'Scheduled / In Queue')
      : statusKey === STATUS_KEYS.FORWARDED
      ? (isHi ? 'विभाग को भेजा गया' : 'Forwarded')
      : (isHi ? 'प्रक्रियाधीन' : 'In Action');

  const steps = [
    {
      id: 1,
      label: isHi ? 'लंबित' : 'Pending Review',
      shortLabel: isHi ? 'दर्ज' : 'Pending',
    },
    {
      id: 2,
      label: isHi ? 'जांच में / सत्यापित' : 'Under Review',
      shortLabel: isHi ? 'जांच में' : 'Verified',
    },
    {
      id: 3,
      label: stage3Label,
      shortLabel:
        statusKey === STATUS_KEYS.SCHEDULED
          ? (isHi ? 'योजना में' : 'Queued')
          : statusKey === STATUS_KEYS.FORWARDED
          ? (isHi ? 'विभाग में' : 'Forwarded')
          : (isHi ? 'प्रक्रिया' : 'Action'),
    },
    {
      id: 4,
      label: isHi ? 'समाधान हो गया' : 'Resolved',
      shortLabel: isHi ? 'समाधान' : 'Resolved',
    },
  ];

  // Map canonical status key to active step (1..4)
  let currentStep = 1;
  if (statusKey === STATUS_KEYS.RESOLVED) {
    currentStep = 4;
  } else if (statusKey === STATUS_KEYS.SCHEDULED || statusKey === STATUS_KEYS.FORWARDED) {
    currentStep = 3;
  } else if (statusKey === STATUS_KEYS.UNDER_REVIEW) {
    currentStep = 2;
  }

  // Match active step ring & progress bar color to the status tag color
  let activeLineClass = 'bg-[#0F172A]';
  let currentNodeClass = 'bg-white border-2 border-[#0F172A] text-[#0F172A] ring-4 ring-slate-200';
  let currentTextClass = 'text-[#0F172A] font-bold';

  if (statusKey === STATUS_KEYS.UNDER_REVIEW) {
    activeLineClass = 'bg-sky-600';
    currentNodeClass = 'bg-white border-2 border-sky-600 text-sky-700 ring-4 ring-sky-100';
    currentTextClass = 'text-sky-700 font-bold';
  } else if (statusKey === STATUS_KEYS.SCHEDULED) {
    activeLineClass = 'bg-amber-500';
    currentNodeClass = 'bg-white border-2 border-amber-500 text-amber-700 ring-4 ring-amber-100';
    currentTextClass = 'text-amber-700 font-bold';
  } else if (statusKey === STATUS_KEYS.FORWARDED) {
    activeLineClass = 'bg-indigo-600';
    currentNodeClass = 'bg-white border-2 border-indigo-600 text-indigo-700 ring-4 ring-indigo-100';
    currentTextClass = 'text-indigo-700 font-bold';
  } else if (statusKey === STATUS_KEYS.RESOLVED) {
    activeLineClass = 'bg-emerald-600';
    currentNodeClass = 'bg-emerald-600 border-2 border-emerald-600 text-white ring-4 ring-emerald-100';
    currentTextClass = 'text-emerald-700 font-bold';
  }

  const progressPercent = ((Math.max(1, currentStep) - 1) / (steps.length - 1)) * 100;

  return (
    <div className="w-full py-3">
      <div className="relative flex items-start justify-between">
        {/* Background track */}
        <div
          className="absolute left-4 right-4 top-4 sm:top-5 h-1 -translate-y-1/2 bg-slate-200 rounded-full"
          aria-hidden="true"
        />

        {/* Active progress track */}
        <div
          className="absolute left-4 right-4 top-4 sm:top-5 h-1 -translate-y-1/2 rounded-full overflow-hidden"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${activeLineClass}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Step Nodes */}
        {steps.map((step) => {
          const isResolvedFinal = statusKey === STATUS_KEYS.RESOLVED && step.id === 4;
          const isCompleted = step.id < currentStep || isResolvedFinal;
          const isCurrent = step.id === currentStep && !isResolvedFinal;

          let nodeClasses = 'bg-white border-2 border-slate-300 text-slate-400';
          if (isResolvedFinal) {
            nodeClasses = currentNodeClass;
          } else if (isCompleted) {
            nodeClasses = 'bg-emerald-600 text-white border-2 border-emerald-600';
          } else if (isCurrent) {
            nodeClasses = currentNodeClass;
          }

          return (
            <div key={step.id} className="relative z-10 flex flex-col items-center flex-1 min-w-0 px-0.5">
              <div
                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-colors duration-200 ${nodeClasses}`}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                ) : (
                  <span className="tabular-nums">{step.id}</span>
                )}
              </div>

              <div className="mt-2 text-center w-full">
                <p
                  className={`sm:hidden text-[10px] leading-tight font-semibold truncate ${
                    isCurrent || isResolvedFinal
                      ? currentTextClass
                      : isCompleted
                      ? 'text-slate-800'
                      : 'text-slate-400'
                  }`}
                >
                  {step.shortLabel}
                </p>
                <p
                  className={`hidden sm:block text-xs leading-snug font-semibold ${
                    isCurrent || isResolvedFinal
                      ? currentTextClass
                      : isCompleted
                      ? 'text-slate-800'
                      : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StepperStatus;
