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

const AES_GCM_PREFIX = 'aes256gcm$';

function getAdminVaultKey(): Buffer | null {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    (process.env.NODE_ENV !== 'production' ? 'local-dev-only-admin-vault-key' : '');
  if (!secret) return null;
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * تشفير كلمة مرور حساب إداري بتشفير AES-256-GCM للعرض الحصري للمشرف الأكاديمي العام فقط
 */
export function encryptAdminSecret(plain: string): string | null {
  const key = getAdminVaultKey();
  if (!key || !plain) return null;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${AES_GCM_PREFIX}${iv.toString('hex')}$${tag.toString('hex')}$${encrypted.toString('hex')}`;
  } catch {
    return null;
  }
}

/**
 * فك تشفير كلمة مرور حساب إداري للعرض داخل لوحة المشرف الأكاديمي العام فقط
 */
export function decryptAdminSecret(stored: string | null | undefined): string | null {
  if (!stored || !stored.startsWith(AES_GCM_PREFIX)) return null;
  const key = getAdminVaultKey();
  if (!key) return null;
  const parts = stored.split('$');
  if (parts.length !== 4) return null;
  const [, ivHex, tagHex, cipherHex] = parts;
  if (!ivHex || !tagHex || !cipherHex) return null;

  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
