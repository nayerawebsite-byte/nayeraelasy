import crypto from 'crypto';

const SCRYPT_PREFIX = 'scrypt$';
const KEY_LENGTH = 32;

/**
 * التحقق مما إذا كانت كلمة المرور مخزنة بصيغة مشفرة (scrypt)
 */
export function isPasswordHashed(stored: string | null | undefined): boolean {
  return typeof stored === 'string' && stored.startsWith(SCRYPT_PREFIX);
}

/**
 * تشفير كلمة المرور باستخدام scrypt مع ملح عشوائي (Salt)
 */
export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, KEY_LENGTH).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

/**
 * مقارنة ثابتة الزمن للنصوص (لمنع هجمات التوقيت Timing Attacks)
 */
export function safeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * التحقق من تطابق كلمة المرور المدخلة مع المخزنة (يدعم المشفرة والنصية المبدئية قبل أول دخول)
 */
export function verifyPassword(plain: string, stored: string | null | undefined): boolean {
  if (!plain || !stored) return false;

  if (isPasswordHashed(stored)) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, storedHex] = parts;
    if (!salt || !storedHex) return false;

    try {
      const derived = crypto.scryptSync(plain, salt, KEY_LENGTH);
      const expected = Buffer.from(storedHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // التوافق مع الحسابات المبدئية قبل أول دخول وتفعيل كلمة المرور الخاصة
  return safeStringEqual(plain, stored);
}

/**
 * توليد كلمة مرور مبدئية عشوائية آمنة تشفيرياً (crypto.randomInt)
 */
export function generateSecurePassword(length = 6): string {
  const chars = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  let pwd = '';
  for (let i = 0; i < length; i++) {
    pwd += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return pwd;
}
