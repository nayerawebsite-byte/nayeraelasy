'use client';

import React, { useMemo, useState } from 'react';
import type {
  ExperimentalGroup,
  ModuleData,
  StudentAccount,
  StudentActivitySubmission,
} from '@/lib/types/database';
import { gradeStudentActivityAction } from '@/lib/actions/student.actions';
import {
  computeGroupLeaderboard,
  EXPERIMENTAL_GROUPS,
  getGroupMeta,
  resolveStudentGroup,
} from '@/lib/gamification';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Save,
  Sparkles,
  Trophy,
  Award,
} from 'lucide-react';

interface ActivitiesLeaderboardManagerProps {
  students: StudentAccount[];
  modules: ModuleData[];
  onStudentUpdated: (updated: StudentAccount) => void;
}

interface SubmissionQueueItem {
  key: string;
  student: StudentAccount;
  group: ExperimentalGroup;
  moduleId: string;
  moduleTitle: string;
  submission: StudentActivitySubmission;
  isGraded: boolean;
}

export function ActivitiesLeaderboardManager({
  students,
  modules,
  onStudentUpdated,
}: ActivitiesLeaderboardManagerProps) {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'graded' | 'all'>('pending');
  const [groupFilter, setGroupFilter] = useState<'all' | ExperimentalGroup>('all');
  const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({});
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const moduleTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    modules.forEach((m) => {
      map[m.id] = m.title;
    });
    return map;
  }, [modules]);

  const allQueueItems = useMemo(() => {
    const list: SubmissionQueueItem[] = [];
    for (const student of students) {
      const subs = student.activitySubmissions || {};
      const group = resolveStudentGroup(student);
      for (const [moduleId, submission] of Object.entries(subs)) {
        if (!submission) continue;
        const isGraded = typeof submission.score === 'number' && !Number.isNaN(submission.score);
        list.push({
          key: `${student.id}::${moduleId}`,
          student,
          group,
          moduleId,
          moduleTitle: moduleTitleMap[moduleId] || moduleId,
          submission,
          isGraded,
        });
      }
    }
    return list.sort((a, b) => {
      if (a.isGraded !== b.isGraded) return a.isGraded ? 1 : -1;
      return new Date(b.submission.submittedAt || 0).getTime() - new Date(a.submission.submittedAt || 0).getTime();
    });
  }, [students, moduleTitleMap]);

  const filteredItems = useMemo(() => {
    return allQueueItems.filter((item) => {
      if (statusFilter === 'pending' && item.isGraded) return false;
      if (statusFilter === 'graded' && !item.isGraded) return false;
      if (groupFilter !== 'all' && item.group !== groupFilter) return false;
      return true;
    });
  }, [allQueueItems, statusFilter, groupFilter]);

  const pendingCount = useMemo(() => allQueueItems.filter((i) => !i.isGraded).length, [allQueueItems]);
  const gradedCount = useMemo(() => allQueueItems.filter((i) => i.isGraded).length, [allQueueItems]);

  const g3Leaderboard = useMemo(() => computeGroupLeaderboard(students, 'G3', null), [students]);
  const g4Leaderboard = useMemo(() => computeGroupLeaderboard(students, 'G4', null), [students]);

  const handleGradeSubmit = async (item: SubmissionQueueItem) => {
    const rawScore =
      scoreInputs[item.key] !== undefined
        ? scoreInputs[item.key]
        : item.submission.score !== null && item.submission.score !== undefined
        ? String(item.submission.score)
        : '';

    const parsedScore = Number(rawScore);
    if (rawScore.trim() === '' || Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      alert('يرجى إدخال درجة صحيحة بين 0 و 100');
      return;
    }

    const feedbackVal =
      feedbackInputs[item.key] !== undefined
        ? feedbackInputs[item.key]
        : item.submission.feedback || '';

    setSavingKey(item.key);
    const res = await gradeStudentActivityAction(
      item.student.id,
      item.moduleId,
      parsedScore,
      feedbackVal
    );
    setSavingKey(null);

    if (res.success && res.student) {
      onStudentUpdated(res.student);
      showToast(
        `تم اعتماد درجة ${Math.round(parsedScore)}/100 للطالب ${res.student.fullName || res.student.username}`
      );
    } else {
      alert(res.error || 'حدث خطأ أثناء حفظ الدرجة');
    }
  };

  return (
    <div className="space-y-8 text-right">
      {toastMsg && (
        <div className="fixed bottom-6 left-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-asu-gold/40 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4">
          <Sparkles className="w-4 h-4 text-asu-gold-light shrink-0" />
          <span className="text-xs sm:text-sm font-bold">{toastMsg}</span>
        </div>
      )}

      {/* القسم الأول: معاينة لوحتَي الصدارة المستقلتين للدكتور */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {([
          {
            group: 'G3' as const,
            title: 'لوحة الصدارة المستقلة 1 — المجموعة الثالثة (G3 • انبساطي)',
            data: g3Leaderboard,
            badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
          },
          {
            group: 'G4' as const,
            title: 'لوحة الصدارة المستقلة 2 — المجموعة الرابعة (G4 • انطوائي)',
            data: g4Leaderboard,
            badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
          },
        ]).map((board) => (
          <Card key={board.group} className="border-asu-gold/35 bg-white shadow-xs overflow-hidden">
            <CardHeader className="bg-slate-50/90 border-b border-slate-200/80 pb-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-sm sm:text-base font-black text-asu-navy flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-asu-gold-dark shrink-0" />
                  <span>{board.title}</span>
                </CardTitle>
                <Badge variant="outline" className={`text-[10px] font-bold ${board.badgeClass}`}>
                  أعلى 10 • مصنّفون: {board.data.mySummary.rankedCount}
                </Badge>
              </div>
              <CardDescription className="text-[11px]">
                تُعرض فارغة في البداية، ويظهر الطالب تلقائياً فور رصد أول درجة نشاط له (بحد أقصى 10 طلاب).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              {board.data.entries.length === 0 ? (
                <div className="py-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400">
                  لا يوجد طلاب مقيّمون في هذه المجموعة حتى الآن (0 نقاط).
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {board.data.entries.map((entry) => (
                    <div
                      key={entry.studentId}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-mono font-black text-asu-navy shrink-0">
                          {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : entry.rank}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{entry.displayName}</p>
                          <p className="text-[10px] font-mono text-slate-400">{entry.username}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-asu-navy-50 text-asu-navy font-mono font-black shrink-0">
                        {entry.points} / 400
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* القسم الثاني: طابور تقييم الأنشطة التطبيقية المرسلة من الطلاب */}
      <Card className="border-slate-200/90 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg font-black text-asu-navy flex items-center gap-2">
                <Award className="w-5 h-5 text-asu-gold-dark" />
                <span>تقييم الأنشطة التطبيقية ورصد الدرجات</span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                أي نشاط يرسله الطالب يظهر هنا فوراً؛ ضع الدرجة (من 0 إلى 100 لكل موديول) واضغط اعتماد لتُضاف مباشرة إلى نقاط الطالب ولوحة الصدارة.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                  statusFilter === 'pending'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                بانتظار التقييم ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('graded')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                  statusFilter === 'graded'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                تم تقييمها ({gradedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                  statusFilter === 'all'
                    ? 'bg-asu-navy text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                الكل ({allQueueItems.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px] pt-1">
            <span className="font-bold text-slate-400 ml-1">تصفية بالمجموعة:</span>
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                groupFilter === 'all' ? 'bg-asu-navy text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              جميع المجموعات
            </button>
            {(['G1', 'G2', 'G3', 'G4'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  groupFilter === g ? 'bg-asu-navy text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {EXPERIMENTAL_GROUPS[g].shortAdminLabel}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-slate-400 text-xs sm:text-sm">
              لا توجد أنشطة مطابقة للتصفية الحالية.
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = getGroupMeta(item.group);
              const scoreValue =
                scoreInputs[item.key] !== undefined
                  ? scoreInputs[item.key]
                  : item.submission.score !== null && item.submission.score !== undefined
                  ? String(item.submission.score)
                  : '';
              const feedbackValue =
                feedbackInputs[item.key] !== undefined
                  ? feedbackInputs[item.key]
                  : item.submission.feedback || '';

              return (
                <div
                  key={item.key}
                  className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-slate-50/40 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-asu-navy">
                          {item.student.fullName || item.student.username}
                        </span>
                        <span className="font-mono text-[11px] bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-700">
                          {item.student.username}
                        </span>
                        <Badge variant="outline" className="text-[10px] font-bold bg-white">
                          {meta.shortAdminLabel}
                        </Badge>
                      </div>
                      <p className="text-xs font-bold text-slate-600">{item.moduleTitle}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.isGraded ? (
                        <Badge variant="success" className="gap-1 text-xs font-mono font-black">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>مُقيّم: {item.submission.score} / 100</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="gap-1 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          <span>بانتظار التقييم</span>
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* إجابة الطالب والملف المرفق */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                    {item.submission.answerText}
                  </div>

                  {item.submission.fileUrl &&
                    /^(https?:\/\/|\/uploads\/)/i.test(item.submission.fileUrl) && (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs">
                      <span className="font-bold text-rose-900 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-rose-600" />
                        ملف PDF مرفق من الطالب
                      </span>
                      <a
                        href={item.submission.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold px-3 py-1.5 rounded-lg"
                      >
                        <span>معاينة الملف</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  {/* نموذج رصد الدرجة (0-100) */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1">
                    <div className="sm:col-span-3 space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        الدرجة (من 100)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={scoreValue}
                        onChange={(e) =>
                          setScoreInputs((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        placeholder="0 - 100"
                        className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-mono font-bold text-asu-navy"
                      />
                    </div>

                    <div className="sm:col-span-6 space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">
                        ملاحظات الدكتور (اختياري)
                      </label>
                      <input
                        type="text"
                        value={feedbackValue}
                        onChange={(e) =>
                          setFeedbackInputs((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        placeholder="ملاحظة تشجيعية أو توجيهية..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <Button
                        type="button"
                        variant="gold"
                        size="md"
                        disabled={savingKey === item.key}
                        onClick={() => handleGradeSubmit(item)}
                        className="w-full gap-1.5 text-xs font-black shadow-xs"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingKey === item.key ? 'جاري الحفظ...' : 'اعتماد الدرجة'}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
