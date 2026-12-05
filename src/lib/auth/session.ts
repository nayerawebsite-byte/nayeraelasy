import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { UserRole } from '@/lib/types/database';

export const SESSION_COOKIE_NAME = 'dev_demo_user';

export interface UserSessionPayload {
  id: string;
  student_id: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  is_banned?: boolean;
  is_profile_completed?: boolean;
  exp?: number;
  signature?: string;
}

/**
 * استخراج سر التوقيع الرقمي:
 * في الإنتاج يُستخدم SESSION_SECRET أو يُشتق تلقائياً من SUPABASE_SERVICE_ROLE_KEY
 * دون الاعتماد على أي مفتاح عام ثابت في الكود.
 */
export function getSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 16) {
    return explicit;
  }

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRole && serviceRole.length >= 16) {
    return `derived_session_hmac::${serviceRole}`;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET environment variable must be configured in production.');
  }

  return 'local_dev_only_session_secret_do_not_use_in_prod';
}

function buildCanonicalString(payload: Omit<UserSessionPayload, 'signature'>): string {
  return [
    payload.id || '',
    payload.student_id || '',
    payload.role || '',
    String(Boolean(payload.is_banned)),
    String(Boolean(payload.is_profile_completed)),
    String(payload.exp ?? 0),
  ].join(':');
}

/**
 * إنشاء توقيع HMAC-SHA256 رقمي للجلسة لمنع أي تلاعب بالصلاحيات أو الهوية
 */
export function signSessionPayload(payload: Omit<UserSessionPayload, 'signature'>): string {
  const dataToSign = buildCanonicalString(payload);
  return crypto.createHmac('sha256', getSessionSecret()).update(dataToSign).digest('hex');
}

/**
 * التحقق الصارم من صحة توقيع الجلسة وصلاحية وقتها (التوقيع إلزامي بدون استثناء)
 */
export function verifySessionPayload(payload: UserSessionPayload | null | undefined): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (typeof payload.signature !== 'string' || payload.signature.length !== 64) return false;
  if (!payload.id || !payload.role) return false;

  if (typeof payload.exp === 'number' && payload.exp > 0) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (nowSeconds > payload.exp) {
      return false;
    }
  }

  try {
    const expectedSig = signSessionPayload(payload);
    const sigBuf = Buffer.from(payload.signature, 'hex');
    const expBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expBuf.length || sigBuf.length === 0) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

/**
 * التحقق من كوكيز الجلسة باستخدام Web Crypto (متوافق مع Proxy/Edge و Node)
 */
export async function verifySessionCookieValue(
  rawCookieValue: string | undefined | null
): Promise<UserSessionPayload | null> {
  if (!rawCookieValue) return null;

  try {
    const payload = JSON.parse(rawCookieValue) as UserSessionPayload;
    if (!payload || typeof payload !== 'object') return null;
    if (typeof payload.signature !== 'string' || payload.signature.length !== 64) return null;
    if (!payload.id || !payload.role) return null;

    if (typeof payload.exp === 'number' && payload.exp > 0) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (nowSeconds > payload.exp) {
        return null;
      }
    }

    const secret = getSessionSecret();
    const encoder = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const dataToSign = buildCanonicalString(payload);
    const sigBuffer = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(dataToSign));
    const expectedHex = Array.from(new Uint8Array(sigBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (expectedHex.length !== payload.signature.length) return null;

    let diff = 0;
    for (let i = 0; i < expectedHex.length; i++) {
      diff |= expectedHex.charCodeAt(i) ^ payload.signature.charCodeAt(i);
    }
    if (diff !== 0) return null;

    return payload;
  } catch {
    return null;
  }
}

/**
 * إنشاء وحفظ كوكيز الجلسة الموقّعة رقمياً
 */
export async function setVerifiedUserSessionCookie(
  data: Omit<UserSessionPayload, 'signature' | 'exp'>,
  maxAgeSeconds = 86400 * 7
): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const payloadWithoutSig: Omit<UserSessionPayload, 'signature'> = {
    ...data,
    exp,
  };
  const signature = signSessionPayload(payloadWithoutSig);
  const cookieStore = await cookies();

  cookieStore.set(
    SESSION_COOKIE_NAME,
    JSON.stringify({
      ...payloadWithoutSig,
      signature,
    }),
    {
      path: '/',
      maxAge: maxAgeSeconds,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    }
  );
}

/**
 * استخراج جلسة المستخدم الحالية والتحقق الصارم من توقيعها الرقمي
 */
export async function getVerifiedUserSession(): Promise<UserSessionPayload | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);

  if (!sessionCookie?.value) {
    return null;
  }

  try {
    const payload = JSON.parse(sessionCookie.value) as UserSessionPayload;
    if (!verifySessionPayload(payload)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * فحص الصلاحية الإدارية: منع أي طالب أو زائر غير مسجل كـ Admin من تنفيذ إجراءات الإدارة
 */
export async function assertAdmin(): Promise<UserSessionPayload> {
  const session = await getVerifiedUserSession();

  if (!session || session.role !== 'admin') {
    throw new Error('غير مصرح لك بتنفيذ هذه العملية. يتطلب صلاحيات المشرف الأكاديمي.');
  }

  return session;
}
