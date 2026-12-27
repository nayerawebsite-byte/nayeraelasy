'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import type {
  ExperimentalGroup,
  GamificationType,
  StudentAccount,
  SupervisionAdminAccount,
} from '@/lib/types/database';
import { createServiceClient } from '@/lib/supabase/server';
import { isLiveSupabaseConfigured } from '@/lib/supabase/config';
import {
  assertAdmin,
  getVerifiedUserSession,
  setVerifiedUserSessionCookie,
} from '@/lib/auth/session';
import {
  encryptAdminSecret,
  generateSecurePassword,
  hashPassword,
} from '@/lib/auth/password';
import { SPATIAL_SCALE_ANSWER_KEY } from '@/lib/spatial-scale.server';
import { SPATIAL_SCALE_TOTAL_ITEMS } from '@/lib/spatial-scale';
import {
  calculateStudentActivityPoints,
  computeGroupLeaderboardFromCandidates,
  computeStudentProgressBar,
  getGroupMeta,
  resolveStudentGamificationType,
  resolveStudentGroup,
  type StudentGamificationState,
} from '@/lib/gamification';
import {
  CACHE_TAGS,
  getAllStudentsAdminInternal,
  getCachedGroupLeaderboardRows,
  getCachedModules,
  getCurrentStudentCached,
  getStudentFullAdminInternal,
  getStudentProgressRowByIdOrUsername,
  getSupervisionAdminsInternal,
  getVerifiedSessionCached,
  mapDbAccountToStudent,
  mapStudentToDbAccount,
  writeLocalStudentsFile,
  type DbAccountRow,
} from '@/lib/server/data';

function invalidateLeaderboardCaches(group?: ExperimentalGroup) {
  if (!group || group === 'G3') {
    updateTag(CACHE_TAGS.LEADERBOARD_G3);
  }
  if (!group || group === 'G4') {
    updateTag(CACHE_TAGS.LEADERBOARD_G4);
  }
}

// دالة قراءة سجل الطلاب للإدارة — محصورة بالمشرف الأكاديمي فقط!
export async function getStudentsListAction(): Promise<StudentAccount[]> {
  await assertAdmin();
  return getAllStudentsAdminInternal();
}

async function assertRootAdmin() {
  const session = await assertAdmin();
  if (session.id !== 'admin-root-id') {
    throw new Error('غير مصرح — هذه الصلاحية محصورة بحساب المشرف العام فقط');
  }
  return session;
}

// جلب حسابات فريق الإعداد والإشراف والمحكمين لعرضها داخل لوحة الإدارة
// كلمات المرور تُفك وتُرسل حصرياً لحساب المشرف الأكاديمي العام فقط
export async function getSupervisionAdminsAction(): Promise<SupervisionAdminAccount[]> {
  const session = await assertAdmin();
  const isRoot = session.id === 'admin-root-id';
  return getSupervisionAdminsInternal({ includePasswords: isRoot });
}

