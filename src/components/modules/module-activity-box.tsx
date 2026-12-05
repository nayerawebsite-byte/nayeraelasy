'use client';

import React, { useState } from 'react';
import { submitModuleActivityAction } from '@/lib/actions/module.actions';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Send,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Edit3,
  Maximize2,
  X,
  ArrowRight,
  ArrowLeft,
  Table as TableIcon,
  HelpCircle,
  ExternalLink,
  Check,
  Clock,
  Award,
  FileCheck2,
} from 'lucide-react';
import type { ModuleActivity, StudentActivitySubmission } from '@/lib/types/database';

interface MuseumComparisonRow {
  id: number;
  criterion: string;
  traditional: string;
  virtual: string;
}

interface ActivityQuestionItem {
  id: number;
  question: string;
  answer: string;
}

interface ModuleActivityBoxProps {
  moduleId: string;
  activityTitle: string;
  activityDescription: string;
  activityImageUrl?: string;
  activities?: ModuleActivity[];
  existingSubmission?: StudentActivitySubmission | null;
  isQuizUnlocked?: boolean;
  onActivityCompleted?: () => void;
  onProceedToQuiz?: () => void;
  onBackToSlides?: () => void;
}

const COMPARISON_ROW_REGEX =
  /^\d+\.\s*(.+?)\s*—\s*المتحف التقليدي:\s*(.+?)\s*\|\s*المتحف الافتراضي:\s*(.+)$/;

