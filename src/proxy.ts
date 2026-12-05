import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionCookieValue } from '@/lib/auth/session';

// قائمة المسارات المحمية التي تتطلب تسجيل دخول موثق
const PROTECTED_STUDENT_PREFIXES = ['/pre-test', '/pre-scale', '/modules', '/post-test', '/post-scale'];
const ADMIN_PREFIX = '/admin';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const rawCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verifiedSession = rawCookie ? await verifySessionCookieValue(rawCookie) : null;

  // في حال وجود كوكيز تالفة أو مزورة أو منتهية الصلاحية نمسحها فوراً
  const attachInvalidCookieCleanup = (res: NextResponse) => {
    if (rawCookie && !verifiedSession) {
      res.cookies.delete(SESSION_COOKIE_NAME);
    }
    return res;
  };

  if (verifiedSession) {
    // حظر الدخول إذا كان الحساب محظوراً
    if (verifiedSession.is_banned) {
      const response = NextResponse.redirect(new URL('/login', request.url));
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }

    // توجيه الأدمن بعيداً عن شاشة استكمال بيانات الطلاب
    if (verifiedSession.role === 'admin' && pathname === '/complete-profile') {
      return NextResponse.redirect(new URL('/admin/dashboard', request.url));
    }

    // إلزام الطالب بإكمال الملف الشخصي إذا لم يكن مكتملاً
    if (verifiedSession.role === 'student' && verifiedSession.is_profile_completed === false) {
      if (pathname !== '/complete-profile' && pathname !== '/login') {
        return NextResponse.redirect(new URL('/complete-profile', request.url));
      }
    }

    // منع الدخول لصفحة إكمال الملف إذا كان مكتمل بالفعل
    if (verifiedSession.role === 'student' && verifiedSession.is_profile_completed === true) {
      if (pathname === '/complete-profile') {
        return NextResponse.redirect(new URL('/', request.url));
      }
    }
  } else {
    // إذا لم يكن مسجل دخول وحاول فتح صفحة استكمال البيانات
    if (pathname === '/complete-profile') {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return attachInvalidCookieCleanup(NextResponse.redirect(loginUrl));
    }
  }

  // فحص حماية مسار الأدمن /admin
  if (pathname.startsWith(ADMIN_PREFIX)) {
    const isAdmin = verifiedSession?.role === 'admin';
    if (!isAdmin) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return attachInvalidCookieCleanup(NextResponse.redirect(loginUrl));
    }
  }

  // فحص حماية مسارات الامتحانات والموديولات
  const isProtectedPath = PROTECTED_STUDENT_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isProtectedPath && !verifiedSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return attachInvalidCookieCleanup(NextResponse.redirect(loginUrl));
  }

  return attachInvalidCookieCleanup(NextResponse.next({ request }));
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for static files & assets
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
