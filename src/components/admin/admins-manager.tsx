'use client';

import React, { useMemo, useState } from 'react';
import type { SupervisionAdminAccount } from '@/lib/types/database';
import {
  createSupervisionAdminAction,
  resetSupervisionAdminPasswordAction,
  toggleBanSupervisionAdminAction,
} from '@/lib/actions/student.actions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

interface AdminsManagerProps {
  initialAdmins: SupervisionAdminAccount[];
  canManage?: boolean;
}

export function AdminsManager({ initialAdmins, canManage = false }: AdminsManagerProps) {
  const [admins, setAdmins] = useState<SupervisionAdminAccount[]>(initialAdmins);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'supervision' | 'official'>('all');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ fullName: '', username: '', password: '' });

  const [resettingAdmin, setResettingAdmin] = useState<SupervisionAdminAccount | null>(null);
  const [customPassword, setCustomPassword] = useState('');

  const [revealedCredential, setRevealedCredential] = useState<{
    title: string;
    email: string;
    password: string;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    showToast('تم النسخ بنجاح');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const supervisionCount = useMemo(
    () => admins.filter((a) => a.category === 'supervision').length,
    [admins]
  );
  const officialCount = useMemo(
    () => admins.filter((a) => a.category === 'official').length,
    [admins]
  );
  const activeCount = useMemo(() => admins.filter((a) => !a.isBanned).length, [admins]);

  const filteredAdmins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return admins.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) || a.username.toLowerCase().includes(q)
      );
    });
  }, [admins, searchQuery, categoryFilter]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.fullName.trim() || !addForm.username.trim()) return;
    setIsLoading(true);
    const res = await createSupervisionAdminAction({
      fullName: addForm.fullName.trim(),
      username: addForm.username.trim(),
      password: addForm.password.trim() || undefined,
    });
    setIsLoading(false);

    if (res.success && res.admin && res.plainPassword) {
      setAdmins((prev) => {
        const supervision = prev.filter((a) => a.category === 'supervision');
        const rest = prev.filter((a) => a.category !== 'supervision');
        return [...supervision, res.admin!, ...rest];
      });
      setRevealedCredential({
        title: `تم إنشاء حساب ${res.admin.fullName} بنجاح (احفظ بيانات الدخول الآن):`,
        email: res.admin.username,
        password: res.plainPassword,
      });
      setAddForm({ fullName: '', username: '', password: '' });
      setShowAddModal(false);
      showToast('تم إنشاء الحساب الإداري الجديد بنجاح');
    } else {
      showToast(res.error || 'تعذر إنشاء الحساب الإداري');
    }
  };

  const handleResetPassword = async () => {
    if (!resettingAdmin) return;
    setIsLoading(true);
    const res = await resetSupervisionAdminPasswordAction(
      resettingAdmin.id,
      customPassword.trim() || undefined
    );
    setIsLoading(false);

    if (res.success && res.newPassword) {
      setAdmins((prev) =>
        prev.map((a) =>
          a.id === resettingAdmin.id ? { ...a, password: res.newPassword } : a
        )
      );
      setRevealedPasswords((prev) => ({ ...prev, [resettingAdmin.id]: true }));
      setRevealedCredential({
        title: `تم تحديث كلمة مرور ${resettingAdmin.fullName} بنجاح (احفظها الآن):`,
        email: resettingAdmin.username,
        password: res.newPassword,
      });
      setResettingAdmin(null);
      setCustomPassword('');
      showToast('تم تحديث كلمة المرور وتشفيرها بنجاح');
    } else {
      showToast(res.error || 'تعذر تحديث كلمة المرور');
    }
  };

  const handleToggleBan = async (adm: SupervisionAdminAccount) => {
    setIsLoading(true);
    const res = await toggleBanSupervisionAdminAction(adm.id);
    setIsLoading(false);

    if (res.success && typeof res.isBanned === 'boolean') {
      setAdmins((prev) =>
        prev.map((a) => (a.id === adm.id ? { ...a, isBanned: res.isBanned! } : a))
      );
      showToast(res.isBanned ? 'تم إيقاف الحساب مؤقتاً' : 'تم إعادة تفعيل الحساب بنجاح');
    } else {
      showToast(res.error || 'تعذر تحديث حالة الحساب');
    }
  };

  return (
    <div className="space-y-6 text-right">
      {toastMessage && (
        <div className="fixed bottom-6 left-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-asu-gold/40 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <Sparkles className="w-4 h-4 text-asu-gold-light shrink-0" />
          <span className="text-xs sm:text-sm font-bold">{toastMessage}</span>
        </div>
      )}

      {/* بطاقات ملخص الحسابات الإدارية */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4 border-asu-gold/40 bg-white shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500">إجمالي الحسابات الإدارية</p>
              <p className="text-2xl font-black text-asu-navy mt-1">{admins.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-asu-navy-50 text-asu-navy flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 border-asu-gold/40 bg-white shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500">فريق الإعداد والإشراف</p>
              <p className="text-2xl font-black text-asu-gold-dark mt-1">{supervisionCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-asu-gold-50 text-asu-gold-dark flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500">حسابات المحكمين</p>
              <p className="text-2xl font-black text-slate-800 mt-1">{officialCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 border-emerald-200 bg-white shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500">حسابات نشطة</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{activeCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* بطاقة القائمة الكاملة للمشرفين والمسؤولين */}
      <Card className="p-0 border-2 border-asu-gold/40 bg-white shadow-sm rounded-3xl overflow-hidden">
        <div className="bg-gradient-to-l from-asu-navy-dark via-asu-navy to-[#1b2c6e] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-asu-gold/20 border border-asu-gold/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-asu-gold-light" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                حسابات المشرفين والمحكمين
              </h2>
              <p className="text-[11px] text-slate-200">
                {canManage
                  ? 'إدارة فريق الإعداد والإشراف وحسابات المحكمين بشكل مستقل عن شؤون الطلاب'
                  : 'قائمة فريق الإعداد والإشراف وحسابات المحكمين المعتمدة في المنصة'}
              </p>
            </div>
          </div>

          {canManage && (
            <Button
              type="button"
              variant="gold"
              size="sm"
              onClick={() => setShowAddModal(true)}
              className="gap-1.5 font-black text-xs shrink-0 w-fit"
            >
              <UserPlus className="w-4 h-4" />
              <span>إضافة مشرف / محكم</span>
            </Button>
          )}
        </div>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {revealedCredential && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-900 space-y-1">
                <p className="font-black">{revealedCredential.title}</p>
                <p className="font-mono font-bold text-emerald-950" dir="ltr">
                  {revealedCredential.email} &nbsp;|&nbsp; {revealedCredential.password}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-100 gap-1"
                  onClick={() =>
                    handleCopy(
                      'revealed-cred',
                      `${revealedCredential.email}\n${revealedCredential.password}`
                    )
                  }
                >
                  {copiedId === 'revealed-cred' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>نسخ البيانات</span>
                </Button>
                <button
                  type="button"
                  onClick={() => setRevealedCredential(null)}
                  className="p-1 text-emerald-700 hover:text-emerald-950"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* شريط البحث والفلترة */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم أو البريد الإلكتروني..."
                className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:ring-2 focus:ring-asu-gold focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: `الكل (${admins.length})` },
                  { id: 'supervision', label: `الإعداد والإشراف (${supervisionCount})` },
                  { id: 'official', label: `المحكمون (${officialCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCategoryFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    categoryFilter === f.id
                      ? 'bg-asu-navy text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* جدول الحسابات بالترتيب المعتمد */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-500 bg-slate-50">
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-3">الاسم والصفة</th>
                  <th className="py-3 px-3">البريد الإلكتروني للدخول</th>
                  {canManage && <th className="py-3 px-3">كلمة المرور</th>}
                  <th className="py-3 px-3">التصنيف</th>
                  <th className="py-3 px-3">الحالة</th>
                  {canManage && <th className="py-3 px-3 text-left">الإجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAdmins.map((adm, idx) => (
                  <tr
                    key={adm.id}
                    className={`transition-colors ${
                      adm.category === 'supervision'
                        ? 'bg-asu-gold-50/35 hover:bg-asu-gold-50/70'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 font-black text-asu-navy">{adm.fullName}</td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200/90">
                        <span className="font-mono text-[11px] font-bold text-slate-700" dir="ltr">
                          {adm.username}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(`email-${adm.id}`, adm.username)}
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
                    {canManage && (
                      <td className="py-3 px-3">
                        {adm.password ? (
                          <div className="inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200/90">
                            <span
                              className="font-mono text-[11px] font-bold text-slate-800 select-all"
                              dir="ltr"
                            >
                              {revealedPasswords[adm.id] ? adm.password : '••••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [adm.id]: !prev[adm.id],
                                }))
                              }
                              className="text-slate-400 hover:text-asu-navy transition-colors"
                              title={revealedPasswords[adm.id] ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                            >
                              {revealedPasswords[adm.id] ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(`pwd-${adm.id}`, adm.password!)}
                              className="text-slate-400 hover:text-asu-navy transition-colors"
                              title="نسخ كلمة المرور"
                            >
                              {copiedId === `pwd-${adm.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResettingAdmin(adm);
                              setCustomPassword('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-bold transition-colors cursor-pointer"
                            title="تم تغيير كلمة المرور قبل تفعيل ميزة العرض — اضغط لإعادة التعيين وحفظها للعرض"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>مشفّرة — اضغط لإعادة التعيين</span>
                          </button>
                        )}
                      </td>
                    )}
                    <td className="py-3 px-3">
                      {adm.category === 'supervision' ? (
                        <Badge variant="gold" className="text-[10px] font-bold">
                          إعداد وإشراف
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] font-bold border-slate-300 text-slate-700">
                          محكم
                        </Badge>
                      )}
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
                    {canManage && (
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isLoading}
                            onClick={() => {
                              setResettingAdmin(adm);
                              setCustomPassword('');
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
                            onClick={() => handleToggleBan(adm)}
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
                    )}
                  </tr>
                ))}

                {filteredAdmins.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 7 : 5} className="py-8 text-center text-xs text-slate-500">
                      لا توجد حسابات مطابقة لنتيجة البحث الحالية.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* نافذة إضافة مشرف أو مسؤول جديد */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAdmin}
            className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-asu-gold/40 text-right space-y-4 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-asu-navy flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-asu-gold-dark" />
                <span>إضافة حساب مشرف أو مسؤول جديد</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-bold text-slate-700">الاسم الكامل والصفة:</label>
                <input
                  type="text"
                  required
                  value={addForm.fullName}
                  onChange={(e) => setAddForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="مثال: أ.د/ محمد أحمد (محكم)"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-asu-gold"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700">
                  البريد الإلكتروني أو اسم المستخدم:
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={addForm.username}
                  onChange={(e) => setAddForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="name@tu.edu.eg"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-asu-gold"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700">
                  كلمة المرور (اتركها فارغة لتوليد كلمة مرور قوية تلقائياً):
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={addForm.password}
                  onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="توليد تلقائي آمن"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-asu-gold"
                />
              </div>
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
                variant="gold"
                size="sm"
                disabled={isLoading}
                className="font-black"
              >
                {isLoading ? 'جاري الإنشاء...' : 'إنشاء الحساب الإداري'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* نافذة تغيير كلمة المرور */}
      {resettingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-asu-gold/40 text-right space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-asu-navy flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-asu-gold-dark" />
                <span>تغيير كلمة مرور الحساب الإداري</span>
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
                value={customPassword}
                onChange={(e) => setCustomPassword(e.target.value)}
                placeholder="مثال: TuAdmin@2026"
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
                onClick={handleResetPassword}
                className="font-black"
              >
                {isLoading ? 'جاري التحديث...' : 'حفظ كلمة المرور الجديدة'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
