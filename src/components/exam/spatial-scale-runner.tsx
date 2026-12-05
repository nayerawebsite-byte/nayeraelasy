'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { submitSpatialScaleAction } from '@/lib/actions/student.actions';
import {
  SPATIAL_SCALE_INSTRUCTIONS,
  SPATIAL_SCALE_TOTAL_ITEMS,
  type SpatialScaleSection,
  type SpatialScaleType,
} from '@/lib/spatial-scale';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Maximize2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

interface SpatialScaleRunnerProps {
  scaleType: SpatialScaleType;
  scaleTitle: string;
  sections: SpatialScaleSection[];
  onCompleteRedirectUrl: string;
}

const OPTION_LETTERS = ['أ', 'ب', 'ج', 'د'];

export function SpatialScaleRunner({
  scaleType,
  scaleTitle,
  sections,
  onCompleteRedirectUrl,
}: SpatialScaleRunnerProps) {
  const router = useRouter();
  const draftStorageKey = `vm_draft_scale_${scaleType}`;
  const [hasStarted, setHasStarted] = useState(false);
  const [sectionIdx, setSectionIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [draftRestored, setDraftRestored] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [zoomImage, setZoomImage] = useState<{ url: string; label: string } | null>(null);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const hasHydratedDraftRef = useRef(false);

  // استرجاع مسودة المقياس المحفوظة محلياً عند إعادة فتح الصفحة
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(draftStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            answers?: Record<string, number>;
            sectionIdx?: number;
          };
          if (parsed.answers && typeof parsed.answers === 'object') {
            const restored: Record<string, number> = {};
            for (const [k, v] of Object.entries(parsed.answers)) {
              if (typeof v === 'number' && !Number.isNaN(v)) {
                restored[k] = v;
              }
            }
            if (Object.keys(restored).length > 0) {
              setAnswers(restored);
              if (
                typeof parsed.sectionIdx === 'number' &&
                parsed.sectionIdx >= 0 &&
                parsed.sectionIdx < sections.length
              ) {
                setSectionIdx(parsed.sectionIdx);
              }
              setHasStarted(true);
              setDraftRestored(true);
            }
          }
        }
      } catch {
        // ignore corrupted storage
      } finally {
        hasHydratedDraftRef.current = true;
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [draftStorageKey, sections.length]);

  // حفظ تلقائي محلي للإجابات دون أي طلبات شبكة
  useEffect(() => {
    if (typeof window === 'undefined' || !hasHydratedDraftRef.current || result) return;
    try {
      if (Object.keys(answers).length > 0) {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({ answers, sectionIdx })
        );
      }
    } catch {
      // ignore storage quota errors
    }
  }, [answers, sectionIdx, draftStorageKey, result]);

  const totalItems = SPATIAL_SCALE_TOTAL_ITEMS;
  const answeredCount = useMemo(
    () => Object.values(answers).filter((v) => v !== undefined && v !== null).length,
    [answers]
  );

  const currentSection = sections[sectionIdx];

  const handleSelect = (itemId: string, value: number) => {
    setErrorMessage(null);
    setAnswers((prev) => ({ ...prev, [itemId]: value }));
  };

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNextSection = () => {
    setErrorMessage(null);
    if (sectionIdx < sections.length - 1) {
      setSectionIdx((prev) => prev + 1);
      scrollToTop();
    }
  };

  const handlePrevSection = () => {
    setErrorMessage(null);
    if (sectionIdx > 0) {
      setSectionIdx((prev) => prev - 1);
      scrollToTop();
    }
  };

  const handleSubmit = async () => {
    // التحقق من إجابة جميع المفردات الـ 45
    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const missingItem = sections[sIdx].items.find(
        (it) => answers[it.id] === undefined || answers[it.id] === null
      );
      if (missingItem) {
        setSectionIdx(sIdx);
        setErrorMessage(
          `تنبيه: يرجى الإجابة على جميع مفردات المقياس الـ ${totalItems} قبل التسليم. تم نقلك إلى القسم (${sIdx + 1}) - المفردة رقم (${missingItem.number}) التي لم تُجب بعد (المتبقي ${totalItems - answeredCount}).`
        );
        setTimeout(() => {
          const el = document.getElementById(`spatial-item-${missingItem.number}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            scrollToTop();
          }
        }, 120);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await submitSpatialScaleAction(scaleType, answers);
      if (res.success && res.score !== undefined && res.total !== undefined) {
        try {
          window.localStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
        setResult({ score: res.score, total: res.total });
        router.refresh();
      } else {
        setErrorMessage(res.error || 'تعذر حفظ إجابات المقياس، يرجى المحاولة مجدداً.');
      }
    } catch {
      setErrorMessage('حدث خطأ غير متوقع أثناء تسليم المقياس.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 1. شاشة اكتمال المقياس
  if (result) {
    const isPreScale = scaleType === 'pre_scale';
    return (
      <Card className="max-w-xl mx-auto text-center p-6 sm:p-8 shadow-2xl border border-asu-gold/40 bg-white">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-inner">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <Badge variant="success" className="mb-3 px-3 py-1 text-xs font-bold">
          {isPreScale ? 'تم إتمام المقياس القبلي بنجاح' : 'تم إتمام المقياس البعدي بنجاح'}
        </Badge>

        <h2 className="text-xl sm:text-2xl font-black text-asu-navy mb-2">
          شكراً لك! تم حفظ إجابات مقياس الذكاء البصري المكاني
        </h2>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
          {isPreScale
            ? 'أتممت بنجاح مرحلتَي الاختبار القبلي والمقياس القبلي. يمكنك الآن الانتقال لبدء دراسة الموديولات التعليمية الأربعة.'
            : 'أتممت بنجاح جميع مراحل البرنامج التعليمي (الاختبار البعدي والمقياس البعدي). يمكنك الآن استعراض تقرير الإنجاز النهائي.'}
        </p>

        <Link href={onCompleteRedirectUrl} className="inline-block w-full sm:w-auto">
          <Button
            variant="gold"
            size="lg"
            className="w-full sm:w-auto gap-2 font-black shadow-lg shadow-asu-gold/25"
          >
            <span>
              {isPreScale ? 'الانتقال لدراسة الموديولات' : 'عرض تقرير الإنجاز النهائي'}
            </span>
            <ArrowLeft className="w-4 h-4 mr-1" />
          </Button>
        </Link>
      </Card>
    );
  }

  // 2. شاشة التعليمات الرسمية قبل البدء
  if (!hasStarted) {
    return (
      <div className="max-w-3xl mx-auto text-right">
        <Card className="p-0 border-2 border-asu-gold/40 shadow-xl bg-white overflow-hidden rounded-3xl">
          <CardHeader className="bg-gradient-to-l from-asu-navy-dark via-asu-navy to-[#1b2c6e] text-white p-6 sm:p-8 space-y-2.5">
            <Badge className="bg-asu-gold/20 text-asu-gold-light border border-asu-gold/40 w-fit text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 ml-1.5 inline" />
              جامعة طنطا • كلية التربية النوعية
            </Badge>
            <CardTitle className="text-xl sm:text-2xl md:text-3xl font-black text-white leading-snug drop-shadow-xs">
              {scaleTitle}
            </CardTitle>
            <p className="text-xs sm:text-sm text-slate-200 font-medium">
              {SPATIAL_SCALE_INSTRUCTIONS.title} • 45 مفردة عبر 6 مكونات بصرية ومكانية
            </p>
          </CardHeader>

          <CardContent className="p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <p className="font-black text-base text-asu-navy">
                {SPATIAL_SCALE_INSTRUCTIONS.salutation}
              </p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {SPATIAL_SCALE_INSTRUCTIONS.goal}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <h3 className="text-xs sm:text-sm font-black text-asu-navy flex items-center gap-2">
                <Compass className="w-4 h-4 text-asu-gold-dark" />
                <span>مكونات المقياس (45 مفردة):</span>
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-bold text-slate-700">
                {SPATIAL_SCALE_INSTRUCTIONS.breakdown.map((b) => (
                  <li
                    key={b}
                    className="p-2.5 rounded-xl bg-white border border-slate-200/80 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs sm:text-sm font-black text-asu-navy">تعليمات التطبيق:</h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pr-5">
                {SPATIAL_SCALE_INSTRUCTIONS.rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="pt-2">
              <Button
                type="button"
                variant="gold"
                size="lg"
                onClick={() => {
                  setHasStarted(true);
                  scrollToTop();
                }}
                className="w-full gap-2 font-black text-sm sm:text-base shadow-lg shadow-asu-gold/25 cursor-pointer"
              >
                <span>بدء مقياس الذكاء البصري المكاني الآن</span>
                <ArrowLeft className="w-4 h-4 mr-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 3. شاشة عرض أقسام المقياس الستة التفاعلية
  return (
    <div className="max-w-5xl mx-auto space-y-5 text-right pb-12">
      {/* رأس المقياس وشريط التنقل بين الأقسام الستة */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-asu-navy">{scaleTitle}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{currentSection.title}</p>
            {draftRestored && (
              <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                ✓ تم استرجاع مسودة إجاباتك المحفوظة تلقائياً
              </p>
            )}
          </div>
          <Badge variant="gold" className="text-xs font-mono font-black w-fit px-3 py-1">
            المُجاب: {answeredCount} / {totalItems}
          </Badge>
        </div>

        {/* أزرار الأقسام الـ 6 */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {sections.map((sec, idx) => {
            const secAnswered = sec.items.filter(
              (it) => answers[it.id] !== undefined && answers[it.id] !== null
            ).length;
            const isSecDone = secAnswered === sec.items.length;
            const isActive = idx === sectionIdx;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSectionIdx(idx);
                  scrollToTop();
                }}
                className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-xs font-bold ${
                  isActive
                    ? 'bg-asu-navy text-white border-asu-gold shadow-sm'
                    : isSecDone
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="block font-black">القسم {idx + 1}</span>
                <span className="block text-[10px] font-mono opacity-80">
                  {secAnswered}/{sec.items.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* رسالة الخطأ أو التنبيه */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 text-xs sm:text-sm font-bold flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* بطاقة تعليمات القسم الحالي */}
      <div className="p-4 sm:p-5 rounded-2xl bg-asu-navy-50/70 border border-asu-navy/15 space-y-1">
        <h2 className="text-sm sm:text-base font-black text-asu-navy">{currentSection.title}</h2>
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          {currentSection.instruction}
        </p>
      </div>

      {/* محتوى القسم 1: لوحتا المجموعة 1 والمجموعة 2 + 25 مفردة */}
      {currentSection.kind === 'group_match' && currentSection.sharedImages && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {currentSection.sharedImages.map((img) => (
              <Card key={img.label} className="border-slate-200 bg-white overflow-hidden">
                <CardHeader className="py-3 px-4 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
                  <CardTitle className="text-sm font-black text-asu-navy">{img.label}</CardTitle>
                  <button
                    type="button"
                    onClick={() => setZoomImage(img)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-asu-navy cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>تكبير</span>
                  </button>
                </CardHeader>
                <CardContent className="p-3 bg-white flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={img.label}
                    loading="lazy"
                    decoding="async"
                    onClick={() => setZoomImage(img)}
                    className="w-full h-auto max-h-[420px] object-contain cursor-pointer rounded-lg"
                  />
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-slate-200 bg-white">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="text-sm sm:text-base font-black text-asu-navy">
                اختر رقم الشكل المطابق في المجموعة (2) لكل شكل من (1) إلى (25):
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {currentSection.items.map((item) => {
                const val = answers[item.id];
                const isAnswered = val !== undefined && val !== null;
                return (
                  <div
                    key={item.id}
                    id={`spatial-item-${item.number}`}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      isAnswered
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-800">
                      الشكل <strong className="text-asu-navy font-mono">({item.number})</strong> يماثله:
                    </span>
                    <select
                      value={isAnswered ? String(val) : ''}
                      onChange={(e) => {
                        const num = Number(e.target.value);
                        if (e.target.value !== '' && !Number.isNaN(num)) {
                          handleSelect(item.id, num);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-mono font-black text-asu-navy min-w-[92px] cursor-pointer"
                    >
                      <option value="">اختر رقم</option>
                      {Array.from({ length: 25 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* محتوى الأقسام 2 و 3 و 4: صورة السؤال + 4 صور بدائل (أ، ب، ج، د) */}
      {currentSection.kind === 'visual_options' && (
        <div className="space-y-5">
          {currentSection.items.map((item) => {
            const selected = answers[item.id];
            return (
              <Card
                key={item.id}
                id={`spatial-item-${item.number}`}
                className={`border-2 transition-colors bg-white ${
                  selected !== undefined ? 'border-emerald-300' : 'border-slate-200'
                }`}
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-asu-navy text-asu-gold-light font-mono font-black text-sm flex items-center justify-center shrink-0">
                        {item.number}
                      </span>
                      <span className="text-xs sm:text-sm font-black text-asu-navy">
                        المفردة رقم ({item.number}) — الشكل الأصلي:
                      </span>
                    </div>

                    {item.promptImage && (
                      <div
                        onClick={() =>
                          setZoomImage({ url: item.promptImage!, label: `الشكل الأصلي (${item.number})` })
                        }
                        className="p-2 rounded-xl bg-white border border-slate-300 shadow-2xs cursor-pointer hover:border-asu-gold self-start sm:self-auto"
                        title="اضغط للتكبير"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.promptImage}
                          alt={`الشكل الأصلي للمفردة ${item.number}`}
                          loading="lazy"
                          decoding="async"
                          className="h-24 sm:h-28 w-auto object-contain mx-auto"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(item.optionImages || []).map((optImg, optIdx) => {
                      const isSelected = selected === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelect(item.id, optIdx)}
                          className={`p-3 rounded-2xl border-2 transition-all cursor-pointer flex flex-col items-center justify-between gap-2 bg-white ${
                            isSelected
                              ? 'border-asu-gold bg-asu-gold-50/60 ring-2 ring-asu-gold/30 shadow-md'
                              : 'border-slate-200 hover:border-asu-navy/40'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between">
                            <span
                              className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center ${
                                isSelected
                                  ? 'bg-asu-navy text-asu-gold-light'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {OPTION_LETTERS[optIdx]}
                            </span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                          </div>

                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={optImg}
                            alt={`البديل ${OPTION_LETTERS[optIdx]} للمفردة ${item.number}`}
                            loading="lazy"
                            decoding="async"
                            className="h-24 sm:h-28 w-auto object-contain"
                          />
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* محتوى القسم 5: طي الورق والثقوب (40 - 42) */}
      {currentSection.kind === 'paper_fold' && (
        <div className="space-y-5">
          {currentSection.items.map((item) => {
            const selected = answers[item.id];
            return (
              <Card
                key={item.id}
                id={`spatial-item-${item.number}`}
                className={`border-2 transition-colors bg-white ${
                  selected !== undefined ? 'border-emerald-300' : 'border-slate-200'
                }`}
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-asu-navy text-asu-gold-light font-mono font-black text-sm flex items-center justify-center shrink-0">
                        {item.number}
                      </span>
                      <span className="text-xs sm:text-sm font-black text-asu-navy">
                        المفردة رقم ({item.number})
                      </span>
                    </div>
                    {item.promptImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage({ url: item.promptImage!, label: `الشكل (${item.number})` })
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-asu-navy cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>تكبير الرسم</span>
                      </button>
                    )}
                  </div>

                  {item.promptImage && (
                    <div
                      onClick={() =>
                        setZoomImage({ url: item.promptImage!, label: `الشكل (${item.number})` })
                      }
                      className="p-3 rounded-2xl bg-white border border-slate-200 cursor-pointer hover:border-asu-gold flex justify-center"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.promptImage}
                        alt={`طي الورقة للمفردة ${item.number}`}
                        loading="lazy"
                        decoding="async"
                        className="w-full max-w-2xl h-auto object-contain"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(item.options || []).map((optText, optIdx) => {
                      const isSelected = selected === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelect(item.id, optIdx)}
                          className={`p-3 rounded-xl border-2 text-right transition-all cursor-pointer flex items-center gap-2.5 ${
                            isSelected
                              ? 'border-asu-gold bg-asu-navy text-white shadow-sm'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-asu-gold text-slate-950'
                                : 'bg-white border border-slate-200 text-asu-navy'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx]}
                          </span>
                          <span className="text-xs sm:text-sm font-bold">{optText}</span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* محتوى القسم 6: الخرائط والمخططات (43 - 45) */}
      {currentSection.kind === 'map_directions' && (
        <div className="space-y-5">
          {currentSection.sharedImages?.[0] && (
            <Card className="border-slate-200 bg-white overflow-hidden">
              <CardHeader className="py-3 px-4 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-black text-asu-navy">
                  {currentSection.sharedImages[0].label}
                </CardTitle>
                <button
                  type="button"
                  onClick={() => setZoomImage(currentSection.sharedImages![0])}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-asu-navy cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>تكبير الخريطة</span>
                </button>
              </CardHeader>
              <CardContent className="p-3 sm:p-4 bg-white flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentSection.sharedImages[0].url}
                  alt={currentSection.sharedImages[0].label}
                  loading="lazy"
                  decoding="async"
                  onClick={() => setZoomImage(currentSection.sharedImages![0])}
                  className="w-full max-w-3xl h-auto object-contain cursor-pointer rounded-xl"
                />
              </CardContent>
            </Card>
          )}

          {currentSection.items.map((item) => {
            const selected = answers[item.id];
            return (
              <Card
                key={item.id}
                id={`spatial-item-${item.number}`}
                className={`border-2 transition-colors bg-white ${
                  selected !== undefined ? 'border-emerald-300' : 'border-slate-200'
                }`}
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-xl bg-asu-navy text-asu-gold-light font-mono font-black text-sm flex items-center justify-center shrink-0">
                      {item.number}
                    </span>
                    <p className="text-xs sm:text-sm font-black text-slate-900 leading-relaxed pt-1">
                      {item.promptText}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(item.options || []).map((optText, optIdx) => {
                      const isSelected = selected === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelect(item.id, optIdx)}
                          className={`p-3 rounded-xl border-2 text-right transition-all cursor-pointer flex items-center gap-2.5 ${
                            isSelected
                              ? 'border-asu-gold bg-asu-navy text-white shadow-sm'
                              : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-asu-gold text-slate-950'
                                : 'bg-white border border-slate-200 text-asu-navy'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx]}
                          </span>
                          <span className="text-xs sm:text-sm font-bold">{optText}</span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* أزرار التنقل بين الأقسام وزر التسليم النهائي */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="md"
          disabled={sectionIdx === 0 || isSubmitting}
          onClick={handlePrevSection}
          className="gap-1.5 text-xs sm:text-sm font-bold"
        >
          <ArrowRight className="w-4 h-4" />
          <span>القسم السابق</span>
        </Button>

        {sectionIdx < sections.length - 1 ? (
          <Button
            type="button"
            variant="gold"
            size="lg"
            onClick={handleNextSection}
            className="gap-2 font-black text-xs sm:text-sm cursor-pointer shadow-md shadow-asu-gold/20"
          >
            <span>القسم التالي ({sectionIdx + 2} من {sections.length})</span>
            <ArrowLeft className="w-4 h-4 mr-1" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="gold"
            size="lg"
            disabled={isSubmitting}
            onClick={handleSubmit}
            className="gap-2 font-black text-xs sm:text-sm cursor-pointer shadow-lg shadow-asu-gold/25"
          >
            <Send className="w-4 h-4 ml-1" />
            <span>{isSubmitting ? 'جاري حفظ المقياس...' : 'تسليم مقياس الذكاء البصري المكاني'}</span>
          </Button>
        )}
      </div>

      {/* نافذة تكبير الصور */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col justify-between p-4 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between text-white pb-2 border-b border-white/10">
            <span className="text-xs sm:text-sm font-bold text-asu-gold-light">{zoomImage.label}</span>
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 flex items-center justify-center p-2 overflow-auto"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImage.url}
              alt={zoomImage.label}
              className="max-w-full max-h-[85vh] object-contain bg-white p-3 rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
