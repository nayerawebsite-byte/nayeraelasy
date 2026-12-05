'use client';

import React, { useEffect, useState } from 'react';
import type { StudentProgressBarData } from '@/lib/gamification';
import {
  CheckCircle2,
  CircleDot,
  Circle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';

interface StudentProgressBarBannerProps {
  data: StudentProgressBarData;
}

const STORAGE_KEY = 'vm_progress_last_seen_pct';

export function StudentProgressBarBanner({ data }: StudentProgressBarBannerProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (data.percentage <= 0) return;

    const rawPrev = window.sessionStorage.getItem(STORAGE_KEY);
    if (rawPrev === null) {
      window.sessionStorage.setItem(STORAGE_KEY, String(data.percentage));
      return;
    }

    const prevPct = Number(rawPrev);
    if (!Number.isNaN(prevPct) && data.percentage > prevPct) {
      window.sessionStorage.setItem(STORAGE_KEY, String(data.percentage));
      const msg = data.motivationalMessage;
      const showTimer = setTimeout(() => setToastMessage(msg), 0);
      const hideTimer = setTimeout(() => setToastMessage(null), 6500);
      return () => {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
      };
    }
  }, [data.percentage, data.motivationalMessage]);

  return (
    <div className="mb-5 sm:mb-6 w-full text-right">
      {/* إشعار تحفيزي عند التقدم إلى مرحلة جديدة فقط */}
      {toastMessage && (
        <div className="fixed bottom-5 left-5 z-50 max-w-sm bg-emerald-950 text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-emerald-400/50 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex-1 space-y-0.5">
            <p className="text-[11px] font-bold text-emerald-300">تحديث الإنجاز الشخصي</p>
            <p className="text-xs sm:text-sm font-extrabold leading-snug">{toastMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-300 hover:text-white p-1 cursor-pointer"
            aria-label="إغلاق الرسالة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* بطاقة شريط التقدم الشخصي الرئيسي */}
      <div className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-asu-navy">
                  شريط التقدم الشخصي
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  المراحل المكتملة: {data.completedCount} من {data.totalStages}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                المرحلة الحالية:{' '}
                <span className="font-bold text-sky-700">{data.currentStageLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="text-right sm:text-left">
              <span className="text-xl sm:text-2xl font-black font-mono text-asu-navy">
                {data.percentage}%
              </span>
              <span className="block text-[10px] text-slate-400 font-bold">نسبة الإنجاز الكلية</span>
            </div>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              <span>تفاصيل المراحل</span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* شريط التقدم البصري المقسّم إلى 10 أجزاء متساوية */}
        <div
          className="grid grid-cols-10 gap-1 sm:gap-1.5"
          role="progressbar"
          aria-valuenow={data.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="شريط التقدم الشخصي في البرنامج التعليمي"
        >
          {data.stages.map((stage) => (
            <div
              key={stage.id}
              title={`${stage.order}. ${stage.label} (${
                stage.completed ? 'مكتملة' : stage.isCurrent ? 'الحالية' : 'غير مكتملة'
              })`}
              className={`h-3 sm:h-3.5 rounded-full transition-all duration-500 ${
                stage.completed
                  ? 'bg-emerald-500 shadow-2xs'
                  : stage.isCurrent
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {/* دليل الألوان والرسالة التحفيزية الحالية */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex items-center flex-wrap gap-3 text-slate-600 font-semibold">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              <span>مكتملة</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
              <span>الحالية</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" />
              <span>غير مكتملة</span>
            </span>
          </div>

          <p className="text-[11px] sm:text-xs font-bold text-emerald-700 bg-emerald-50/80 border border-emerald-200/80 px-3 py-1 rounded-full">
            {data.motivationalMessage}
          </p>
        </div>

        {/* قائمة المراحل الـ 10 التفصيلية القابلة للطي */}
        {isExpanded && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 animate-in fade-in duration-200">
            {data.stages.map((stage) => (
              <div
                key={stage.id}
                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  stage.completed
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : stage.isCurrent
                    ? 'bg-sky-50/80 border-sky-300 text-sky-900'
                    : 'bg-slate-50 border-slate-200/80 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {stage.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : stage.isCurrent ? (
                    <CircleDot className="w-4 h-4 text-sky-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                  <span className="font-bold truncate">
                    {stage.order}. {stage.label}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold shrink-0 opacity-75">
                  {stage.weight}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