function SubmittedActivitySummary({ text }: { text?: string }) {
  if (!text || !text.trim()) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        تم تسليم النشاط بنجاح.
      </div>
    );
  }

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sections: { title: string; items: string[] }[] = [];
  let current: { title: string; items: string[] } | null = null;

  for (const line of lines) {
    if (line.startsWith('===') && line.endsWith('===')) {
      continue;
    }
    if (line.startsWith('---') && line.endsWith('---')) {
      const cleanTitle = line.replace(/^-+\s*/, '').replace(/\s*-+$/, '').trim();
      current = { title: cleanTitle, items: [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { title: 'إجابات الأنشطة التطبيقية', items: [] };
      sections.push(current);
    }
    current.items.push(line);
  }

  return (
    <div className="space-y-4">
      {sections.map((sec, sIdx) => {
        const compRows = sec.items
          .map((item) => item.match(COMPARISON_ROW_REGEX))
          .filter((m): m is RegExpMatchArray => m !== null);
        const isComparisonTable =
          compRows.length > 0 && compRows.length === sec.items.length;

        return (
          <div
            key={sIdx}
            className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden"
          >
            <div className="px-4 py-3 sm:px-5 bg-gradient-to-r from-slate-50 via-white to-asu-gold-50/30 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-asu-navy text-asu-gold text-xs font-black flex items-center justify-center shrink-0 font-mono shadow-2xs">
                  {sIdx + 1}
                </span>
                <h4 className="text-xs sm:text-sm font-black text-asu-navy">
                  {sec.title}
                </h4>
              </div>
              <Badge
                variant="success"
                className="text-[10px] font-bold gap-1 shrink-0"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>تم الحل</span>
              </Badge>
            </div>

            <div className="p-4 sm:p-5">
              {isComparisonTable ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-right text-xs sm:text-sm min-w-[520px]">
                    <thead>
                      <tr className="bg-asu-navy text-white text-xs font-black">
                        <th className="p-2.5 w-10 text-center">م</th>
                        <th className="p-2.5 w-40">وجه المقارنة</th>
                        <th className="p-2.5">المتحف التقليدي</th>
                        <th className="p-2.5">المتحف الافتراضي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {compRows.map((m, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}
                        >
                          <td className="p-2.5 text-center font-mono font-bold text-slate-500">
                            {rIdx + 1}
                          </td>
                          <td className="p-2.5 font-extrabold text-asu-navy">
                            {m[1].trim()}
                          </td>
                          <td className="p-2.5 text-slate-800 font-medium leading-relaxed">
                            {m[2].trim()}
                          </td>
                          <td className="p-2.5 text-slate-800 font-medium leading-relaxed">
                            {m[3].trim()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sec.items.map((item, iIdx) => {
                    if (item.includes('|')) {
                      const parts = item.split('|').map((p) => p.trim());
                      return (
                        <div
                          key={iIdx}
                          className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                        >
                          <span className="font-bold text-slate-800">
                            {parts[0].replace(/^\d+[\.\)]\s*/, '')}
                          </span>
                          {parts[1] && (
                            <span className="font-semibold text-asu-navy bg-white px-2.5 py-1 rounded-lg border border-slate-200/80">
                              {parts[1]}
                            </span>
                          )}
                        </div>
                      );
                    }

                    const colonIndex = item.indexOf(':');
                    if (colonIndex > 0) {
                      const rawLabel = item.substring(0, colonIndex).trim();
                      const cleanLabel = rawLabel
                        .replace(/^\d+[\.\)]\s*/, '')
                        .replace(/^[-*•]\s*/, '')
                        .trim();
                      const val = item.substring(colonIndex + 1).trim();

                      return (
                        <div
                          key={iIdx}
                          className="p-3 sm:p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5"
                        >
                          <div className="flex items-center gap-2 text-xs font-extrabold text-asu-navy">
                            <span className="w-5 h-5 rounded-md bg-asu-navy/10 text-asu-navy text-[10px] font-mono font-black flex items-center justify-center shrink-0">
                              {iIdx + 1}
                            </span>
                            <span>{cleanLabel}</span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                            {/^https?:\/\//i.test(val) ? (
                              <a
                                href={val}
                                target="_blank"
                                rel="noopener noreferrer"
                                dir="ltr"
                                className="inline-flex items-center gap-1.5 text-sky-700 hover:text-sky-900 underline font-bold break-all"
                              >
                                <span>{val}</span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </a>
                            ) : (
                              val || '—'
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={iIdx}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs sm:text-sm text-slate-800 leading-relaxed font-medium"
                      >
                        {item}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ModuleActivityBox({
  moduleId,
  activityTitle,
  activityDescription,
  activityImageUrl,
  activities = [],
  existingSubmission,
  onActivityCompleted,
  onProceedToQuiz,
  onBackToSlides,
}: ModuleActivityBoxProps) {
  // الأنشطة المتاحة (إذا توفرت قائمة الأنشطة نستخدمها، وإلا نستخدم النشاط الفردي)
  const resolvedActivities: ModuleActivity[] =
    activities && activities.length > 0
      ? activities
      : [
          {
            id: 'act-1',
            title: activityTitle,
            description: activityDescription,
            imageUrl: activityImageUrl,
          },
        ];

  const [activeActivityIndex, setActiveActivityIndex] = useState(0);

  // =========================================================================
  // إجابات الموديول الأول (مدخل إلى المتاحف الافتراضية)
  // =========================================================================
  // النشاط 1: مقارنة بين المتحف التقليدي والمتحف الافتراضي
  const [m1Act1Comparison, setM1Act1Comparison] = useState<MuseumComparisonRow[]>([
    { id: 1, criterion: 'مكان الزيارة', traditional: '', virtual: '' },
    { id: 2, criterion: 'نوع المعروضات', traditional: '', virtual: '' },
    { id: 3, criterion: 'طريقة التجول', traditional: '', virtual: '' },
    { id: 4, criterion: 'درجة التفاعل', traditional: '', virtual: '' },
    { id: 5, criterion: 'إمكانية الوصول', traditional: '', virtual: '' },
    { id: 6, criterion: 'التكلفة والوقت', traditional: '', virtual: '' },
  ]);

  // النشاط 2: تحليل نموذج متحف افتراضي (6 أسئلة)
  const [m1Act2Answers, setM1Act2Answers] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'ما موضوع المتحف؟', answer: '' },
    { id: 2, question: 'ما نوع المعروضات المستخدمة؟', answer: '' },
    { id: 3, question: 'هل توجد معلومات توضيحية كافية؟', answer: '' },
    { id: 4, question: 'هل التنقل داخل المتحف سهل؟', answer: '' },
    { id: 5, question: 'ما أكثر عنصر جذب انتباهك؟', answer: '' },
    { id: 6, question: 'ما نقطة الضعف التي يمكن تحسينها؟', answer: '' },
  ]);

  // =========================================================================
  // إجابات الموديول الثاني (المتاحف الافتراضية في التعليم)
  // =========================================================================
  // النشاط 1: تحليل موقف تعليمي (5 أسئلة)
  const [m2Act1Answers, setM2Act1Answers] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'ما الهدف من استخدام المتحف الافتراضي في هذا الموقف؟', answer: '' },
    { id: 2, question: 'ما الفوائد التي يمكن أن يحققها للمتعلمين؟', answer: '' },
    { id: 3, question: 'ما دور المعلم قبل الزيارة الافتراضية؟', answer: '' },
    { id: 4, question: 'ما دور المتعلم أثناء الزيارة؟', answer: '' },
    { id: 5, question: 'ما النشاط المناسب بعد انتهاء الزيارة؟', answer: '' },
  ]);

  // النشاط 2: اقتراح توظيف تعليمي (7 بنود)
  const [m2Act2Proposal, setM2Act2Proposal] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'المقرر / الموضوع المختار', answer: '' },
    { id: 2, question: 'عنوان المتحف المقترح', answer: '' },
    { id: 3, question: 'الهدف التعليمي', answer: '' },
    { id: 4, question: 'نوع المعروضات', answer: '' },
    { id: 5, question: 'الفئة المستهدفة', answer: '' },
    { id: 6, question: 'طريقة استخدامه داخل الدرس', answer: '' },
    { id: 7, question: 'أسلوب تقويم الطلاب بعد الزيارة', answer: '' },
  ]);

  // =========================================================================
  // إجابات الموديول الثالث (أسس تصميم وإنتاج المتاحف الافتراضية)
  // =========================================================================
  // النشاط 1: إعداد تصور أولي لمتحف افتراضي (8 عناصر بدون صورة)
  const [m3Act1Blueprint, setM3Act1Blueprint] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'عنوان المتحف', answer: '' },
    { id: 2, question: 'الفئة المستهدفة', answer: '' },
    { id: 3, question: 'الهدف العام', answer: '' },
    { id: 4, question: 'عدد القاعات', answer: '' },
    { id: 5, question: 'عنوان كل قاعة', answer: '' },
    { id: 6, question: 'نوع المعروضات', answer: '' },
    { id: 7, question: 'الوسائط المقترحة', answer: '' },
    { id: 8, question: 'مسار الزيارة', answer: '' },
  ]);

  // النشاط 2: تنظيم معروضات داخل قاعات (4 عناصر مطلوبة مع الصورة)
  const [m3Act2Halls, setM3Act2Halls] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'تسمية القاعات', answer: '' },
    { id: 2, question: 'توزيع المعروضات', answer: '' },
    { id: 3, question: 'تحديد ترتيب المعروضات داخل كل قاعة', answer: '' },
    { id: 4, question: 'توضيح منطق التنظيم المستخدم', answer: '' },
  ]);

  // =========================================================================
  // إجابات الموديول الرابع (تصميم وإنتاج متحف افتراضي متكامل عبر ArtSteps)
  // =========================================================================
  const [m4ProjectFields, setM4ProjectFields] = useState<ActivityQuestionItem[]>([
    { id: 1, question: 'عنوان المتحف الافتراضي', answer: '' },
    { id: 2, question: 'المقرر الدراسي والفئة المستهدفة', answer: '' },
    { id: 3, question: 'الأهداف التعليمية والموضوعات التي يتناولها المتحف', answer: '' },
    { id: 4, question: 'وصف الهيكل البنائي والبيئة الداخلية للقاعات (عدد القاعات، الألوان والخامات)', answer: '' },
    { id: 5, question: 'أنواع المعروضات والوسائط المتعددة وتنظيمها داخل القاعات', answer: '' },
    { id: 6, question: 'مسار الزيارة الافتراضية الموجهة ونقاط الكاميرا', answer: '' },
    { id: 7, question: 'نتائج المعاينة والمراجعة والتحسينات قبل النشر', answer: '' },
    { id: 8, question: 'رابط المتحف الافتراضي المنشور على منصة ArtSteps', answer: '' },
  ]);

  // تحديث بيانات المشروع النهائي للموديول الرابع
  const handleM4ProjectChange = (id: number, val: string) => {
    setStatusMessage(null);
    setM4ProjectFields((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  // حالات الإرسال والتحرير
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(!!existingSubmission);
  const [submittedText, setSubmittedText] = useState<string>(
    existingSubmission?.answerText || ''
  );
  const [submittedAtLocal, setSubmittedAtLocal] = useState<string | undefined>(
    existingSubmission?.submittedAt
  );
  const [fullscreenImageUrl, setFullscreenImageUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isEditing, setIsEditing] = useState(!existingSubmission);

  // تحديث جدول المقارنة في النشاط الأول للموديول الأول
  const handleM1ComparisonChange = (
    id: number,
    field: 'traditional' | 'virtual',
    val: string
  ) => {
    setM1Act1Comparison((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  // تحديث إجابات النشاط الثاني للموديول الأول (تحليل نموذج متحف افتراضي)
  const handleM1Act2AnswerChange = (id: number, val: string) => {
    setM1Act2Answers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  // تحديث إجابات النشاط الأول للموديول الثاني (تحليل موقف تعليمي)
  const handleM2Act1AnswerChange = (id: number, val: string) => {
    setStatusMessage(null);
    setM2Act1Answers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  // تحديث حقول النشاط الثاني للموديول الثاني (اقتراح توظيف تعليمي)
  const handleM2Act2ProposalChange = (id: number, val: string) => {
    setStatusMessage(null);
    setM2Act2Proposal((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  // تحديث حقول النشاط الأول للموديول الثالث (إعداد تصور أولي لمتحف افتراضي)
  const handleM3Act1BlueprintChange = (id: number, val: string) => {
    setStatusMessage(null);
    setM3Act1Blueprint((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  // تحديث حقول النشاط الثاني للموديول الثالث (تنظيم معروضات داخل قاعات)
  const handleM3Act2HallsChange = (id: number, val: string) => {
    setStatusMessage(null);
    setM3Act2Halls((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: val } : item))
    );
  };

  const currentActivity = resolvedActivities[activeActivityIndex] || resolvedActivities[0];

  // تحديد نوع الموديول والنشاط الحالي بدقة
  const isModule1 =
    moduleId === 'module-1' ||
    currentActivity.title.includes('المتحف التقليدي والمتحف الافتراضي') ||
    currentActivity.title.includes('تحليل نموذج متحف افتراضي');

  const isModule2 =
    moduleId === 'module-2' ||
    currentActivity.title.includes('تحليل موقف تعليمي') ||
    currentActivity.title.includes('اقتراح توظيف تعليمي');

  const isModule3 =
    moduleId === 'module-3' ||
    currentActivity.title.includes('إعداد تصور أولي') ||
    currentActivity.title.includes('تنظيم معروضات داخل قاعات');

  const isModule4 =
    moduleId === 'module-4' ||
    currentActivity.title.includes('تصميم وإنتاج متحف افتراضي تعليمي متكامل');

  // أنشطة الموديول الأول:
  const isM1Act1 = isModule1 && (activeActivityIndex === 0 || currentActivity.title.includes('المتحف التقليدي والمتحف الافتراضي'));
  const isM1Act2 = isModule1 && (activeActivityIndex === 1 || currentActivity.title.includes('تحليل نموذج متحف افتراضي'));

  // أنشطة الموديول الثاني:
  const isM2Act1 = isModule2 && (activeActivityIndex === 0 || currentActivity.title.includes('تحليل موقف تعليمي'));
  const isM2Act2 = isModule2 && (activeActivityIndex === 1 || currentActivity.title.includes('اقتراح توظيف تعليمي'));

  // أنشطة الموديول الثالث:
  const isM3Act1 = isModule3 && (activeActivityIndex === 0 || currentActivity.title.includes('إعداد تصور أولي'));
  const isM3Act2 = isModule3 && (activeActivityIndex === 1 || currentActivity.title.includes('تنظيم معروضات داخل قاعات'));

  // نشاط الموديول الرابع:
  const isM4Act1 = isModule4 && (activeActivityIndex === 0 || currentActivity.title.includes('تصميم وإنتاج متحف افتراضي'));

  // التحقق الصارم من إكمال كافة خانات النشاط المحدد
  const validateActivity = (idx: number): { valid: boolean; error?: string } => {
    if (isModule1) {
      if (idx === 0) {
        let missing = 0;
        m1Act1Comparison.forEach((r) => {
          if (!r.traditional.trim()) missing += 1;
          if (!r.virtual.trim()) missing += 1;
        });
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب إكمال جميع خانات جدول المقارنة في النشاط الأول قبل المتابعة (متبقي ${missing} خانة فارغة).`,
          };
        }
        return { valid: true };
      }
      if (idx === 1) {
        const missing = m1Act2Answers.filter((q) => !q.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب الإجابة على جميع الأسئلة الستة في النشاط الثاني قبل التسليم (متبقي ${missing} سؤال بدون إجابة).`,
          };
        }
        return { valid: true };
      }
    } else if (isModule2) {
      if (idx === 0) {
        const missing = m2Act1Answers.filter((q) => !q.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب الإجابة على جميع الأسئلة الخمسة في النشاط الأول قبل الانتقال (متبقي ${missing} سؤال بدون إجابة).`,
          };
        }
        return { valid: true };
      }
      if (idx === 1) {
        const missing = m2Act2Proposal.filter((item) => !item.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب إكمال جميع عناصر مقترح التوظيف التعليمي السبعة في النشاط الثاني قبل التسليم (متبقي ${missing} عنصر فارغ).`,
          };
        }
        return { valid: true };
      }
    } else if (isModule3) {
      if (idx === 0) {
        const missing = m3Act1Blueprint.filter((item) => !item.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب إكمال جميع العناصر الثمانية في التصور الأولي للمتحف الافتراضي (النشاط الأول) قبل الانتقال (متبقي ${missing} عنصر فارغ).`,
          };
        }
        return { valid: true };
      }
      if (idx === 1) {
        const missing = m3Act2Halls.filter((item) => !item.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب إكمال جميع البنود الأربعة لتنظيم المعروضات داخل القاعات في النشاط الثاني قبل التسليم (متبقي ${missing} بند فارغ).`,
          };
        }
        return { valid: true };
      }
    } else if (isModule4) {
      if (idx === 0) {
        const missing = m4ProjectFields.filter((item) => !item.answer.trim()).length;
        if (missing > 0) {
          return {
            valid: false,
            error: `يجب إكمال جميع بيانات المشروع النهائي الثمانية وإرفاق رابط المتحف المنشور قبل التسليم (متبقي ${missing} بند فارغ).`,
          };
        }
        return { valid: true };
      }
    }
    return { valid: true };
  };

  // التحقق من اكتمال إجابة أي نشاط لإظهار مؤشر الإنجاز (علامة الصح) على زر التبويب
  const getActivityAnsweredState = (idx: number) => validateActivity(idx).valid;

  const handleSelectActivityTab = (targetIdx: number) => {
    if (targetIdx > activeActivityIndex) {
      for (let i = 0; i < targetIdx; i++) {
        const check = validateActivity(i);
        if (!check.valid) {
          setActiveActivityIndex(i);
          setStatusMessage({
            type: 'error',
            text: check.error || 'يرجى إكمال النشاط الحالي أولاً قبل الانتقال.',
          });
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
      }
    }
    setStatusMessage(null);
    setActiveActivityIndex(targetIdx);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    for (let i = 0; i < resolvedActivities.length; i++) {
      const check = validateActivity(i);
      if (!check.valid) {
        setActiveActivityIndex(i);
        setStatusMessage({
          type: 'error',
          text: check.error || 'يرجى إكمال جميع خانات الأنشطة أولاً قبل التسليم.',
        });
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    let hasAnyData = false;
    let formattedAnswer = '=== تقرير إجابات الأنشطة التطبيقية ===\n\n';

    if (isModule1) {
      // 1. الموديول الأول - النشاط الأول: مقارنة بين المتحف التقليدي والمتحف الافتراضي
      const hasComparisonData = m1Act1Comparison.some(
        (r) => r.traditional.trim() !== '' || r.virtual.trim() !== ''
      );
      if (hasComparisonData) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الأول: مقارنة بين المتحف التقليدي والمتحف الافتراضي ---\n';
        m1Act1Comparison.forEach((r) => {
          const trad = r.traditional.trim() || '(لم يُحدد)';
          const virt = r.virtual.trim() || '(لم يُحدد)';
          formattedAnswer += `${r.id}. ${r.criterion} — المتحف التقليدي: ${trad} | المتحف الافتراضي: ${virt}\n`;
        });
        formattedAnswer += '\n';
      }

      // 2. الموديول الأول - النشاط الثاني: تحليل نموذج متحف افتراضي
      const hasAct2Data = m1Act2Answers.some((q) => q.answer.trim() !== '');
      if (hasAct2Data) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الثاني: تحليل نموذج متحف افتراضي ---\n';
        m1Act2Answers.forEach((q) => {
          formattedAnswer += `${q.id}. ${q.question}: ${q.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }
    } else if (isModule2) {
      // 1. الموديول الثاني - النشاط الأول: تحليل موقف تعليمي
      if (m2Act1Answers.some((q) => q.answer.trim() !== '')) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الأول: تحليل موقف تعليمي ---\n';
        m2Act1Answers.forEach((q) => {
          formattedAnswer += `${q.id}. ${q.question}: ${q.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }

      // 2. الموديول الثاني - النشاط الثاني: اقتراح توظيف تعليمي
      if (m2Act2Proposal.some((item) => item.answer.trim() !== '')) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الثاني: اقتراح توظيف تعليمي ---\n';
        m2Act2Proposal.forEach((item) => {
          formattedAnswer += `${item.id}. ${item.question}: ${item.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }
    } else if (isModule3) {
      // 1. الموديول الثالث - النشاط الأول: إعداد تصور أولي لمتحف افتراضي
      if (m3Act1Blueprint.some((item) => item.answer.trim() !== '')) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الأول: إعداد تصور أولي لمتحف افتراضي ---\n';
        m3Act1Blueprint.forEach((item) => {
          formattedAnswer += `${item.id}. ${item.question}: ${item.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }

      // 2. الموديول الثالث - النشاط الثاني: تنظيم معروضات داخل قاعات
      if (m3Act2Halls.some((item) => item.answer.trim() !== '')) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط الثاني: تنظيم معروضات داخل قاعات ---\n';
        m3Act2Halls.forEach((item) => {
          formattedAnswer += `${item.id}. ${item.question}: ${item.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }
    } else if (isModule4) {
      // الموديول الرابع - النشاط التطبيقي: تصميم وإنتاج متحف افتراضي تعليمي متكامل
      if (m4ProjectFields.some((item) => item.answer.trim() !== '')) {
        hasAnyData = true;
        formattedAnswer += '--- النشاط التطبيقي: تصميم وإنتاج متحف افتراضي تعليمي متكامل ---\n';
        m4ProjectFields.forEach((item) => {
          formattedAnswer += `${item.id}. ${item.question}: ${item.answer.trim() || '(لم يُحدد)'}\n`;
        });
        formattedAnswer += '\n';
      }
    }

    if (!hasAnyData) {
      setIsSubmitting(false);
      setStatusMessage({
        type: 'error',
        text: 'يرجى كتابة إجابات الأنشطة في الخانات المخصصة قبل تسليم النشاط.',
      });
      return;
    }

    const res = await submitModuleActivityAction(moduleId, formattedAnswer);
    setIsSubmitting(false);

    if (res.success) {
      setHasSubmitted(true);
      setSubmittedText(formattedAnswer);
      setSubmittedAtLocal(new Date().toISOString());
      setStatusMessage({
        type: 'success',
        text: 'تم تسليم إجابات الأنشطة التطبيقية بنجاح وحفظها في سجلك الأكاديمي!',
      });
      setIsEditing(false);
      if (onActivityCompleted) {
        onActivityCompleted();
      }
    } else {
      setStatusMessage({
        type: 'error',
        text: res.error || 'حدث خطأ أثناء حفظ إجابة النشاط، يرجى المحاولة ثانية',
      });
    }
  };

  return (
    <div className="w-full space-y-6 text-right select-none animate-in fade-in duration-300">
      {/* ========================================================================= */}
      {/* شريط أزرار التنقل السريعة والواضحة بين الأنشطة الثلاثة                     */}
      {/* ========================================================================= */}
      {resolvedActivities.length > 1 && isEditing && (
        <div className="bg-white p-3 sm:p-4 rounded-3xl border-2 border-asu-gold/40 shadow-lg flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs sm:text-sm font-black text-asu-navy flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-asu-gold-dark" />
              <span>اختر النشاط للحل والمعاينة:</span>
            </span>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
              النشاط {activeActivityIndex + 1} من {resolvedActivities.length}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 ${
              resolvedActivities.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
            } gap-2.5`}
          >
            {resolvedActivities.map((act, idx) => {
              const isActive = activeActivityIndex === idx;
              const isDone = getActivityAnsweredState(idx);

              const parts = act.title.split(':');
              const mainName = parts[0]?.trim() || `النشاط ${idx + 1}`;
              const subName = parts[1]?.trim() || act.title;

              return (
                <button
                  key={act.id || idx}
                  type="button"
                  onClick={() => handleSelectActivityTab(idx)}
                  className={`p-3.5 sm:p-4 rounded-2xl font-bold transition-all cursor-pointer flex items-center justify-between gap-3 text-right ${
                    isActive
                      ? 'bg-asu-navy text-white border-2 border-asu-gold shadow-md ring-2 ring-asu-gold/40'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                        isActive
                          ? 'bg-asu-gold text-slate-950 shadow-sm'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 truncate">
                      <span
                        className={`block text-xs sm:text-sm font-black truncate ${
                          isActive ? 'text-asu-gold' : 'text-asu-navy'
                        }`}
                      >
                        {mainName}
                      </span>
                      <span
                        className={`block text-[11px] truncate font-medium mt-0.5 ${
                          isActive ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {subName}
                      </span>
                    </div>
                  </div>

                  {isDone && (
                    <span
                      className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs"
                      title="تمت الإجابة"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* بطاقة النشاط الرئيسي                                                        */}
      {/* ========================================================================= */}
      <Card className="border-2 border-asu-gold/40 shadow-xl bg-white rounded-3xl overflow-hidden">
        {/* ترويسة النشاط */}
        <CardHeader className="bg-gradient-to-r from-asu-navy/10 via-asu-gold/10 to-transparent border-b border-asu-gold/20 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-asu-gold/20 text-asu-gold-dark border border-asu-gold/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-asu-gold-dark" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="gold" className="text-[10px] sm:text-xs font-bold">
                    {!isEditing && hasSubmitted
                      ? `سجل الأنشطة (${resolvedActivities.length} أنشطة)`
                      : `النشاط التطبيقي ${resolvedActivities.length > 1 ? `(${activeActivityIndex + 1} من ${resolvedActivities.length})` : ''}`}
                  </Badge>
                  {hasSubmitted && !isEditing && (
                    <Badge variant="success" className="gap-1 text-[10px] sm:text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تم تسليم جميع الأنشطة بنجاح</span>
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-lg sm:text-xl font-black text-asu-navy mt-1">
                  {!isEditing && hasSubmitted
                    ? 'ملخص إجابات الأنشطة التطبيقية المسلمة'
                    : currentActivity.title}
                </CardTitle>
              </div>
            </div>

            {hasSubmitted && !isEditing && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(true)}
                className="gap-1.5 text-xs border-asu-gold text-asu-navy hover:bg-asu-gold/10 font-bold self-start sm:self-center cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل إجابات الأنشطة</span>
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-5 sm:p-8 space-y-6">
          {/* نص تعليمات وهدف النشاط (يظهر أثناء الحل والتعديل فقط) */}
          {isEditing && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center gap-2 text-asu-navy font-bold text-xs sm:text-sm">
                <HelpCircle className="w-4 h-4 text-asu-gold-dark" />
                <span>تعليمات وهدف النشاط:</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                {currentActivity.description}
              </p>
            </div>
          )}

          {/* صورة ورقة النشاط بنسبة 16:9 مطابقة لحجم الموديول (تظهر أثناء الحل والتعديل فقط) */}
          {isEditing && currentActivity.imageUrl && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>صورة ورقة النشاط التطبيقي:</span>
                <button
                  type="button"
                  onClick={() => setFullscreenImageUrl(currentActivity.imageUrl!)}
                  className="inline-flex items-center gap-1 text-[11px] text-asu-navy hover:text-asu-navy-light cursor-pointer font-bold"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-asu-gold-dark" />
                  <span>تكبير صورة النشاط</span>
                </button>
              </div>

              <div
                className="relative w-full aspect-video rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border-2 border-asu-gold/40 shadow-xl group cursor-pointer flex items-center justify-center"
                onClick={() => setFullscreenImageUrl(currentActivity.imageUrl!)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentActivity.imageUrl}
                  alt={currentActivity.title}
                  className="w-full h-full object-contain"
                />
                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                  <span className="bg-black/75 text-white text-xs font-bold px-4 py-2 rounded-xl backdrop-blur-xs flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-asu-gold" />
                    <span>انقر لتكبير صورة النشاط</span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* إشعار الحالة إن وجد */}
          {statusMessage && (
            <div
              className={`p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* نماذج إدخال الإجابات المخصصة لكل نشاط من الأنشطة                           */}
          {/* ========================================================================= */}
          {isEditing ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* =================================================================== */}
              {/* نماذج الموديول الأول (مدخل إلى المتاحف الافتراضية)                  */}
              {/* =================================================================== */}

              {/* الموديول 1 - النشاط 1: مقارنة بين المتحف التقليدي والمتحف الافتراضي */}
              {isM1Act1 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>أكمل جدول المقارنة التالي بين المتحف التقليدي والمتحف الافتراضي من حيث الأوجه الستة:</span>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-800">
                      <TableIcon className="w-4 h-4 text-asu-gold-dark" />
                      <span>جدول المقارنة التفاعلي:</span>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-2xs">
                      <table className="w-full text-right text-xs sm:text-sm min-w-[580px]">
                        <thead>
                          <tr className="bg-asu-navy text-white text-xs font-black">
                            <th className="p-3 w-12 text-center">م</th>
                            <th className="p-3 w-44">وجه المقارنة</th>
                            <th className="p-3">المتحف التقليدي <span className="text-rose-300">*</span></th>
                            <th className="p-3">المتحف الافتراضي <span className="text-rose-300">*</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {m1Act1Comparison.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="p-3 text-center font-bold font-mono text-slate-600 bg-slate-50/50">
                                {row.id}
                              </td>
                              <td className="p-3 font-black text-asu-navy bg-slate-50/40">
                                {row.criterion}
                              </td>
                              <td className="p-2.5 sm:p-3">
                                <input
                                  type="text"
                                  value={row.traditional}
                                  onChange={(e) => {
                                    setStatusMessage(null);
                                    handleM1ComparisonChange(row.id, 'traditional', e.target.value);
                                  }}
                                  placeholder={`في المتحف التقليدي...`}
                                  disabled={isSubmitting}
                                  className={`w-full p-2.5 sm:p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white transition-all outline-hidden font-medium ${
                                    row.traditional.trim() ? 'border-emerald-300' : 'border-slate-200'
                                  }`}
                                />
                              </td>
                              <td className="p-2.5 sm:p-3">
                                <input
                                  type="text"
                                  value={row.virtual}
                                  onChange={(e) => {
                                    setStatusMessage(null);
                                    handleM1ComparisonChange(row.id, 'virtual', e.target.value);
                                  }}
                                  placeholder={`في المتحف الافتراضي...`}
                                  disabled={isSubmitting}
                                  className={`w-full p-2.5 sm:p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white transition-all outline-hidden font-medium ${
                                    row.virtual.trim() ? 'border-emerald-300' : 'border-slate-200'
                                  }`}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* الموديول 1 - النشاط 2: تحليل نموذج متحف افتراضي */}
              {isM1Act2 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>تأمل نموذج المتحف المصري القديم الموضح في الصورة أعلاه، ثم أجب عن الأسئلة الآتية:</span>
                  </div>

                  <div className="space-y-4">
                    {m1Act2Answers.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                      >
                        <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                          <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                            {item.id}
                          </span>
                          <span>
                            {item.question} <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <textarea
                          value={item.answer}
                          onChange={(e) => {
                            setStatusMessage(null);
                            handleM1Act2AnswerChange(item.id, e.target.value);
                          }}
                          placeholder="اكتب إجابتك هنا (إلزامي)..."
                          rows={2}
                          disabled={isSubmitting}
                          className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                            item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* =================================================================== */}
              {/* نماذج الموديول الثاني (المتاحف الافتراضية في التعليم)                */}
              {/* =================================================================== */}

              {/* الموديول 2 - النشاط 1: تحليل موقف تعليمي */}
              {isM2Act1 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>اقرأ الموقف التعليمي في الصورة أعلاه، ثم أجب عن الأسئلة الخمسة الآتية (جميع الإجابات إلزامية):</span>
                  </div>

                  <div className="space-y-4">
                    {m2Act1Answers.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                      >
                        <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                          <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                            {item.id}
                          </span>
                          <span>
                            {item.question} <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <textarea
                          value={item.answer}
                          onChange={(e) => handleM2Act1AnswerChange(item.id, e.target.value)}
                          placeholder="اكتب إجابتك هنا (إلزامي)..."
                          rows={2}
                          disabled={isSubmitting}
                          className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                            item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* الموديول 2 - النشاط 2: اقتراح توظيف تعليمي */}
              {isM2Act2 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>اختر مقررًا أو موضوعًا دراسيًا من تخصصك، واقترح خطة متحف افتراضي تخدمه من خلال استكمال العناصر السبعة الآتية:</span>
                  </div>

                  <div className="space-y-4">
                    {m2Act2Proposal.map((item) => {
                      const useInput = item.id === 1 || item.id === 2 || item.id === 5;
                      const placeholderMap: Record<number, string> = {
                        1: 'مثال: العلوم - الجهاز الهضمي في جسم الإنسان (أو موضوع من تخصصك)...',
                        2: 'مثال: متحف ... الافتراضي',
                        3: 'اكتب الهدف التعليمي بوضوح...',
                        4: 'مثال: نماذج ثلاثية الأبعاد، صور عالية الدقة، مقاطع فيديو، نصوص...',
                        5: 'مثال: طلاب المرحلة الإعدادية / الصف ...',
                        6: 'اذكر خطوات توظيف المتحف داخل الحصة الدراسية...',
                        7: 'اذكر أدوات أو أساليب تقويم الطلاب بعد الزيارة...',
                      };
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                        >
                          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                            <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                              {item.id}
                            </span>
                            <span>
                              {item.question} <span className="text-rose-500">*</span>
                            </span>
                          </label>
                          {useInput ? (
                            <input
                              type="text"
                              value={item.answer}
                              onChange={(e) => handleM2Act2ProposalChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          ) : (
                            <textarea
                              value={item.answer}
                              onChange={(e) => handleM2Act2ProposalChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              rows={2}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* =================================================================== */}
              {/* نماذج الموديول الثالث (أسس تصميم وإنتاج المتاحف الافتراضية)         */}
              {/* =================================================================== */}

              {/* الموديول 3 - النشاط 1: إعداد تصور أولي لمتحف افتراضي */}
              {isM3Act1 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>اختر موضوعًا تعليميًا مناسبًا، ثم أعد تصورًا أوليًا لمتحف افتراضي يتضمن العناصر الثمانية الآتية (جميع الخانات إلزامية):</span>
                  </div>

                  <div className="space-y-4">
                    {m3Act1Blueprint.map((item) => {
                      const useInput = item.id === 1 || item.id === 2 || item.id === 4;
                      const placeholderMap: Record<number, string> = {
                        1: 'مثال: متحف الحضارة المصرية القديمة الافتراضي...',
                        2: 'مثال: طلاب المرحلة الإعدادية (12 – 15 سنة)...',
                        3: 'اكتب الهدف العام للمتحف بوضوح...',
                        4: 'مثال: 4 قاعات رئيسية...',
                        5: 'اذكر عنوان كل قاعة بالترتيب (قاعة 1: ... ، قاعة 2: ...)...',
                        6: 'مثال: صور عالية الدقة، تماثيل ثلاثية الأبعاد، مخطوطات، خرائط...',
                        7: 'مثال: نصوص تعريفية مختصرة، مقاطع فيديو، تعليقات صوتية...',
                        8: 'اشرح مسار الزيارة من البداية حتى الخاتمة (بداية الدخول ← القاعة 1 ← ...)...',
                      };
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                        >
                          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                            <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                              {item.id}
                            </span>
                            <span>
                              {item.question} <span className="text-rose-500">*</span>
                            </span>
                          </label>
                          {useInput ? (
                            <input
                              type="text"
                              value={item.answer}
                              onChange={(e) => handleM3Act1BlueprintChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          ) : (
                            <textarea
                              value={item.answer}
                              onChange={(e) => handleM3Act1BlueprintChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              rows={2}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* الموديول 3 - النشاط 2: تنظيم معروضات داخل قاعات */}
              {isM3Act2 && (
                <div className="space-y-5 animate-in fade-in">
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>تأمل القاعات الثلاث والمعروضات المتاحة في الصورة أعلاه (جمجمة ديناصور، أسطرلاب، إناء أثري، لوحة فنية، تمثال حديث، مخطوطة نادرة)، ثم استكمل البنود الأربعة الآتية (جميع الخانات إلزامية):</span>
                  </div>

                  <div className="space-y-4">
                    {m3Act2Halls.map((item) => {
                      const placeholderMap: Record<number, string> = {
                        1: 'اذكر أسماء القاعات الافتراضية الثلاث التي تقترحها أو تعتمدها لتصنيف المعروضات...',
                        2: 'وزّع كل معروضة من المعروضات الستة على القاعة المناسبة مع توضيح سبب وضعها في تلك القاعة...',
                        3: 'حدّد الترتيب المقترح لعرض المعروضات داخل كل قاعة من القاعات الثلاث...',
                        4: 'وضّح منطق التنظيم الذي اعتمدته (مثلاً: التنظيم الموضوعي، أو التسلسل الزمني، أو التدرج من البسيط للمركب)...',
                      };
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                        >
                          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                            <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                              {item.id}
                            </span>
                            <span>
                              {item.question} <span className="text-rose-500">*</span>
                            </span>
                          </label>
                          <textarea
                            value={item.answer}
                            onChange={(e) => handleM3Act2HallsChange(item.id, e.target.value)}
                            placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا (إلزامي)...'}
                            rows={3}
                            disabled={isSubmitting}
                            className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                              item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* =================================================================== */}
              {/* نموذج الموديول الرابع (المشروع التطبيقي النهائي عبر ArtSteps)        */}
              {/* =================================================================== */}

              {isM4Act1 && (
                <div className="space-y-6 animate-in fade-in">
                  {/* خطوات تنفيذ المشروع الـ 10 */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs sm:text-sm font-black text-asu-navy flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-asu-gold-dark shrink-0" />
                        <span>المطلوب لتنفيذ المشروع (١٠ خطوات متكاملة):</span>
                      </span>
                      <a
                        href="https://www.artsteps.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900 bg-sky-50 border border-sky-200 px-3 py-1 rounded-xl"
                      >
                        <span>فتح منصة ArtSteps</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700 leading-relaxed">
                      {[
                        { t: 'التخطيط للمتحف الافتراضي:', d: 'تحديد عنوان المتحف، والمقرر الدراسي، والفئة المستهدفة، والأهداف التعليمية، والموضوعات التي سيتناولها المتحف.' },
                        { t: 'تصميم الهيكل البنائي للمتحف:', d: 'إنشاء القاعات الافتراضية، وتحديد مساحاتها وأبعادها، وإضافة الجدران والأبواب والمداخل والممرات، وتنظيم العلاقات المكانية بين القاعات.' },
                        { t: 'تصميم البيئة الداخلية للمتحف:', d: 'اختيار الألوان والخامات المناسبة للجدران والأرضيات والأسقف، وضبط المظهر العام للقاعات بما يحقق التناسق والجاذبية البصرية.' },
                        { t: 'إعداد المعروضات التعليمية:', d: 'جمع وإعداد الصور والنصوص والفيديوهات والنماذج ثلاثية الأبعاد المرتبطة بموضوعات المقرر الدراسي، مع مراعاة دقة المعلومات وجودة الوسائط.' },
                        { t: 'إضافة المعروضات والوسائط المتعددة:', d: 'إدراج الصور والفيديوهات والنصوص والنماذج ثلاثية الأبعاد داخل المتحف، وإضافة العناوين والأوصاف والمعلومات التعريفية لكل معروضة.' },
                        { t: 'تنظيم المعروضات داخل القاعات:', d: 'توزيع المعروضات وترتيبها وفق تسلسل منطقي يتناسب مع موضوعات المقرر، وضبط أحجامها ومواضعها واتجاهاتها والمسافات بينها.' },
                        { t: 'تصميم مسار الزيارة الافتراضية:', d: 'تحديد نقطة بداية الزيارة، وإنشاء مسار تنقل منظم بين القاعات، وإضافة نقاط الجولة الموجهة، وضبط مواقع الكاميرا وزوايا الرؤية.' },
                        { t: 'معاينة المتحف الافتراضي:', d: 'تشغيل وضع المعاينة والتجول داخل القاعات للتحقق من سلامة البناء، وتنظيم المعروضات، ووضوح النصوص، وجودة الوسائط، وسهولة التنقل.' },
                        { t: 'مراجعة المتحف وتحسينه:', d: 'اكتشاف الأخطاء التصميمية والفنية ومعالجتها، وإجراء التعديلات اللازمة على توزيع المعروضات وأحجامها ومواقعها ومسارات الحركة.' },
                        { t: 'نشر المتحف الافتراضي:', d: 'حفظ المشروع، وإعداد بيانات النشر، ونشر المتحف، ثم مشاركة رابط المتحف النهائي لعرضه وتقويمه.' },
                      ].map((step, sIdx) => (
                        <li
                          key={sIdx}
                          className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-start gap-2.5"
                        >
                          <span className="w-6 h-6 rounded-lg bg-asu-navy text-asu-gold text-[11px] font-mono font-black flex items-center justify-center shrink-0 mt-0.5">
                            {sIdx + 1}
                          </span>
                          <div>
                            <span className="font-black text-asu-navy block mb-0.5">{step.t}</span>
                            <span className="text-[11px] text-slate-600 font-medium">{step.d}</span>
                          </div>
                        </li>
                      ))}
                    </ol>

                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                      <span className="font-black block mb-0.5">المنتج النهائي المطلوب:</span>
                      <span className="font-medium">
                        متحف افتراضي تعليمي متكامل مرتبط بمقرر دراسي، يشتمل على قاعات افتراضية منظمة، ومعروضات تعليمية متنوعة، ووسائط متعددة، ومسار زيارة واضح، وعناصر تفاعلية مناسبة، مع الالتزام بمعايير التصميم التربوي والبصري وجودة المنتج النهائي.
                      </span>
                    </div>
                  </div>

                  {/* خانات تسليم بيانات المشروع النهائي والرابط */}
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-2xl bg-asu-navy/5 border border-asu-navy/20 text-xs sm:text-sm text-asu-navy font-black flex items-center gap-2">
                      <Award className="w-4 h-4 text-asu-gold-dark shrink-0" />
                      <span>وثّق خطوات تنفيذ متحفك الافتراضي وأرفق رابط المشروع المنشور (جميع الخانات إلزامية):</span>
                    </div>

                    {m4ProjectFields.map((item) => {
                      const isUrl = item.id === 8;
                      const useTextInput = item.id === 1 || item.id === 2 || isUrl;
                      const placeholderMap: Record<number, string> = {
                        1: 'اكتب عنوان المتحف الافتراضي الذي أنشأته...',
                        2: 'مثال: مقرر العلوم - الصف الأول الإعدادي...',
                        3: 'اذكر الأهداف التعليمية وأهم موضوعات المقرر التي يتناولها المتحف...',
                        4: 'صف عدد القاعات وأبعادها والألوان والخامات المستخدمة للجدران والأرضيات...',
                        5: 'اذكر المعروضات والوسائط (صور، نصوص، فيديو، 3D) وكيفية تنظيمها داخل القاعات...',
                        6: 'وضّح نقطة البداية وترتيب القاعات ونقاط الكاميرا في الجولة الافتراضية الموجهة...',
                        7: 'اذكر الملاحظات التي اكتشفتها أثناء المعاينة والتحسينات التي نفذتها قبل النشر...',
                        8: 'https://www.artsteps.com/view/...',
                      };
                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-2.5"
                        >
                          <label className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-slate-800">
                            <span className="w-6 h-6 rounded-lg bg-asu-navy text-white text-xs font-black flex items-center justify-center shrink-0 font-mono">
                              {item.id}
                            </span>
                            <span>
                              {item.question} <span className="text-rose-500">*</span>
                            </span>
                          </label>
                          {useTextInput ? (
                            <input
                              type={isUrl ? 'url' : 'text'}
                              dir={isUrl ? 'ltr' : undefined}
                              value={item.answer}
                              onChange={(e) => handleM4ProjectChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          ) : (
                            <textarea
                              value={item.answer}
                              onChange={(e) => handleM4ProjectChange(item.id, e.target.value)}
                              placeholder={placeholderMap[item.id] || 'اكتب إجابتك هنا...'}
                              rows={2}
                              disabled={isSubmitting}
                              className={`w-full p-3 rounded-xl border focus:border-asu-gold focus:ring-2 focus:ring-asu-gold/20 text-xs sm:text-sm text-slate-900 bg-white placeholder:text-slate-400 transition-all outline-hidden leading-relaxed font-medium ${
                                item.answer.trim() ? 'border-emerald-300' : 'border-slate-200'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* أزرار الحفظ والتنقل المباشرة والواضحة */}
              <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  {activeActivityIndex > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={() => setActiveActivityIndex((prev) => prev - 1)}
                      className="gap-2 text-xs sm:text-sm font-bold border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4 ml-1" />
                      <span>النشاط السابق</span>
                    </Button>
                  ) : onBackToSlides ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={onBackToSlides}
                      className="gap-2 text-xs sm:text-sm font-bold border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4 ml-1" />
                      <span>العودة للشرائح</span>
                    </Button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2.5">
                  {hasSubmitted && (
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={() => setIsEditing(false)}
                      disabled={isSubmitting}
                      className="text-xs font-bold"
                    >
                      إلغاء التعديل
                    </Button>
                  )}

                  {activeActivityIndex < resolvedActivities.length - 1 ? (
                    <Button
                      type="button"
                      variant="gold"
                      size="lg"
                      onClick={() => handleSelectActivityTab(activeActivityIndex + 1)}
                      className="gap-2 shadow-lg shadow-asu-gold/25 font-black text-xs sm:text-sm cursor-pointer"
                    >
                      <span>الانتقال إلى النشاط التالي</span>
                      <ArrowLeft className="w-4 h-4 mr-1" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="gold"
                      size="lg"
                      disabled={isSubmitting}
                      className="gap-2 shadow-lg shadow-asu-gold/25 font-black text-xs sm:text-sm cursor-pointer"
                    >
                      <Send className="w-4 h-4 ml-1" />
                      <span>{isSubmitting ? 'جاري الحفظ والتسليم...' : 'حفظ وتسليم حل الأنشطة'}</span>
                    </Button>
                  )}
                </div>
              </div>
            </form>
          ) : (
            /* عرض الإجابة المسلمة بشكل احترافي منسق */
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600 font-bold">
                  <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {(submittedAtLocal || existingSubmission?.submittedAt)
                      ? `تم التسليم في ${new Date(
                          submittedAtLocal || existingSubmission!.submittedAt
                        ).toLocaleDateString('ar-EG', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : 'تم تسجيل الإجابات في السجل الأكاديمي'}
                  </span>
                </div>

                {typeof existingSubmission?.score === 'number' ? (
                  <Badge variant="success" className="gap-1.5 text-xs font-black py-1 px-3">
                    <Award className="w-3.5 h-3.5" />
                    <span>الدرجة المعتمدة: {existingSubmission.score} / 100</span>
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="gap-1.5 text-xs font-bold py-1 px-3 bg-amber-50 text-amber-800 border-amber-200"
                  >
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>بانتظار مراجعة وتقييم الدكتور</span>
                  </Badge>
                )}
              </div>

              <SubmittedActivitySummary
                text={submittedText || existingSubmission?.answerText}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/70">
                <div className="flex flex-wrap items-center gap-2">
                  {onBackToSlides && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onBackToSlides}
                      className="gap-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>العودة للشرائح</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className="gap-1.5 text-xs border-asu-gold text-asu-navy hover:bg-asu-gold/10 font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل الإجابات</span>
                  </Button>
                </div>

                {onProceedToQuiz && (
                  <Button
                    type="button"
                    variant="gold"
                    size="lg"
                    onClick={onProceedToQuiz}
                    className="gap-2 font-black text-xs sm:text-sm cursor-pointer shadow-lg shadow-asu-gold/20"
                  >
                    <span>الانتقال إلى التقويم البنائي</span>
                    <ArrowLeft className="w-4 h-4 mr-1" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ========================================================================= */}
      {/* نافذة تكبير ورقة النشاط بحجم الشاشة الكاملة                                   */}
      {/* ========================================================================= */}
      {fullscreenImageUrl && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="flex items-center justify-between text-white pb-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
              <span className="text-asu-gold-light">{currentActivity.title}</span>
              <span>•</span>
              <span>ورقة النشاط الرسمية</span>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenImageUrl(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-all"
              aria-label="إغلاق التكبير"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-2 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={fullscreenImageUrl}
              alt={currentActivity.title}
              className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
            />
          </div>

          <div className="flex items-center justify-center pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setFullscreenImageUrl(null)}
              className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              إغلاق النافذة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
