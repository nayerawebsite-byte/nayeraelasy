'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, setVerifiedUserSessionCookie } from '@/lib/auth/session';
import { safeStringEqual, verifyPassword } from '@/lib/auth/password';
import {
  backfillAdminEncryptedPasswordInternal,
  findAccountForLogin,
} from '@/lib/server/data';
import adminsData from '@/data/admins.json';

export interface AuthState {
  error?: string;
}

interface LocalAdminRecord {
  id: string;
  username: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'admin';
}

export async function loginAction(
  prevState: AuthState | null,
  formData: FormData
): Promise<AuthState> {
  const identifier = ((formData.get('identifier') as string) || '').trim();
  const password = ((formData.get('password') as string) || '').trim();

  if (!identifier || !password) {
    return { error: 'يرجى إدخال اسم المستخدم / كود الطالب وكلمة المرور' };
  }

  if (identifier.length > 100 || password.length > 128) {
    return { error: 'بيانات الدخول غير صالحة، يرجى مراجعة المدخلات' };
  }

  const cleanId = identifier.toLowerCase();

  // 1. فحص الحساب الرئيسي للمشرف العام (من متغير البيئة ADMIN_PASSWORD فقط في الإنتاج)
  const isRootAdmin =
    cleanId === 'admin@tu.edu.eg' ||
    cleanId === 'admin.env@tu.edu.eg' ||
    cleanId === 'admin';

  if (isRootAdmin) {
    const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
    if (!envAdminPassword) {
      return {
        error:
          'لم يتم ضبط كلمة مرور المشرف العام في متغيرات البيئة (ADMIN_PASSWORD). يرجى إضافتها في إعدادات الاستضافة.',
      };
    }

    if (!safeStringEqual(password, envAdminPassword)) {
      return { error: 'كلمة مرور المشرف الأكاديمي غير صحيحة، يرجى إعادة المحاولة' };
    }

    await setVerifiedUserSessionCookie(
      {
        id: 'admin-root-id',
        student_id: 'admin@tu.edu.eg',
        full_name: 'د. المشرف الأكاديمي العام (جامعة طنطا)',
        role: 'admin',
        is_banned: false,
        is_profile_completed: true,
      },
      86400 * 7
    );
    redirect('/admin/dashboard');
  }

  // 2. البحث باستعلام صف واحد مفهرس في قاعدة البيانات (سوبابيز) للطلاب والمشرفين
  const account = await findAccountForLogin(cleanId);

  if (account) {
    if (!verifyPassword(password, account.password)) {
      return { error: 'كلمة المرور غير صحيحة، يرجى التأكد وإعادة المحاولة' };
    }

    if (account.is_banned) {
      return {
        error: 'عذراً، تم إيقاف هذا الحساب من قِبل إدارة المنصة، يرجى مراجعة المشرف الأكاديمي',
      };
    }

    const role = account.role === 'admin' ? 'admin' : 'student';
    const isCompleted = role === 'admin' ? true : Boolean(account.is_profile_completed);

    if (role === 'admin' && !account.encrypted_password) {
      await backfillAdminEncryptedPasswordInternal(account.id, password);
    }

    await setVerifiedUserSessionCookie(
      {
        id: account.id,
        student_id: account.username,
        full_name:
          account.full_name ||
          (role === 'admin' ? 'مشرف أكاديمي' : `طالب (${account.username})`),
        phone: account.phone || '',
        role,
        is_banned: false,
        is_profile_completed: isCompleted,
      },
      role === 'admin' ? 86400 * 7 : 86400 * 30
    );

    if (role === 'admin') {
      redirect('/admin/dashboard');
    }
    if (!isCompleted) {
      redirect('/complete-profile');
    }
    redirect('/');
  }

  // 3. فحص حسابات المشرفين المعتمدة في admins.json (في حال لم يُنشأ الحساب في جدول accounts بعد)
  const matchedAdmin = (adminsData as LocalAdminRecord[]).find((adm) => {
    const u = adm.username.toLowerCase();
    const padded = u.replace('admin', 'admin0');
    return (
      cleanId === u ||
      cleanId === padded ||
      cleanId === `${u}@tu.edu.eg` ||
      cleanId === `${padded}@tu.edu.eg`
    );
  });

  if (matchedAdmin) {
    if (!verifyPassword(password, matchedAdmin.password)) {
      return { error: 'كلمة مرور المشرف الأكاديمي غير صحيحة، يرجى مراجعة بيانات الاعتماد' };
    }

    await setVerifiedUserSessionCookie(
      {
        id: matchedAdmin.id,
        student_id: matchedAdmin.username,
        full_name: matchedAdmin.fullName,
        role: 'admin',
        is_banned: false,
        is_profile_completed: true,
      },
      86400 * 7
    );
    redirect('/admin/dashboard');
  }

  return {
    error: 'بيانات الدخول غير صحيحة، يرجى التأكد من اسم المستخدم وكلمة المرور',
  };
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect('/login');
}
