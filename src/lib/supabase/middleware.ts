import { NextResponse, type NextRequest } from 'next/server';

/**
 * المنصة تعتمد على نظام الجلسات الموقّعة رقمياً (HMAC-SHA256) بالكامل،
 * لذا تم إلغاء استدعاء supabase.auth.getUser() غير المستخدم لمنع استنزاف الطلبات وإضافة زمن انتظار على كل صفحة.
 */
export async function updateSession(request: NextRequest) {
  return NextResponse.next({ request });
}