// إنشاء حساب مسؤول أو مشرف جديد (للمشرف العام فقط)
export async function createSupervisionAdminAction(data: {
  username: string;
  fullName: string;
  password?: string;
}): Promise<{
  success: boolean;
  admin?: SupervisionAdminAccount;
  plainPassword?: string;
  error?: string;
}> {
  try {
    await assertRootAdmin();
    const rawUser = data.username.trim().toLowerCase();
    const fullName = data.fullName.trim();

    if (!rawUser || rawUser.length < 3 || rawUser.length > 100) {
      return { success: false, error: 'يرجى إدخال بريد إلكتروني أو اسم مستخدم صالح' };
    }
    if (!fullName || fullName.length < 2 || fullName.length > 140) {
      return { success: false, error: 'يرجى إدخال اسم المشرف أو المسؤول بالكامل' };
    }
    if (rawUser === 'admin@tu.edu.eg' || rawUser === 'admin.env@tu.edu.eg' || rawUser === 'admin') {
      return { success: false, error: 'هذا الاسم محجوز لحساب المشرف العام الرئيسي' };
    }

    const email = rawUser.includes('@') ? rawUser : `${rawUser}@tu.edu.eg`;
    const plainPassword =
      data.password && data.password.trim().length >= 6
        ? data.password.trim()
        : `TuAdmin@${generateSecurePassword(6)}`;

    if (plainPassword.length > 128) {
      return { success: false, error: 'كلمة المرور طويلة جداً' };
    }

    if (!isLiveSupabaseConfigured()) {
      return { success: false, error: 'قاعدة البيانات غير مفعّلة' };
    }

    const supabase = createServiceClient();
    const { data: existing } = await supabase
      .from('accounts')
      .select('id')
      .ilike('username', email)
      .maybeSingle();

    if (existing) {
      return { success: false, error: 'هذا البريد الإلكتروني مسجل مسبقاً في النظام' };
    }

    const newId = `admin-custom-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('accounts').insert([
      {
        id: newId,
        username: email,
        password: hashPassword(plainPassword),
        encrypted_password: encryptAdminSecret(plainPassword),
        full_name: fullName,
        phone: '',
        role: 'admin',
        is_profile_completed: true,
        is_banned: false,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ]);

    if (error) {
      return { success: false, error: 'تعذر حفظ الحساب الإداري الجديد في قاعدة البيانات' };
    }

    revalidatePath('/admin/dashboard');
    return {
      success: true,
      plainPassword,
      admin: {
        id: newId,
        username: email,
        fullName,
        category: 'official',
        password: plainPassword,
        isBanned: false,
        createdAt: nowIso,
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'تعذر إنشاء الحساب الإداري';
    return { success: false, error: msg };
  }
}

// إعادة تعيين كلمة مرور أحد حسابات الإعداد والإشراف (للمشرف العام فقط)
export async function resetSupervisionAdminPasswordAction(
  adminId: string,
  customPassword?: string
): Promise<{ success: boolean; newPassword?: string; error?: string }> {
  try {
    await assertRootAdmin();
    const cleanId = adminId.trim();
    if (!cleanId) return { success: false, error: 'معرف الحساب غير صالح' };

    const plainPassword =
      customPassword && customPassword.trim().length >= 6
        ? customPassword.trim()
        : `TuAdmin@${generateSecurePassword(6)}`;

    if (plainPassword.length > 128) {
      return { success: false, error: 'كلمة المرور طويلة جداً' };
    }

    if (!isLiveSupabaseConfigured()) {
      return { success: false, error: 'قاعدة البيانات غير مفعّلة' };
    }

    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('accounts')
      .update({
        password: hashPassword(plainPassword),
        encrypted_password: encryptAdminSecret(plainPassword),
        updated_at: new Date().toISOString(),
      })
      .eq('id', cleanId)
      .eq('role', 'admin')
      .select('id')
      .maybeSingle();

    if (error || !data) {
      return { success: false, error: 'تعذر تحديث كلمة المرور لحساب الإشراف' };
    }

    revalidatePath('/admin/dashboard');
    return { success: true, newPassword: plainPassword };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور';
    return { success: false, error: msg };
  }
}

// إيقاف أو تفعيل أحد حسابات الإعداد والإشراف (للمشرف العام فقط)
export async function toggleBanSupervisionAdminAction(
  adminId: string
): Promise<{ success: boolean; isBanned?: boolean; error?: string }> {
  try {
    await assertRootAdmin();
    const cleanId = adminId.trim();
    if (!cleanId) return { success: false, error: 'معرف الحساب غير صالح' };

    if (!isLiveSupabaseConfigured()) {
      return { success: false, error: 'قاعدة البيانات غير مفعّلة' };
    }

    const supabase = createServiceClient();
    const { data: existing, error: fetchError } = await supabase
      .from('accounts')
      .select('id, is_banned')
      .eq('id', cleanId)
      .eq('role', 'admin')
      .maybeSingle();

    if (fetchError || !existing) {
      return { success: false, error: 'لم يتم العثور على حساب الإشراف' };
    }

    const nextBanned = !Boolean(existing.is_banned);
    const { error: updateError } = await supabase
      .from('accounts')
      .update({
        is_banned: nextBanned,
        updated_at: new Date().toISOString(),
      })
      .eq('id', cleanId)
      .eq('role', 'admin');

    if (updateError) {
      return { success: false, error: 'تعذر تحديث حالة الحساب' };
    }

    revalidatePath('/admin/dashboard');
    return { success: true, isBanned: nextBanned };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'تعذر تحديث حالة الحساب';
    return { success: false, error: msg };
  }
}

// دالة جلب تفاصيل وإجابات طالب واحد كاملة عند الطلب فقط (لنافذة المعاينة الإدارية)
export async function getStudentFullDetailsAction(
  studentId: string
): Promise<{ success: boolean; student?: StudentAccount; error?: string }> {
  try {
    await assertAdmin();
    const student = await getStudentFullAdminInternal(studentId);
    if (!student) {
      return { success: false, error: 'لم يتم العثور على سجل الطالب' };
    }
    return { success: true, student };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'تعذر جلب تفاصيل الطالب';
    return { success: false, error: msg };
  }
}

// 1. إضافة طالب جديد فردي (استعلام تحقق مفهرس بدلاً من قراءة كل الطلاب)
export async function createStudentAction(data: {
  username: string;
  fullName?: string;
  phone?: string;
  password?: string;
  experimentalGroup?: ExperimentalGroup;
}): Promise<{ success: boolean; student?: StudentAccount; error?: string }> {
  try {
    await assertAdmin();

    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanUsername || cleanUsername.length > 60) {
      return { success: false, error: 'يرجى إدخال اسم مستخدم / كود صالح للطالب' };
    }

    const groupMeta = getGroupMeta(data.experimentalGroup || 'G1');
    const cleanFullName = data.fullName?.trim() || '';
    const cleanPhone = data.phone?.trim() || '';
    const isCompleted = !!(cleanFullName && cleanPhone);
    const plainPassword = data.password?.trim() || generateSecurePassword();

    const newStudent: StudentAccount = {
      id: `std-${Date.now()}`,
      username: cleanUsername,
      // إذا كان الحساب مكتملاً بالفعل نُشفّر كلمة المرور فوراً، وإلا تبقى مبدئية لحين أول دخول للطالب
      password: isCompleted ? hashPassword(plainPassword) : plainPassword,
      fullName: cleanFullName,
      phone: cleanPhone,
      experimentalGroup: groupMeta.group,
      gamificationType: groupMeta.gamificationType,
      personalityType: groupMeta.personalityType,
      completedSlidesModules: [],
      totalPoints: 0,
      isProfileCompleted: isCompleted,
      isBanned: false,
      preScore: null,
      postScore: null,
      moduleProgress: '0/4',
      status: 'not_started',
      createdAt: new Date().toISOString(),
    };

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: existing } = await supabase
        .from('accounts')
        .select('id')
        .ilike('username', cleanUsername)
        .maybeSingle();

      if (existing) {
        return { success: false, error: 'اسم المستخدم / الكود مسجل بالفعل لطالب آخر' };
      }

      const { error } = await supabase.from('accounts').insert({
        ...mapStudentToDbAccount(newStudent),
        role: 'student',
        created_at: newStudent.createdAt,
      });

      if (error) {
        console.error('Supabase createStudent error:', error.message);
        return { success: false, error: 'تعذر حفظ الطالب الجديد في قاعدة البيانات' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      if (students.some((s) => s.username.toLowerCase() === cleanUsername)) {
        return { success: false, error: 'اسم المستخدم / الكود مسجل بالفعل لطالب آخر' };
      }
      students.unshift(newStudent);
      await writeLocalStudentsFile(students);
    }

    revalidatePath('/admin/dashboard');

    return {
      success: true,
      student: {
        ...newStudent,
        // نعيد كلمة المرور للعرض الفوري للمشرف إن كانت مبدئية، أو فارغة إن كانت مشفرة
        password: isCompleted ? '' : plainPassword,
      },
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة الطالب';
    return { success: false, error: errorMsg };
  }
}

// 2. توليد دفعة حسابات طلاب عشوائية (Batch Generation — تقرأ عمود username فقط)
export async function generateBatchStudentsAction(
  count: number,
  prefix = 'st',
  experimentalGroup: ExperimentalGroup = 'G1'
): Promise<{ success: boolean; count?: number; error?: string }> {
  try {
    await assertAdmin();

    if (!Number.isInteger(count) || count <= 0 || count > 500) {
      return { success: false, error: 'يرجى تحديد عدد بين 1 و 500 طالب' };
    }

    const cleanPrefix = (prefix.trim() || 'st').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleanPrefix) {
      return { success: false, error: 'البادئة غير صالحة' };
    }

    const groupMeta = getGroupMeta(experimentalGroup);
    let existingUsernames: string[] = [];

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data, error } = await supabase
        .from('accounts')
        .select('username')
        .eq('role', 'student');

      if (error) {
        return { success: false, error: 'تعذر قراءة قائمة الأكواد الحالية' };
      }
      existingUsernames = (data || []).map((r) => String(r.username || ''));
    } else {
      const students = await getAllStudentsAdminInternal();
      existingUsernames = students.map((s) => s.username);
    }

    let highestNum = 1000;
    existingUsernames.forEach((u) => {
      const lower = u.toLowerCase();
      if (lower.startsWith(cleanPrefix)) {
        const numPart = parseInt(lower.slice(cleanPrefix.length), 10);
        if (!Number.isNaN(numPart) && numPart > highestNum) {
          highestNum = numPart;
        }
      }
    });

    const nowMs = Date.now();
    const nowIso = new Date().toISOString();
    const newBatch: StudentAccount[] = [];

    for (let i = 1; i <= count; i++) {
      const nextNum = highestNum + i;
      const username = `${cleanPrefix}${nextNum}`;

      newBatch.push({
        id: `std-${nextNum}-${nowMs}-${i}`,
        username,
        password: generateSecurePassword(),
        fullName: '',
        phone: '',
        experimentalGroup: groupMeta.group,
        gamificationType: groupMeta.gamificationType,
        personalityType: groupMeta.personalityType,
        completedSlidesModules: [],
        totalPoints: 0,
        isProfileCompleted: false,
        isBanned: false,
        preScore: null,
        postScore: null,
        moduleProgress: '0/4',
        status: 'not_started',
        createdAt: nowIso,
      });
    }

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const records = newBatch.map((s) => ({
        ...mapStudentToDbAccount(s),
        role: 'student',
        created_at: s.createdAt,
      }));
      const { error } = await supabase.from('accounts').insert(records);
      if (error) {
        console.error('Supabase batch insert error:', error.message);
        return { success: false, error: 'تعذر حفظ دفعة الحسابات في قاعدة البيانات' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      await writeLocalStudentsFile([...newBatch, ...students]);
    }

    revalidatePath('/admin/dashboard');
    return { success: true, count: newBatch.length };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء توليد الحسابات';
    return { success: false, error: errorMsg };
  }
}

// 3. تعديل بيانات طالب (تحديث صف واحد فقط بدون مسح شامل)
export async function updateStudentAction(
  id: string,
  data: {
    username?: string;
    fullName?: string;
    phone?: string;
    experimentalGroup?: ExperimentalGroup;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertAdmin();

    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: currentRow, error: fetchErr } = await supabase
        .from('accounts')
        .select('id, username, full_name, phone, experimental_group')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !currentRow) {
        return { success: false, error: 'لم يتم العثور على الطالب في النظام' };
      }

      const patch: Record<string, unknown> = { updated_at: nowIso };

      if (data.username) {
        const cleanUsername = data.username.trim().toLowerCase();
        const { data: duplicate } = await supabase
          .from('accounts')
          .select('id')
          .ilike('username', cleanUsername)
          .neq('id', id)
          .maybeSingle();

        if (duplicate) {
          return { success: false, error: 'اسم المستخدم هذا مستخدم بالفعل من قِبل طالب آخر' };
        }
        patch.username = cleanUsername;
      }

      if (data.fullName !== undefined) patch.full_name = data.fullName.trim();
      if (data.phone !== undefined) patch.phone = data.phone.trim();

      if (data.experimentalGroup) {
        const groupMeta = getGroupMeta(data.experimentalGroup);
        patch.experimental_group = groupMeta.group;
        patch.gamification_type = groupMeta.gamificationType;
        patch.personality_type = groupMeta.personalityType;
      }

      const { error: updateErr } = await supabase
        .from('accounts')
        .update(patch)
        .eq('id', id);

      if (updateErr) {
        console.error('Supabase updateStudent error:', updateErr.message);
        return { success: false, error: 'تعذر تحديث بيانات الطالب في قاعدة البيانات' };
      }

      invalidateLeaderboardCaches();
    } else {
      const students = await getAllStudentsAdminInternal();
      const studentIdx = students.findIndex((s) => s.id === id);
      if (studentIdx === -1) {
        return { success: false, error: 'لم يتم العثور على الطالب في النظام' };
      }

      if (data.username) {
        const cleanUsername = data.username.trim().toLowerCase();
        if (students.some((s) => s.id !== id && s.username.toLowerCase() === cleanUsername)) {
          return { success: false, error: 'اسم المستخدم هذا مستخدم بالفعل من قِبل طالب آخر' };
        }
        students[studentIdx].username = cleanUsername;
      }
      if (data.fullName !== undefined) students[studentIdx].fullName = data.fullName.trim();
      if (data.phone !== undefined) students[studentIdx].phone = data.phone.trim();
      if (data.experimentalGroup) {
        const groupMeta = getGroupMeta(data.experimentalGroup);
        students[studentIdx].experimentalGroup = groupMeta.group;
        students[studentIdx].gamificationType = groupMeta.gamificationType;
        students[studentIdx].personalityType = groupMeta.personalityType;
      }
      students[studentIdx].updatedAt = nowIso;
      await writeLocalStudentsFile(students);
      invalidateLeaderboardCaches();
    }

    revalidatePath('/admin/dashboard');
    revalidatePath('/');
    revalidatePath('/modules');

    return { success: true };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء تعديل بيانات الطالب';
    return { success: false, error: errorMsg };
  }
}

// 4. إعادة تعيين كلمة المرور لطالب (تحديث صف واحد فقط)
export async function resetStudentPasswordAction(
  id: string,
  newPassword?: string
): Promise<{ success: boolean; newPassword?: string; error?: string }> {
  try {
    await assertAdmin();

    const assignedPassword = newPassword?.trim() || generateSecurePassword();
    if (assignedPassword.length < 4 || assignedPassword.length > 128) {
      return { success: false, error: 'كلمة المرور يجب أن تتراوح بين 4 و 128 خانة' };
    }

    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: row, error: fetchErr } = await supabase
        .from('accounts')
        .select('id, is_profile_completed')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !row) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }

      // إذا كان الطالب مكتمل الملف نشفر الكلمة فوراً (ونعرضها للمشرف مرة واحدة الآن في رسالة النجاح)
      const storedPassword = row.is_profile_completed
        ? hashPassword(assignedPassword)
        : assignedPassword;

      const { error: updateErr } = await supabase
        .from('accounts')
        .update({
          password: storedPassword,
          updated_at: nowIso,
        })
        .eq('id', id);

      if (updateErr) {
        console.error('Supabase resetStudentPassword error:', updateErr.message);
        return { success: false, error: 'تعذر تحديث كلمة المرور في قاعدة البيانات' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      const studentIdx = students.findIndex((s) => s.id === id);
      if (studentIdx === -1) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }
      students[studentIdx].password = students[studentIdx].isProfileCompleted
        ? hashPassword(assignedPassword)
        : assignedPassword;
      students[studentIdx].updatedAt = nowIso;
      await writeLocalStudentsFile(students);
    }

    revalidatePath('/admin/dashboard');
    return { success: true, newPassword: assignedPassword };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة تعيين كلمة المرور';
    return { success: false, error: errorMsg };
  }
}

// 5. حظر أو إلغاء حظر طالب (تحديث صف واحد فقط + تحديث كاش الصدارة)
export async function toggleBanStudentAction(
  id: string
): Promise<{ success: boolean; isBanned?: boolean; error?: string }> {
  try {
    await assertAdmin();

    const nowIso = new Date().toISOString();
    let newBannedState = false;

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: row, error: fetchErr } = await supabase
        .from('accounts')
        .select('id, is_banned, experimental_group')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !row) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }

      newBannedState = !row.is_banned;
      const { error: updateErr } = await supabase
        .from('accounts')
        .update({ is_banned: newBannedState, updated_at: nowIso })
        .eq('id', id);

      if (updateErr) {
        console.error('Supabase toggleBan error:', updateErr.message);
        return { success: false, error: 'تعذر تحديث حالة الحظر في قاعدة البيانات' };
      }

      invalidateLeaderboardCaches(row.experimental_group as ExperimentalGroup | undefined);
    } else {
      const students = await getAllStudentsAdminInternal();
      const studentIdx = students.findIndex((s) => s.id === id);
      if (studentIdx === -1) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }
      newBannedState = !students[studentIdx].isBanned;
      students[studentIdx].isBanned = newBannedState;
      students[studentIdx].updatedAt = nowIso;
      await writeLocalStudentsFile(students);
      invalidateLeaderboardCaches(students[studentIdx].experimentalGroup);
    }

    revalidatePath('/admin/dashboard');
    return { success: true, isBanned: newBannedState };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء تغيير حالة حظر الطالب';
    return { success: false, error: errorMsg };
  }
}

// 6. حذف طالب نهائياً من النظام (عملية حذف مباشرة واحدة فقط)
export async function deleteStudentAction(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertAdmin();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase.from('accounts').delete().eq('id', id);
      if (error) {
        console.error('Supabase deleteStudent error:', error.message);
        return { success: false, error: 'فشل حذف الطالب من قاعدة البيانات' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      const filtered = students.filter((s) => s.id !== id);
      await writeLocalStudentsFile(filtered);
    }

    invalidateLeaderboardCaches();
    revalidatePath('/admin/dashboard');
    return { success: true };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء حذف الطالب';
    return { success: false, error: errorMsg };
  }
}

// 7. إعادة ضبط بيانات الطالب كأنه لم يسجل بعد (تحديث صف واحد فقط)
export async function resetStudentToFreshAction(
  id: string
): Promise<{ success: boolean; student?: StudentAccount; error?: string }> {
  try {
    await assertAdmin();

    const newPwd = generateSecurePassword();
    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: row, error: fetchErr } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !row) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }

      const existing = mapDbAccountToStudent(row as unknown as DbAccountRow);
      const preservedGroup = resolveStudentGroup(existing);
      const preservedMeta = getGroupMeta(preservedGroup);

      const freshStudent: StudentAccount = {
        ...existing,
        fullName: '',
        phone: '',
        password: newPwd,
        experimentalGroup: preservedMeta.group,
        gamificationType: preservedMeta.gamificationType,
        personalityType: preservedMeta.personalityType,
        completedSlidesModules: [],
        totalPoints: 0,
        isProfileCompleted: false,
        isBanned: false,
        preScore: null,
        postScore: null,
        preScaleScore: null,
        postScaleScore: null,
        moduleProgress: '0/4',
        status: 'not_started',
        preTestAnswers: {},
        postTestAnswers: {},
        preScaleAnswers: {},
        postScaleAnswers: {},
        moduleQuizScores: {},
        activitySubmissions: {},
        updatedAt: nowIso,
      };

      const { error: updateErr } = await supabase
        .from('accounts')
        .update(mapStudentToDbAccount(freshStudent))
        .eq('id', id);

      if (updateErr) {
        console.error('Supabase resetStudentToFresh error:', updateErr.message);
        return { success: false, error: 'تعذر إعادة ضبط بيانات الطالب في قاعدة البيانات' };
      }

      invalidateLeaderboardCaches(preservedGroup);
      revalidatePath('/admin/dashboard');
      revalidatePath('/');
      revalidatePath('/pre-test');
      revalidatePath('/post-test');
      revalidatePath('/modules');

      return { success: true, student: freshStudent };
    }

    const students = await getAllStudentsAdminInternal();
    const studentIdx = students.findIndex(
      (s) => s.id === id || s.username.toLowerCase() === id.toLowerCase()
    );
    if (studentIdx === -1) {
      return { success: false, error: 'لم يتم العثور على الطالب' };
    }

    const preservedGroup = resolveStudentGroup(students[studentIdx]);
    const preservedMeta = getGroupMeta(preservedGroup);
    students[studentIdx] = {
      ...students[studentIdx],
      fullName: '',
      phone: '',
      password: newPwd,
      experimentalGroup: preservedMeta.group,
      gamificationType: preservedMeta.gamificationType,
      personalityType: preservedMeta.personalityType,
      completedSlidesModules: [],
      totalPoints: 0,
      isProfileCompleted: false,
      isBanned: false,
      preScore: null,
      postScore: null,
      preScaleScore: null,
      postScaleScore: null,
      moduleProgress: '0/4',
      status: 'not_started',
      preTestAnswers: {},
      postTestAnswers: {},
      preScaleAnswers: {},
      postScaleAnswers: {},
      moduleQuizScores: {},
      activitySubmissions: {},
    };

    await writeLocalStudentsFile(students);
    invalidateLeaderboardCaches(preservedGroup);
    revalidatePath('/admin/dashboard');
    revalidatePath('/');
    revalidatePath('/pre-test');
    revalidatePath('/post-test');
    revalidatePath('/modules');

    return { success: true, student: students[studentIdx] };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء إعادة ضبط بيانات الطالب';
    return { success: false, error: msg };
  }
}

// 8. إجراء الطالب: إكمال الملف الشخصي وتشفير كلمة المرور الجديدة عند أول دخول
export async function completeStudentProfileAction(data: {
  fullName: string;
  phone: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string; redirectTo?: string }> {
  try {
    const session = await getVerifiedUserSession();
    if (!session || session.role !== 'student') {
      return { success: false, error: 'يرجى تسجيل الدخول أولاً' };
    }

    const cleanName = (data.fullName || '').trim();
    const cleanPhone = (data.phone || '').trim();
    const cleanPassword = (data.newPassword || '').trim();

    if (!cleanName || cleanName.length < 2 || cleanName.length > 120) {
      return { success: false, error: 'يرجى كتابة الاسم الكامل للطالب بشكل صحيح' };
    }

    if (!cleanPhone || cleanPhone.length < 6 || cleanPhone.length > 30) {
      return { success: false, error: 'يرجى إدخال رقم هاتف محمول / واتساب صالح للتواصل' };
    }

    if (!cleanPassword || cleanPassword.length < 4 || cleanPassword.length > 128) {
      return { success: false, error: 'كلمة المرور الجديدة يجب أن تتكون من 4 خانات على الأقل' };
    }

    const hashedPassword = hashPassword(cleanPassword);
    const nowIso = new Date().toISOString();

    const student = await getStudentProgressRowByIdOrUsername(session.id, session.student_id);
    if (!student) {
      return { success: false, error: 'لم يتم العثور على سجل حسابك في المنصة' };
    }
    if (student.isBanned) {
      return { success: false, error: 'عذراً، هذا الحساب موقوف من قِبل الإدارة' };
    }

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('accounts')
        .update({
          full_name: cleanName,
          phone: cleanPhone,
          password: hashedPassword,
          is_profile_completed: true,
          updated_at: nowIso,
        })
        .eq('id', student.id);

      if (error) {
        console.error('Supabase completeStudentProfile error:', error.message);
        return { success: false, error: 'تعذر حفظ بياناتك في قاعدة البيانات، يرجى المحاولة ثانية' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      const idx = students.findIndex((s) => s.id === student.id);
      if (idx !== -1) {
        students[idx].fullName = cleanName;
        students[idx].phone = cleanPhone;
        students[idx].password = hashedPassword;
        students[idx].isProfileCompleted = true;
        students[idx].updatedAt = nowIso;
        await writeLocalStudentsFile(students);
      }
    }

    await setVerifiedUserSessionCookie(
      {
        id: student.id,
        student_id: student.username,
        full_name: cleanName,
        phone: cleanPhone,
        role: 'student',
        is_profile_completed: true,
        is_banned: false,
      },
      86400 * 30
    );

    revalidatePath('/', 'layout');
    revalidatePath('/complete-profile');
    revalidatePath('/pre-test');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true, redirectTo: '/' };
  } catch (err) {
    console.error('completeStudentProfileAction error:', err);
    return { success: false, error: 'حدث خطأ أثناء حفظ البيانات، يرجى المحاولة مجدداً' };
  }
}

// 9. تسجيل إتمام شرائح الموديول (تحديث جزئي لعمود واحد فقط بجلسة موقعة)
export async function markModuleSlidesCompletedAction(
  moduleId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await getVerifiedUserSession();
    if (!session) {
      return { success: false, error: 'يرجى تسجيل الدخول أولاً' };
    }
    if (session.role === 'admin') {
      return { success: true };
    }

    const student = await getStudentProgressRowByIdOrUsername(session.id, session.student_id);
    if (!student) {
      return { success: false, error: 'لم يتم العثور على الطالب' };
    }
    if (student.isBanned) {
      return { success: false, error: 'هذا الحساب موقوف' };
    }

    const existing = Array.isArray(student.completedSlidesModules)
      ? student.completedSlidesModules
      : [];

    if (existing.includes(moduleId)) {
      return { success: true };
    }

    const nextSlides = [...existing, moduleId];
    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const patch: Record<string, unknown> = {
        completed_slides_modules: nextSlides,
        updated_at: nowIso,
      };
      if (student.status === 'not_started') {
        patch.status = 'in_progress';
      }

      const { error } = await supabase.from('accounts').update(patch).eq('id', student.id);
      if (error) {
        console.error('Supabase markModuleSlidesCompleted error:', error.message);
        return { success: false, error: 'تعذر حفظ تقدم الشرائح' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      const idx = students.findIndex((s) => s.id === student.id);
      if (idx !== -1) {
        students[idx].completedSlidesModules = nextSlides;
        if (students[idx].status === 'not_started') students[idx].status = 'in_progress';
        students[idx].updatedAt = nowIso;
        await writeLocalStudentsFile(students);
      }
    }

    revalidatePath('/', 'layout');
    revalidatePath('/modules');
    revalidatePath(`/modules/${moduleId}`);
    revalidatePath('/admin/dashboard');

    return { success: true };
  } catch (err) {
    console.error('Error in markModuleSlidesCompletedAction:', err);
    return { success: false, error: 'تعذر حفظ تقدم الشرائح' };
  }
}

// 10. تقييم واعتماد درجة النشاط التطبيقي من قِبل الدكتور (تحديث صف واحد + تحديث كاش الصدارة)
export async function gradeStudentActivityAction(
  studentId: string,
  moduleId: string,
  score: number,
  feedback?: string
): Promise<{ success: boolean; student?: StudentAccount; error?: string }> {
  try {
    await assertAdmin();

    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
      return { success: false, error: 'يجب أن تكون درجة النشاط رقماً بين 0 و 100' };
    }

    const cleanScore = Math.round(numericScore);
    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { data: row, error: fetchErr } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', studentId)
        .maybeSingle();

      if (fetchErr || !row) {
        return { success: false, error: 'لم يتم العثور على الطالب' };
      }

      const student = mapDbAccountToStudent(row as unknown as DbAccountRow, {
        maskHashedPassword: true,
      });
      const submissions = student.activitySubmissions || {};
      const existingSub = submissions[moduleId];
      if (!existingSub) {
        return { success: false, error: 'لم يقم الطالب بتسليم هذا النشاط بعد' };
      }

      const updatedSubmissions = {
        ...submissions,
        [moduleId]: {
          ...existingSub,
          score: cleanScore,
          gradedAt: nowIso,
          feedback: feedback !== undefined ? feedback.trim().slice(0, 1000) : existingSub.feedback,
        },
      };

      const updatedStudent: StudentAccount = {
        ...student,
        activitySubmissions: updatedSubmissions,
        updatedAt: nowIso,
      };
      updatedStudent.totalPoints = calculateStudentActivityPoints(updatedStudent);

      const { error: updateErr } = await supabase
        .from('accounts')
        .update({
          activity_submissions: updatedSubmissions,
          total_points: updatedStudent.totalPoints,
          updated_at: nowIso,
        })
        .eq('id', student.id);

      if (updateErr) {
        console.error('Supabase gradeStudentActivity error:', updateErr.message);
        return { success: false, error: 'تعذر حفظ الدرجة في قاعدة البيانات' };
      }

      invalidateLeaderboardCaches(resolveStudentGroup(updatedStudent));
      revalidatePath('/', 'layout');
      revalidatePath('/');
      revalidatePath('/modules');
      revalidatePath(`/modules/${moduleId}`);
      revalidatePath('/admin/dashboard');

      return { success: true, student: updatedStudent };
    }

    const students = await getAllStudentsAdminInternal();
    const cleanId = studentId.trim().toLowerCase();
    const studentIdx = students.findIndex(
      (s) => s.id.toLowerCase() === cleanId || s.username.toLowerCase() === cleanId
    );
    if (studentIdx === -1) {
      return { success: false, error: 'لم يتم العثور على الطالب' };
    }

    const submissions = students[studentIdx].activitySubmissions || {};
    const existingSub = submissions[moduleId];
    if (!existingSub) {
      return { success: false, error: 'لم يقم الطالب بتسليم هذا النشاط بعد' };
    }

    students[studentIdx].activitySubmissions = {
      ...submissions,
      [moduleId]: {
        ...existingSub,
        score: cleanScore,
        gradedAt: nowIso,
        feedback: feedback !== undefined ? feedback.trim().slice(0, 1000) : existingSub.feedback,
      },
    };
    students[studentIdx].totalPoints = calculateStudentActivityPoints(students[studentIdx]);
    students[studentIdx].updatedAt = nowIso;

    await writeLocalStudentsFile(students);
    invalidateLeaderboardCaches(resolveStudentGroup(students[studentIdx]));
    revalidatePath('/', 'layout');
    revalidatePath('/');
    revalidatePath('/modules');
    revalidatePath(`/modules/${moduleId}`);
    revalidatePath('/admin/dashboard');

    return { success: true, student: students[studentIdx] };
  } catch (err) {
    console.error('Error grading activity:', err);
    return { success: false, error: 'حدث خطأ أثناء اعتماد درجة النشاط' };
  }
}

// 11. استرجاع حالة محفز الألعاب المعزولة للطالب الحالي فقط (يشترك في كاش الطلب + كاش لوحة الصدارة)
export async function getStudentGamificationStateAction(): Promise<StudentGamificationState | null> {
  try {
    const student = await getCurrentStudentCached();
    if (!student || student.isBanned || !student.isProfileCompleted) {
      return null;
    }

    const gamificationType = resolveStudentGamificationType(student);
    if (gamificationType === 'progress_bar') {
      return {
        type: 'progress_bar',
        progressBar: computeStudentProgressBar(student),
      };
    }

    const group = resolveStudentGroup(student);
    const boardGroup: 'G3' | 'G4' = group === 'G4' ? 'G4' : 'G3';
    const cachedRows = await getCachedGroupLeaderboardRows(boardGroup);

    const candidates = cachedRows.map((row) => ({
      id: row.id,
      username: row.username,
      fullName: row.fullName,
      points: row.totalPoints,
    }));

    const myPoints = calculateStudentActivityPoints(student);
    return {
      type: 'leaderboard',
      leaderboard: computeGroupLeaderboardFromCandidates(candidates, student.id, myPoints),
    };
  } catch (err) {
    unstable_rethrow(err);
    console.warn('getStudentGamificationStateAction error:', err);
    return null;
  }
}

// 12. تسليم وتصحيح مقياس الذكاء البصري المكاني على الخادم فقط (تحديث جزئي + مفتاح إجابات معزول)
export async function submitSpatialScaleAction(
  scaleType: 'pre_scale' | 'post_scale',
  answers: Record<string, number>
): Promise<{ success: boolean; score?: number; total?: number; error?: string }> {
  try {
    const session = await getVerifiedUserSession();
    if (!session) {
      return { success: false, error: 'يجب تسجيل الدخول أولاً لتسليم المقياس' };
    }

    const itemIds = Object.keys(SPATIAL_SCALE_ANSWER_KEY);
    const missingCount = itemIds.filter(
      (id) => answers?.[id] === undefined || answers?.[id] === null
    ).length;

    if (missingCount > 0) {
      return {
        success: false,
        error: `لا يمكن تسليم المقياس: متبقي ${missingCount} مفردات دون إجابة. يرجى الإجابة على جميع المفردات الـ ${SPATIAL_SCALE_TOTAL_ITEMS}.`,
      };
    }

    let calculatedScore = 0;
    const sanitizedAnswers: Record<string, number> = {};
    for (const id of itemIds) {
      const val = Number(answers[id]);
      sanitizedAnswers[id] = val;
      if (val === SPATIAL_SCALE_ANSWER_KEY[id]) {
        calculatedScore += 1;
      }
    }

    // للأدمن (معاينة فقط)
    if (session.role === 'admin') {
      return {
        success: true,
        score: calculatedScore,
        total: SPATIAL_SCALE_TOTAL_ITEMS,
      };
    }

    const student = await getStudentProgressRowByIdOrUsername(session.id, session.student_id);
    if (!student) {
      return { success: false, error: 'لم يتم العثور على سجل الطالب' };
    }
    if (student.isBanned) {
      return { success: false, error: 'عذراً، هذا الحساب موقوف من قِبل الإدارة' };
    }

    if (
      scaleType === 'pre_scale' &&
      student.preScaleScore !== null &&
      student.preScaleScore !== undefined
    ) {
      return { success: false, error: 'تم أداء المقياس القبلي مسبقاً ولا يمكن إعادته.' };
    }
    if (
      scaleType === 'post_scale' &&
      student.postScaleScore !== null &&
      student.postScaleScore !== undefined
    ) {
      return { success: false, error: 'تم أداء المقياس البعدي مسبقاً ولا يمكن إعادته.' };
    }

    const nowIso = new Date().toISOString();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const patch: Record<string, unknown> = { updated_at: nowIso };

      if (scaleType === 'pre_scale') {
        patch.pre_scale_score = calculatedScore;
        patch.pre_scale_answers = sanitizedAnswers;
        if (student.status === 'not_started') patch.status = 'in_progress';
      } else {
        patch.post_scale_score = calculatedScore;
        patch.post_scale_answers = sanitizedAnswers;
        if (student.postScore !== null && student.postScore !== undefined) {
          patch.status = 'completed';
        }
      }

      const { error } = await supabase.from('accounts').update(patch).eq('id', student.id);
      if (error) {
        console.error('Supabase submitSpatialScale error:', error.message);
        return { success: false, error: 'تعذر حفظ إجابات المقياس في قاعدة البيانات' };
      }
    } else {
      const students = await getAllStudentsAdminInternal();
      const idx = students.findIndex((s) => s.id === student.id);
      if (idx !== -1) {
        if (scaleType === 'pre_scale') {
          students[idx].preScaleScore = calculatedScore;
          students[idx].preScaleAnswers = sanitizedAnswers;
          if (students[idx].status === 'not_started') students[idx].status = 'in_progress';
        } else {
          students[idx].postScaleScore = calculatedScore;
          students[idx].postScaleAnswers = sanitizedAnswers;
          if (students[idx].postScore !== null && students[idx].postScore !== undefined) {
            students[idx].status = 'completed';
          }
        }
        students[idx].updatedAt = nowIso;
        await writeLocalStudentsFile(students);
      }
    }

    revalidatePath('/', 'layout');
    revalidatePath('/');
    revalidatePath('/pre-test');
    revalidatePath('/pre-scale');
    revalidatePath('/post-test');
    revalidatePath('/post-scale');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return {
      success: true,
      score: calculatedScore,
      total: SPATIAL_SCALE_TOTAL_ITEMS,
    };
  } catch (err) {
    console.error('Error submitting spatial scale:', err);
    return { success: false, error: 'حدث خطأ أثناء حفظ إجابات المقياس' };
  }
}

// 13. استرجاع الحالة التعليمية الشاملة للطالب (يشترك في كاش الطلب — 0 استعلامات للزائر والأدمن، 1 صف فقط للطالب)
export interface StudentProgressData {
  isLoggedIn: boolean;
  role: 'student' | 'admin' | null;
  studentId: string | null;
  username: string | null;
  fullName: string | null;
  phone: string | null;
  gamificationType?: GamificationType | null;
  preTestCompleted: boolean;
  preScore: number | null;
  preScaleCompleted: boolean;
  preScaleScore: number | null;
  postTestCompleted: boolean;
  postScore: number | null;
  postScaleCompleted: boolean;
  postScaleScore: number | null;
  currentModuleIndex: number;
  completedModulesCount: number;
  totalModulesCount: number;
  moduleProgress: string;
  isAllModulesCompleted: boolean;
  isFullyCompleted: boolean;
  isBanned: boolean;
  isProfileCompleted: boolean;
}

export async function getStudentProgressAction(): Promise<StudentProgressData> {
  const [modules, session] = await Promise.all([
    getCachedModules(),
    getVerifiedSessionCached(),
  ]);
  const totalModules = modules.length || 1;

  const defaultState: StudentProgressData = {
    isLoggedIn: false,
    role: null,
    studentId: null,
    username: null,
    fullName: null,
    phone: null,
    preTestCompleted: false,
    preScore: null,
    preScaleCompleted: false,
    preScaleScore: null,
    postTestCompleted: false,
    postScore: null,
    postScaleCompleted: false,
    postScaleScore: null,
    currentModuleIndex: 0,
    completedModulesCount: 0,
    totalModulesCount: totalModules,
    moduleProgress: `0/${totalModules}`,
    isAllModulesCompleted: false,
    isFullyCompleted: false,
    isBanned: false,
    isProfileCompleted: false,
  };

  if (!session) {
    return defaultState;
  }

  if (session.role === 'admin') {
    return {
      ...defaultState,
      isLoggedIn: true,
      role: 'admin',
      fullName: session.full_name || 'د. المشرف الأكاديمي',
      preTestCompleted: true,
      preScaleCompleted: true,
      postTestCompleted: true,
      postScaleCompleted: true,
      currentModuleIndex: totalModules,
      completedModulesCount: totalModules,
      isAllModulesCompleted: true,
      isFullyCompleted: true,
      isProfileCompleted: true,
    };
  }

  const student = await getCurrentStudentCached();
  if (!student) {
    return defaultState;
  }

  const preCompleted = student.preScore !== null;
  const preScaleDone = student.preScaleScore !== null && student.preScaleScore !== undefined;
  const postCompleted = student.postScore !== null;
  const postScaleDone = student.postScaleScore !== null && student.postScaleScore !== undefined;
  const completedModules = parseInt(student.moduleProgress?.split('/')[0] || '0', 10) || 0;
  const allModulesDone = completedModules >= totalModules;

  return {
    isLoggedIn: true,
    role: 'student',
    studentId: student.id,
    username: student.username,
    fullName: student.fullName || `طالب (${student.username})`,
    phone: student.phone || '',
    gamificationType: resolveStudentGamificationType(student),
    preTestCompleted: preCompleted,
    preScore: student.preScore,
    preScaleCompleted: preScaleDone,
    preScaleScore: student.preScaleScore ?? null,
    postTestCompleted: postCompleted,
    postScore: student.postScore,
    postScaleCompleted: postScaleDone,
    postScaleScore: student.postScaleScore ?? null,
    currentModuleIndex: completedModules,
    completedModulesCount: completedModules,
    totalModulesCount: totalModules,
    moduleProgress: student.moduleProgress || `0/${totalModules}`,
    isAllModulesCompleted: allModulesDone,
    isFullyCompleted: (postCompleted && postScaleDone) || student.status === 'completed',
    isBanned: student.isBanned,
    isProfileCompleted: student.isProfileCompleted,
  };
}
