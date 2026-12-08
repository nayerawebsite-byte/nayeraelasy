'use client';

import React, { useState, useMemo } from 'react';
import {
  ExperimentalGroup,
  StudentAccount,
  SupervisionAdminAccount,
} from '@/lib/types/database';
import {
  calculateStudentActivityPoints,
  computeStudentProgressBar,
  EXPERIMENTAL_GROUPS,
  getGroupMeta,
  resolveStudentGroup,
} from '@/lib/gamification';
import {
  createStudentAction,
  generateBatchStudentsAction,
  updateStudentAction,
  resetStudentPasswordAction,
  toggleBanStudentAction,
  deleteStudentAction,
  resetStudentToFreshAction,
  resetSupervisionAdminPasswordAction,
  toggleBanSupervisionAdminAction,
} from '@/lib/actions/student.actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  UserPlus,
  Zap,
  Download,
  KeyRound,
  Edit2,
  Trash2,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Copy,
  Check,
  Users,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  AlertTriangle,
  RotateCcw,
  FileText,
} from 'lucide-react';
import type { QuestionWithAnswer, ModuleData } from '@/lib/types/database';
import { StudentAnswersModal } from '@/components/admin/student-answers-modal';

interface StudentManagerProps {
  initialStudents: StudentAccount[];
  students?: StudentAccount[];
  onStudentsChange?: React.Dispatch<React.SetStateAction<StudentAccount[]>>;
  allQuestions?: QuestionWithAnswer[];
  modules?: ModuleData[];
  isRootAdmin?: boolean;
  initialSupervisionAdmins?: SupervisionAdminAccount[];
}

