import { createClient as createSupabaseJsClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

function getCleanSupabaseUrl(): string {
  let url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  url = url.replace(/\/rest\/v1\/?$/, '');
  url = url.replace(/\/+$/, '');
  return url;
}

function getServerApiKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
}

let cachedServiceClient: SupabaseClient | null = null;
let cachedServiceUrl = '';
let cachedServiceKey = '';

/**
 * عميل سوبابيز خفيف خاص بالخادم فقط (بدون قراءة كوكيز):
 * - آمن للاستخدام داخل unstable_cache
 * - يعيد استخدام نفس العميل لتقليل الحمل في الدوال السحابية
 * - لا يُطلق أي طلبات مصادقة إضافية (persistSession: false)
 */
export function createServiceClient(): SupabaseClient {
  const cleanUrl = getCleanSupabaseUrl();
  const apiKey = getServerApiKey();

  if (cachedServiceClient && cachedServiceUrl === cleanUrl && cachedServiceKey === apiKey) {
    return cachedServiceClient;
  }

  cachedServiceUrl = cleanUrl;
  cachedServiceKey = apiKey;
  cachedServiceClient = createSupabaseJsClient(cleanUrl, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cachedServiceClient;
}

export async function createClient() {
  const cookieStore = await cookies();
  const cleanUrl = getCleanSupabaseUrl();
  const apiKey = getServerApiKey();

  return createServerClient(cleanUrl, apiKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Component context
        }
      },
    },
  });
}