export function StudentManager({
  initialStudents,
  students: controlledStudents,
  onStudentsChange,
  allQuestions = [],
  modules = [],
  isRootAdmin = false,
  initialSupervisionAdmins = [],
}: StudentManagerProps) {
  const [internalStudents, setInternalStudents] = useState<StudentAccount[]>(initialStudents);
  const [supervisionAdmins, setSupervisionAdmins] =
    useState<SupervisionAdminAccount[]>(initialSupervisionAdmins);
  const [resettingAdmin, setResettingAdmin] = useState<SupervisionAdminAccount | null>(null);
  const [customAdminPassword, setCustomAdminPassword] = useState('');
  const [newAdminPasswordPreview, setNewAdminPasswordPreview] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const students = controlledStudents ?? internalStudents;
  const setStudents: React.Dispatch<React.SetStateAction<StudentAccount[]>> =
    onStudentsChange ?? setInternalStudents;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending' | 'banned'>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | ExperimentalGroup>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // معاينة إجابات الطالب
  const [inspectingStudent, setInspectingStudent] = useState<StudentAccount | null>(null);

  // حساب إجمالي الأسئلة ديناميكياً للاختبار القبلي والبعدي الموحد
  const mainExamQuestionsCount =
    allQuestions.filter((q) => q.exam_type === 'pre_test' || q.exam_type === 'post_test').length || 12;
  const preQuestionsCount = mainExamQuestionsCount;
  const postQuestionsCount = mainExamQuestionsCount;

  // نسخ كلمة المرور السريعة
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});

  // حالات النوافذ المنبثقة (Modals)
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentAccount | null>(null);
  const [resettingStudent, setResettingStudent] = useState<StudentAccount | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<StudentAccount | null>(null);

  // حقول النماذج
  const [addForm, setAddForm] = useState<{
    username: string;
    password: string;
    fullName: string;
    phone: string;
    experimentalGroup: ExperimentalGroup;
  }>({ username: '', password: '', fullName: '', phone: '', experimentalGroup: 'G1' });
  const [batchCount, setBatchCount] = useState(10);
  const [batchPrefix, setBatchPrefix] = useState('st');
  const [batchGroup, setBatchGroup] = useState<ExperimentalGroup>('G1');
  const [editForm, setEditForm] = useState<{
    username: string;
    fullName: string;
    phone: string;
    experimentalGroup: ExperimentalGroup;
  }>({ username: '', fullName: '', phone: '', experimentalGroup: 'G1' });
  const [customResetPassword, setCustomResetPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // فلترة الطلاب والبحث
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchQuery =
        s.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.phone.includes(searchQuery);

      if (!matchQuery) return false;

      if (groupFilter !== 'all' && resolveStudentGroup(s) !== groupFilter) {
        return false;
      }

      if (statusFilter === 'banned') return s.isBanned;
      if (statusFilter === 'completed') return s.isProfileCompleted && !s.isBanned;
      if (statusFilter === 'pending') return !s.isProfileCompleted && !s.isBanned;

      return true;
    });
  }, [students, searchQuery, statusFilter, groupFilter]);

  // التقسيم لصفحات (Pagination)
  const totalPages = Math.ceil(filteredStudents.length / pageSize) || 1;
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage]);

  // إحصائيات سريعة
  const totalCount = students.length;
  const completedCount = students.filter((s) => s.isProfileCompleted && !s.isBanned).length;
  const pendingCount = students.filter((s) => !s.isProfileCompleted && !s.isBanned).length;
  const bannedCount = students.filter((s) => s.isBanned).length;

  // نسخ كلمة المرور
  const handleCopyPassword = (id: string, pwd: string) => {
    navigator.clipboard.writeText(pwd);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleRevealPassword = (id: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // 1. إضافة طالب جديد
  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.username.trim()) return;

    setIsLoading(true);
    const res = await createStudentAction(addForm);
    setIsLoading(false);

    if (res.success && res.student) {
      setStudents((prev) => [res.student!, ...prev]);
      setShowAddModal(false);
      setAddForm({ username: '', password: '', fullName: '', phone: '', experimentalGroup: 'G1' });
      showToast(`تمت إضافة الطالب ${res.student.username} بنجاح`);
    } else {
      alert(res.error || 'فشلت إضافة الطالب');
    }
  };

  // 2. توليد دفعة طلاب
  const handleBatchGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const res = await generateBatchStudentsAction(Number(batchCount), batchPrefix, batchGroup);
    setIsLoading(false);

    if (res.success) {
      setShowBatchModal(false);
      showToast(`تم بنجاح توليد ${res.count} حسابات طلاب جديدة!`);
      // إعادة تحميل القائمة
      const { getStudentsListAction } = await import('@/lib/actions/student.actions');
      const updated = await getStudentsListAction();
      setStudents(updated);
    } else {
      alert(res.error || 'فشل توليد الحسابات');
    }
  };

  // 3. تعديل بيانات طالب
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    setIsLoading(true);
    const res = await updateStudentAction(editingStudent.id, editForm);
    setIsLoading(false);

    if (res.success) {
      const updatedMeta = getGroupMeta(editForm.experimentalGroup);
      setStudents((prev) =>
        prev.map((s) =>
          s.id === editingStudent.id
            ? {
                ...s,
                username: editForm.username.toLowerCase(),
                fullName: editForm.fullName,
                phone: editForm.phone,
                experimentalGroup: updatedMeta.group,
                gamificationType: updatedMeta.gamificationType,
                personalityType: updatedMeta.personalityType,
                isProfileCompleted: !!(editForm.fullName && editForm.phone),
              }
            : s
        )
      );
      setEditingStudent(null);
      showToast('تم تحديث بيانات الطالب بنجاح');
    } else {
      alert(res.error || 'فشل التعديل');
    }
  };

  // 4. إعادة تعيين كلمة المرور
  const handleResetPassword = async () => {
    if (!resettingStudent) return;

    setIsLoading(true);
    const res = await resetStudentPasswordAction(resettingStudent.id, customResetPassword);
    setIsLoading(false);

    if (res.success && res.newPassword) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === resettingStudent.id ? { ...s, password: res.newPassword! } : s
        )
      );
      setResettingStudent(null);
      setCustomResetPassword('');
      showToast(`تم تعيين كلمة المرور الجديدة: ${res.newPassword}`);
    } else {
      alert(res.error || 'فشلت إعادة تعيين كلمة المرور');
    }
  };

  // 5. حظر / إلغاء حظر طالب
  const handleToggleBan = async (student: StudentAccount) => {
    const isCurrentlyBanned = student.isBanned;
    const confirmMsg = isCurrentlyBanned
      ? `هل ترغب في فك الحظر عن الطالب (${student.username})؟`
      : `هل أنت متأكد من حظر الطالب (${student.username})؟ لن يتمكن من تسجيل الدخول للمنصة.`;

    if (!confirm(confirmMsg)) return;

    const res = await toggleBanStudentAction(student.id);
    if (res.success) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === student.id ? { ...s, isBanned: res.isBanned! } : s
        )
      );
      showToast(
        res.isBanned
          ? `تم حظر الطالب ${student.username} بنجاح`
          : `تم إلغاء الحظر عن الطالب ${student.username}`
      );
    } else {
      alert(res.error || 'حدث خطأ');
    }
  };

  // 6. حذف طالب
  const handleDeleteStudent = async () => {
    if (!deletingStudent) return;

    setIsLoading(true);
    const res = await deleteStudentAction(deletingStudent.id);
    setIsLoading(false);

    if (res.success) {
      setStudents((prev) => prev.filter((s) => s.id !== deletingStudent.id));
      setDeletingStudent(null);
      showToast('تم حذف الطالب نهائياً من النظام');
    } else {
      alert(res.error || 'فشل حذف الطالب');
    }
  };

  // 7. تصفير حساب الطالب وإعادته كطالب جديد لم يسجل بعد
  const handleResetToFresh = async (student: StudentAccount) => {
    const confirm = window.confirm(
      `هل أنت متأكد من تصفير حساب الطالب (${student.username})؟ سيتم مسح بياناته بالكامل ودرجاته وإعادته كحساب جديد في انتظار أول دخول مع توليد كلمة مرور جديدة.`
    );
    if (!confirm) return;

    setIsLoading(true);
    const res = await resetStudentToFreshAction(student.id);
    setIsLoading(false);

    if (res.success && res.student) {
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? res.student! : s))
      );
      showToast(`تم تصفير حساب ${student.username} بنجاح! كلمة المرور الجديدة: ${res.student.password}`);
    } else {
      alert(res.error || 'فشل تصفير حساب الطالب');
    }
  };

  // 8. تصدير كشف الحسابات CSV للتوزيع والبحث العلمي (مع الحماية من CSV Formula Injection)
  const handleExportCSV = () => {
    const csvCell = (raw: string | number | null | undefined): string => {
      let str = String(raw ?? '');
      // تحييد الرموز التي يفسرها Excel كمعادلات ضارة (= + - @ \t \r)
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'كود الدخول (Username)',
      'كلمة المرور (Password)',
      'المجموعة التجريبية',
      'رمز المجموعة (1-4)',
      'محفز الألعاب الرقمية',
      'رمز المحفز (1=شريط، 2=صدارة)',
      'نمط الشخصية',
      'رمز الشخصية (1=انبساطي، 2=انطوائي)',
      'الاسم الكامل (Full Name)',
      'رقم الهاتف (Phone)',
      'حالة التسجيل (Profile Status)',
      'حالة الحساب (Account Status)',
      'الاختبار القبلي (Pre-Test)',
      'المقياس البصري المكاني القبلي (من 45)',
      ...modules.map((m) => `اختبار ${m.title}`),
      ...modules.map((m) => `درجة نشاط ${m.title} (من 100)`),
      'الاختبار البعدي (Post-Test)',
      'المقياس البصري المكاني البعدي (من 45)',
      'نسبة التقدم الكلية (%)',
      'النقاط التراكمية للأنشطة (من 400)',
      'تاريخ الإنشاء (Created At)',
    ].map(csvCell);

    const rows = filteredStudents.map((s) => {
      const meta = getGroupMeta(resolveStudentGroup(s));
      const pb = computeStudentProgressBar(s);
      const pts = calculateStudentActivityPoints(s);
      const pwdDisplay = s.password ? s.password : 'مشفرة (مفعّلة)';
      return [
        csvCell(s.username),
        csvCell(pwdDisplay),
        csvCell(meta.group),
        csvCell(meta.groupCode),
        csvCell(meta.gamificationLabel),
        csvCell(meta.gamificationCode),
        csvCell(meta.personalityLabel),
        csvCell(meta.personalityCode),
        csvCell(s.fullName || 'لم يستكمل بياناته بعد'),
        csvCell(s.phone || '---'),
        csvCell(s.isProfileCompleted ? 'مكتمل' : 'في انتظار أول دخول'),
        csvCell(s.isBanned ? 'محظور' : 'نشط'),
        csvCell(s.preScore !== null ? s.preScore : '---'),
        csvCell(s.preScaleScore !== null && s.preScaleScore !== undefined ? s.preScaleScore : '---'),
        ...modules.map((m) => {
          const quiz = s.moduleQuizScores?.[m.id];
          return csvCell(quiz ? `${quiz.score}/${quiz.total}` : '---');
        }),
        ...modules.map((m) => {
          const sub = s.activitySubmissions?.[m.id];
          return csvCell(typeof sub?.score === 'number' ? sub.score : sub ? 'بانتظار التقييم' : '---');
        }),
        csvCell(s.postScore !== null ? s.postScore : '---'),
        csvCell(s.postScaleScore !== null && s.postScaleScore !== undefined ? s.postScaleScore : '---'),
        csvCell(`${pb.percentage}%`),
        csvCell(pts),
        csvCell(s.createdAt ? new Date(s.createdAt).toLocaleDateString('ar-EG') : '---'),
      ];
    });

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `نتائج_وبحث_طلاب_جامعة_طنطا_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleResetSupervisionAdminPassword = async () => {
    if (!resettingAdmin) return;
    setIsLoading(true);
    const res = await resetSupervisionAdminPasswordAction(
      resettingAdmin.id,
      customAdminPassword.trim() || undefined
    );
    setIsLoading(false);
    if (res.success && res.newPassword) {
      setNewAdminPasswordPreview({
        email: resettingAdmin.username,
        password: res.newPassword,
      });
      setResettingAdmin(null);
      setCustomAdminPassword('');
      showToast('تم تحديث كلمة مرور حساب الإشراف وتشفيرها بنجاح');
    } else {
      showToast(res.error || 'تعذر تحديث كلمة المرور');
    }
  };

  const handleToggleBanSupervisionAdmin = async (admin: SupervisionAdminAccount) => {
    setIsLoading(true);
    const res = await toggleBanSupervisionAdminAction(admin.id);
    setIsLoading(false);
    if (res.success && typeof res.isBanned === 'boolean') {
      setSupervisionAdmins((prev) =>
        prev.map((a) => (a.id === admin.id ? { ...a, isBanned: res.isBanned! } : a))
      );
      showToast(res.isBanned ? 'تم إيقاف حساب الإشراف مؤقتاً' : 'تم تفعيل حساب الإشراف بنجاح');
    } else {
      showToast(res.error || 'تعذر تحديث حالة الحساب');
    }
  };

  return (
    <div className="space-y-6 text-right">
      {/* إشعار عائم (Toast Notification) */}
      {toastMessage && (
        <div className="fixed bottom-6 left-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-asu-gold/40 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <Sparkles className="w-4 h-4 text-asu-gold-light shrink-0" />
          <span className="text-xs sm:text-sm font-bold">{toastMessage}</span>
        </div>
      )}

      {/* قسم حسابات فريق الإعداد والإشراف (مرئي لحساب المشرف العام فقط) */}
      {isRootAdmin && supervisionAdmins.length > 0 && (
        <Card className="p-0 border-2 border-asu-gold/45 bg-white shadow-sm rounded-3xl overflow-hidden">
          <div className="bg-gradient-to-l from-asu-navy-dark via-asu-navy to-[#1b2c6e] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-asu-gold/20 border border-asu-gold/40 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-asu-gold-light" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black text-white">
                  حسابات فريق الإعداد والإشراف (صلاحيات إدارية كاملة)
                </h2>
                <p className="text-[11px] text-slate-200">
                  هذا القسم خاص بحساب المشرف العام فقط ولا يظهر لبقية الحسابات ولا يؤثر على إحصائيات الطلاب
                </p>
              </div>
            </div>
            <Badge className="bg-asu-gold/20 text-asu-gold-light border border-asu-gold/40 w-fit text-[11px] font-bold">
              {supervisionAdmins.length} حسابات إشرافية
            </Badge>
          </div>

          <CardContent className="p-4 sm:p-5 space-y-3">
            {newAdminPasswordPreview && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-emerald-900 space-y-0.5">
                  <p className="font-black">تم توليد كلمة المرور الجديدة بنجاح (احفظها الآن):</p>
                  <p className="font-mono font-bold" dir="ltr">
                    {newAdminPasswordPreview.email} — {newAdminPasswordPreview.password}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-100 gap-1"
                    onClick={() =>
                      handleCopyPassword(
                        `new-admin-${newAdminPasswordPreview.email}`,
                        newAdminPasswordPreview.password
                      )
                    }
                  >
                    {copiedId === `new-admin-${newAdminPasswordPreview.email}` ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>نسخ كلمة المرور</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setNewAdminPasswordPreview(null)}
                    className="p-1 text-emerald-700 hover:text-emerald-950"
                    aria-label="إغلاق"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-black text-slate-500 bg-slate-50/80">
                    <th className="py-2.5 px-3 rounded-tr-xl">الاسم</th>
                    <th className="py-2.5 px-3">البريد الإلكتروني للدخول</th>
                    <th className="py-2.5 px-3">الصلاحية</th>
                    <th className="py-2.5 px-3">الحالة</th>
                    <th className="py-2.5 px-3 rounded-tl-xl text-left">إدارة الحساب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {supervisionAdmins.map((adm) => (
                    <tr key={adm.id} className="hover:bg-asu-gold-50/40 transition-colors">
                      <td className="py-3 px-3 font-black text-asu-navy">{adm.fullName}</td>
                      <td className="py-3 px-3">
                        <div className="inline-flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80">
                          <span className="font-mono text-[11px] font-bold text-slate-700" dir="ltr">
                            {adm.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyPassword(`email-${adm.id}`, adm.username)}
                            className="text-slate-400 hover:text-asu-navy transition-colors"
                            title="نسخ البريد الإلكتروني"
                          >
                            {copiedId === `email-${adm.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant="gold" className="text-[10px] font-bold">
                          مشرف إداري
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        {adm.isBanned ? (
                          <Badge variant="danger" className="text-[10px] font-bold">
                            موقوف
                          </Badge>
                        ) : (
                          <Badge variant="success" className="text-[10px] font-bold">
                            نشط
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isLoading}
                            onClick={() => {
                              setResettingAdmin(adm);
                              setCustomAdminPassword('');
                            }}
                            className="h-7 px-2.5 text-[11px] gap-1 border-slate-300 text-asu-navy"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>تغيير كلمة المرور</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isLoading}
                            onClick={() => handleToggleBanSupervisionAdmin(adm)}
                            className={`h-7 px-2.5 text-[11px] gap-1 ${
                              adm.isBanned
                                ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            <span>{adm.isBanned ? 'تفعيل' : 'إيقاف'}</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* بطاقات الإحصائيات العلوية لحسابات الطلاب */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">إجمالي الحسابات</span>
            <Users className="w-4 h-4 text-asu-navy" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-asu-navy">{totalCount}</span>
          <span className="text-[11px] text-slate-400 block mt-0.5">طالب مسجل بالمنظومة</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">استكملوا بياناتهم</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-emerald-600">{completedCount}</span>
          <span className="text-[11px] text-slate-400 block mt-0.5">طالب نشط بالاسم والهاتف</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">في انتظار أول دخول</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-amber-600">{pendingCount}</span>
          <span className="text-[11px] text-slate-400 block mt-0.5">بانتظار تسليم الكود وتفعيله</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">الحسابات المحظورة</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <span className="text-2xl sm:text-3xl font-black text-rose-600">{bannedCount}</span>
          <span className="text-[11px] text-slate-400 block mt-0.5">موقوفة بقرار الإدارة</span>
        </div>
      </div>

      {/* شريط أدوات التحكم والبحث والإجراءات */}
      <Card className="border-slate-200/90 bg-white shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* مربع البحث الفوري */}
            <div className="relative flex-1 max-w-md">
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="بحث بكود الطالب (user1001)، أو الاسم، أو الهاتف..."
                className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-asu-navy focus:bg-white transition-all"
              />
            </div>

            {/* أزرار الإجراءات الرئيسية */}
            <div className="flex flex-wrap items-center gap-2">
              {/* تصدير إكسيل */}
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="gap-1.5 text-xs border-slate-300 text-slate-700 hover:text-asu-navy"
                title="تصدير كشف كامل لتوزيع الأكواد وكلمات المرور على الطلاب"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>تصدير كشف التوزيع (CSV)</span>
              </Button>

              {/* توليد دفعة جديدة */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowBatchModal(true)}
                className="gap-1.5 text-xs border-asu-gold/50 text-asu-gold-dark hover:bg-asu-gold-50"
              >
                <Zap className="w-4 h-4 text-asu-gold-dark" />
                <span>توليد دفعة حسابات</span>
              </Button>

              {/* إضافة طالب فردي */}
              <Button
                size="sm"
                onClick={() => setShowAddModal(true)}
                className="gap-1.5 text-xs bg-asu-navy hover:bg-asu-navy-light text-white font-bold"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة طالب جديد</span>
              </Button>
            </div>
          </div>

          {/* فلاتر التصفية السريعة */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-400 text-[11px] font-bold ml-2">تصفية:</span>
            <button
              onClick={() => {
                setStatusFilter('all');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-asu-navy text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              الكل ({totalCount})
            </button>
            <button
              onClick={() => {
                setStatusFilter('completed');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'completed'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              مكتملي البيانات ({completedCount})
            </button>
            <button
              onClick={() => {
                setStatusFilter('pending');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'pending'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              في انتظار أول دخول ({pendingCount})
            </button>
            <button
              onClick={() => {
                setStatusFilter('banned');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'banned'
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              المحظورين ({bannedCount})
            </button>
          </div>

          {/* فلاتر المجموعات التجريبية الأربع (خاصة بالدكتور) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-400 text-[11px] font-bold ml-2">المجموعة التجريبية:</span>
            <button
              type="button"
              onClick={() => {
                setGroupFilter('all');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                groupFilter === 'all'
                  ? 'bg-asu-navy text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              كل المجموعات ({students.length})
            </button>
            {(['G1', 'G2', 'G3', 'G4'] as const).map((g) => {
              const count = students.filter((s) => resolveStudentGroup(s) === g).length;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGroupFilter(g);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    groupFilter === g
                      ? 'bg-asu-gold text-slate-950 shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {EXPERIMENTAL_GROUPS[g].shortAdminLabel} ({count})
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* جدول الطلاب المطور والحديث */}
      <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-extrabold">
              <tr>
                <th className="py-3.5 px-4">كود الطالب</th>
                <th className="py-3.5 px-4">كلمة المرور</th>
                <th className="py-3.5 px-4">المجموعة والنمط</th>
                <th className="py-3.5 px-4">الاسم الكامل</th>
                <th className="py-3.5 px-4">رقم الهاتف</th>
                <th className="py-3.5 px-4 text-center">القبلي (اختبار / مقياس)</th>
                <th className="py-3.5 px-4 text-center">البعدي (اختبار / مقياس)</th>
                <th className="py-3.5 px-4 text-center">التقدم / النقاط</th>
                <th className="py-3.5 px-4 text-center">حالة الحساب</th>
                <th className="py-3.5 px-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedStudents.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    لا يوجد طلاب مطابقين لنتائج البحث أو الفلتر
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((student) => {
                  const isRevealed = revealedPasswords[student.id];
                  const isCopied = copiedId === student.id;
                  const groupMeta = getGroupMeta(resolveStudentGroup(student));
                  const pb = computeStudentProgressBar(student);
                  const pts = calculateStudentActivityPoints(student);
                  const ungradedCount = Object.values(student.activitySubmissions || {}).filter(
                    (sub) => sub && (sub.score === null || sub.score === undefined)
                  ).length;

                  return (
                    <tr
                      key={student.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        student.isBanned ? 'bg-rose-50/40' : ''
                      }`}
                    >
                      {/* كود الطالب */}
                      <td className="py-3.5 px-4 font-mono font-bold text-asu-navy">
                        <span className="inline-block px-2 py-1 rounded-md bg-slate-100 border border-slate-200/80">
                          {student.username}
                        </span>
                      </td>

                      {/* كلمة المرور مع زر الكشف والنسخ (تُعرض المبدئية فقط قبل تفعيل الطالب وتشفير كلمته) */}
                      <td className="py-3.5 px-4">
                        {student.password ? (
                          <div className="inline-flex items-center gap-1.5 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200 font-mono text-[11px]">
                            <span className="font-bold text-slate-800 tracking-wider">
                              {isRevealed ? student.password : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRevealPassword(student.id)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                              title={isRevealed ? 'إخفاء' : 'إظهار'}
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPassword(student.id, student.password)}
                              className="text-slate-400 hover:text-asu-navy cursor-pointer p-0.5"
                              title="نسخ كلمة المرور"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                            <KeyRound className="w-3 h-3" />
                            <span>مشفّرة (مفعّلة)</span>
                          </span>
                        )}
                      </td>

                      {/* المجموعة التجريبية ونمط المحفز والشخصية (مرئي للدكتور فقط) */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 min-w-[140px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-black text-[11px] px-1.5 py-0.5 rounded bg-asu-navy text-white">
                              {groupMeta.group}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                groupMeta.gamificationType === 'progress_bar'
                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {groupMeta.gamificationLabel}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded w-fit ${
                              groupMeta.personalityType === 'extrovert'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-violet-50 text-violet-700'
                            }`}
                          >
                            الشخصية: {groupMeta.personalityLabel}
                          </span>
                        </div>
                      </td>

                      {/* الاسم الكامل */}
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {student.fullName ? (
                          <span>{student.fullName}</span>
                        ) : (
                          <span className="text-slate-400 italic font-normal text-[11px]">
                            لم يستكمل بعد (أول دخول)
                          </span>
                        )}
                      </td>

                      {/* رقم الهاتف */}
                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {student.phone ? (
                          <span>{student.phone}</span>
                        ) : (
                          <span className="text-slate-300">---</span>
                        )}
                      </td>

                      {/* درجات القبلي والبعدي (الاختبار + مقياس الذكاء البصري المكاني) */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {student.preScore !== null ? (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-800">
                              اختبار: {student.preScore} / {preQuestionsCount}
                            </span>
                          ) : (
                            <span className="text-slate-300">---</span>
                          )}
                          {student.preScaleScore !== null && student.preScaleScore !== undefined && (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 font-bold border border-sky-200 text-[10px]">
                              مقياس: {student.preScaleScore} / 45
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {student.postScore !== null ? (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                              اختبار: {student.postScore} / {postQuestionsCount}
                            </span>
                          ) : (
                            <span className="text-slate-300">---</span>
                          )}
                          {student.postScaleScore !== null && student.postScaleScore !== undefined && (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold border border-teal-200 text-[10px]">
                              مقياس: {student.postScaleScore} / 45
                            </span>
                          )}
                        </div>
                      </td>

                      {/* التقدم / النقاط وحالة تقييم الأنشطة */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {groupMeta.gamificationType === 'progress_bar' ? (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 font-mono font-black border border-sky-200">
                              {pb.percentage}%
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 font-mono font-black border border-amber-200">
                              {pts} / 400
                            </span>
                          )}
                          {ungradedCount > 0 && (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                              {ungradedCount} نشاط بانتظار التقييم
                            </span>
                          )}
                        </div>
                      </td>

                      {/* حالة الحساب */}
                      <td className="py-3.5 px-4 text-center">
                        {student.isBanned ? (
                          <Badge variant="danger" className="gap-1">
                            <Ban className="w-3 h-3" />
                            <span>محظور</span>
                          </Badge>
                        ) : student.isProfileCompleted ? (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>نشط ومسجل</span>
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="gap-1">
                            <Clock className="w-3 h-3" />
                            <span>في انتظار الدخول</span>
                          </Badge>
                        )}
                      </td>

                      {/* الإجراءات السريعة (Actions) */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          {/* معاينة إجابات الطالب والأنشطة */}
                          <button
                            type="button"
                            onClick={() => setInspectingStudent(student)}
                            className="p-2 sm:p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 cursor-pointer touch-manipulation"
                            title="عرض إجابات الطالب في الاختبارين القبلي والبعدي والأنشطة"
                          >
                            <FileText className="w-4 h-4" />
                          </button>

                          {/* تعديل البيانات */}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudent(student);
                              setEditForm({
                                username: student.username,
                                fullName: student.fullName,
                                phone: student.phone,
                                experimentalGroup: resolveStudentGroup(student),
                              });
                            }}
                            className="p-2 sm:p-1.5 rounded-lg text-slate-500 hover:text-asu-navy hover:bg-slate-100 active:bg-slate-200 cursor-pointer touch-manipulation"
                            title="تعديل بيانات الطالب"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {/* إعادة تعيين كلمة المرور */}
                          <button
                            type="button"
                            onClick={() => {
                              setResettingStudent(student);
                              setCustomResetPassword('');
                            }}
                            className="p-2 sm:p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 active:bg-amber-100 cursor-pointer touch-manipulation"
                            title="إعادة تعيين كلمة المرور"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>

                          {/* تصفير الحساب والدرجات وإعادته كطالب جديد */}
                          <button
                            type="button"
                            onClick={() => handleResetToFresh(student)}
                            className="p-2 sm:p-1.5 rounded-lg text-slate-500 hover:text-cyan-600 hover:bg-cyan-50 active:bg-cyan-100 cursor-pointer touch-manipulation"
                            title="تصفير الحساب والدرجات وإعادته كطالب جديد لم يسجل بعد"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>

                          {/* حظر / فك الحظر */}
                          <button
                            type="button"
                            onClick={() => handleToggleBan(student)}
                            className={`p-2 sm:p-1.5 rounded-lg cursor-pointer touch-manipulation ${
                              student.isBanned
                                ? 'text-emerald-600 hover:bg-emerald-50 active:bg-emerald-100'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100'
                            }`}
                            title={student.isBanned ? 'فك الحظر عن الطالب' : 'حظر الطالب'}
                          >
                            <Ban className="w-4 h-4" />
                          </button>

                          {/* حذف الحساب */}
                          <button
                            type="button"
                            onClick={() => setDeletingStudent(student)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف الطالب نهائياً"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ترقيم الصفحات (Pagination) */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              عرض الصفحة {currentPage} من أصل {totalPages} (إجمالي {filteredStudents.length} طالب)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="text-xs"
              >
                السابق
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="text-xs"
              >
                التالي
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* ========================================================================= */}
      {/* 1. نافذة إضافة طالب فردي جديد                                             */}
      {/* ========================================================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-asu-navy" />
                <span>إضافة حساب طالب جديد</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddStudent} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  كود الدخول / اسم المستخدم <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addForm.username}
                  onChange={(e) => setAddForm({ ...addForm, username: e.target.value })}
                  placeholder="مثال: user1101"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  كلمة المرور الأولية (اختياري، تُولد عشوائياً إذا تُرِكت فارغة)
                </label>
                <input
                  type="text"
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  placeholder="اتركها فارغة للتوليد التلقائي"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  اسم الطالب (اختياري - سيكمله الطالب عند أول دخول)
                </label>
                <input
                  type="text"
                  value={addForm.fullName}
                  onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
                  placeholder="أدخل اسم الطالب إن توفر مسبقاً"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">رقم الهاتف (اختياري)</label>
                <input
                  type="tel"
                  value={addForm.phone}
                  onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                  placeholder="01xxxxxxxxx"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">المجموعة التجريبية</label>
                <select
                  value={addForm.experimentalGroup}
                  onChange={(e) =>
                    setAddForm({ ...addForm, experimentalGroup: e.target.value as ExperimentalGroup })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-asu-navy"
                >
                  {(['G1', 'G2', 'G3', 'G4'] as const).map((g) => (
                    <option key={g} value={g}>
                      {EXPERIMENTAL_GROUPS[g].shortAdminLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddModal(false)}
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isLoading}
                  className="bg-asu-navy text-white font-bold"
                >
                  {isLoading ? 'جاري الإضافة...' : 'حفظ وإضافة الطالب'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. نافذة توليد دفعة حسابات (Batch Generate)                               */}
      {/* ========================================================================= */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Zap className="w-5 h-5 text-asu-gold-dark" />
                <span>توليد دفعة حسابات طلاب عشوائية</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBatchGenerate} className="space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                يقوم هذا الخيار بإنشاء حسابات جديدة تلقائياً مع كلمات مرور عشوائية فريدة لكل طالب،
                لتكون جاهزة للطباعة والتوزيع فوراً.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">عدد الحسابات</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={batchCount}
                    onChange={(e) => setBatchCount(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">بادئة الكود (Prefix)</label>
                  <input
                    type="text"
                    value={batchPrefix}
                    onChange={(e) => setBatchPrefix(e.target.value)}
                    placeholder="st"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">المجموعة التجريبية للدفعة</label>
                <select
                  value={batchGroup}
                  onChange={(e) => setBatchGroup(e.target.value as ExperimentalGroup)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-asu-navy"
                >
                  {(['G1', 'G2', 'G3', 'G4'] as const).map((g) => (
                    <option key={g} value={g}>
                      {EXPERIMENTAL_GROUPS[g].shortAdminLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-asu-gold-50/70 rounded-xl border border-asu-gold/30 text-xs text-asu-gold-dark">
                <span>مثال على الأكواد المتولدة: </span>
                <strong className="font-mono">{batchPrefix}1101, {batchPrefix}1102...</strong>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowBatchModal(false)}
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isLoading}
                  className="bg-asu-gold text-slate-950 font-black"
                >
                  {isLoading ? 'جاري التوليد...' : `توليد ${batchCount} طالب الآن`}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. نافذة تعديل بيانات طالب                                                */}
      {/* ========================================================================= */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-asu-navy" />
                <span>تعديل بيانات الطالب ({editingStudent.username})</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">كود الدخول / اسم المستخدم</label>
                <input
                  type="text"
                  required
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">الاسم الكامل للطالب</label>
                <input
                  type="text"
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  placeholder="أدخل الاسم الرسمي"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">رقم الهاتف / الواتساب</label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  placeholder="01xxxxxxxxx"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">المجموعة التجريبية</label>
                <select
                  value={editForm.experimentalGroup}
                  onChange={(e) =>
                    setEditForm({ ...editForm, experimentalGroup: e.target.value as ExperimentalGroup })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-asu-navy"
                >
                  {(['G1', 'G2', 'G3', 'G4'] as const).map((g) => (
                    <option key={g} value={g}>
                      {EXPERIMENTAL_GROUPS[g].shortAdminLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingStudent(null)}
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isLoading}
                  className="bg-asu-navy text-white font-bold"
                >
                  {isLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. نافذة إعادة تعيين كلمة المرور                                         */}
      {/* ========================================================================= */}
      {resettingStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-600" />
                <span>تغيير كلمة المرور للطالب ({resettingStudent.username})</span>
              </h3>
              <button
                type="button"
                onClick={() => setResettingStudent(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                يمكنك كتابة كلمة مرور محددة للطالب أو ترك الحقل فارغاً لتوليد كلمة مرور عشوائية جديدة تلقائياً.
              </p>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">كلمة المرور الجديدة</label>
                <input
                  type="text"
                  value={customResetPassword}
                  onChange={(e) => setCustomResetPassword(e.target.value)}
                  placeholder="اتركها فارغة للتوليد العشوائي"
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setResettingStudent(null)}
                >
                  إلغاء
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isLoading}
                  onClick={handleResetPassword}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                  {isLoading ? 'جاري التعيين...' : 'تأكيد تغيير كلمة المرور'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. نافذة تأكيد حذف طالب                                                  */}
      {/* ========================================================================= */}
      {deletingStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-rose-200 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">حذف حساب الطالب</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                هل أنت متأكد من رغبتك في حذف حساب الطالب (
                <strong className="font-mono text-slate-800">{deletingStudent.username}</strong>
                )؟ سيتم حذف بياناته وسجل إجاباته نهائياً.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeletingStudent(null)}
              >
                تراجع
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isLoading}
                onClick={handleDeleteStudent}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                {isLoading ? 'جاري الحذف...' : 'نعم، حذف الحساب'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 7. نافذة تغيير كلمة مرور حساب إشرافي (للمشرف العام فقط) */}
      {resettingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-asu-gold/40 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-asu-navy flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-asu-gold-dark" />
                <span>تغيير كلمة مرور حساب الإشراف</span>
              </h3>
              <button
                type="button"
                onClick={() => setResettingAdmin(null)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-600">
              <p className="font-bold text-slate-800">{resettingAdmin.fullName}</p>
              <p className="font-mono text-slate-500" dir="ltr">
                {resettingAdmin.username}
              </p>
              <label className="block pt-2 font-bold text-slate-700">
                كلمة مرور جديدة (اتركه فارغاً لتوليد كلمة مرور قوية تلقائياً):
              </label>
              <input
                type="text"
                dir="ltr"
                value={customAdminPassword}
                onChange={(e) => setCustomAdminPassword(e.target.value)}
                placeholder="مثال: Nayera@2026"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-asu-gold"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setResettingAdmin(null)}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                variant="gold"
                size="sm"
                disabled={isLoading}
                onClick={handleResetSupervisionAdminPassword}
                className="font-black"
              >
                {isLoading ? 'جاري التحديث...' : 'حفظ كلمة المرور الجديدة'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 6. نافذة عرض وفحص إجابات الطالب والأنشطة */}
      {inspectingStudent && (
        <StudentAnswersModal
          student={inspectingStudent}
          allQuestions={allQuestions}
          modules={modules}
          onClose={() => setInspectingStudent(null)}
          onStudentUpdated={(updated) => {
            setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            setInspectingStudent(updated);
          }}
        />
      )}
    </div>
  );
}
