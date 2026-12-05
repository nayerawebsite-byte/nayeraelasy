import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Navbar } from '@/components/layout/navbar';
import { ASU_LOGO_URL } from '@/lib/constants/branding';
import { getStudentGamificationStateAction } from '@/lib/actions/student.actions';
import { StudentProgressBarBanner } from '@/components/gamification/student-progress-bar-banner';
import { StudentLeaderboardBanner } from '@/components/gamification/student-leaderboard-widget';
import { getCurrentStudentCached, getVerifiedSessionCached } from '@/lib/server/data';
import type { UserProfile } from '@/lib/types/database';

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getVerifiedSessionCached();

  let userProfile: UserProfile | null = session
    ? {
        id: session.id,
        student_id: session.student_id,
        full_name: session.full_name,
        role: session.role,
        phone: session.phone,
        is_banned: session.is_banned,
        is_profile_completed: session.is_profile_completed,
      }
    : null;

  // تحويل إجباري للطالب غير مكتمل البيانات إلى صفحة إكمال البيانات
  if (userProfile?.role === 'student' && userProfile?.is_profile_completed === false) {
    redirect('/complete-profile');
  }

  // التحقق الفوري من حالة الحظر الحية من قاعدة البيانات (يُعاد استخدام نفس الاستعلام في الصفحة بفضل React.cache)
  if (userProfile?.role === 'student') {
    const liveStudent = await getCurrentStudentCached();
    if (liveStudent?.isBanned) {
      redirect('/login');
    }
    if (liveStudent && !liveStudent.isProfileCompleted) {
      redirect('/complete-profile');
    }
    if (liveStudent?.fullName) {
      userProfile = {
        ...userProfile,
        full_name: liveStudent.fullName,
      };
    }
  }

  const gamificationState =
    userProfile?.role === 'student' && userProfile?.is_profile_completed !== false
      ? await getStudentGamificationStateAction()
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50/50 w-full max-w-full overflow-x-hidden">
      <Navbar user={userProfile} />
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-8 max-w-6xl w-full">
        {gamificationState?.type === 'progress_bar' && (
          <StudentProgressBarBanner data={gamificationState.progressBar} />
        )}
        {gamificationState?.type === 'leaderboard' && (
          <StudentLeaderboardBanner data={gamificationState.leaderboard} />
        )}
        {children}
      </main>
      <footer className="border-t border-slate-200/90 bg-white text-slate-600 mt-12 py-8 sm:py-10">
        <div className="container mx-auto px-4 max-w-4xl flex flex-col items-center justify-center text-center space-y-4">
          {/* 1. اللوجو في الأعلى في المنتصف */}
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border border-asu-gold/40 p-1.5 flex items-center justify-center shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ASU_LOGO_URL}
              alt="شعار جامعة طنطا"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain"
            />
          </div>

          {/* 2. اسم الجامعة والكلية */}
          <div className="space-y-0.5">
            <p className="font-black text-asu-navy text-base sm:text-lg">جامعة طنطا</p>
            <p className="text-xs sm:text-sm text-slate-500 font-semibold">
              كلية التربية النوعية • منصة تنمية مهارات إنتاج المتاحف الافتراضية
            </p>
          </div>

          {/* 3. الروابط السريعة في المنتصف (باستخدام Link للتنقل الفوري دون إعادة تحميل كاملة) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 text-xs font-bold text-asu-navy pt-1">
            <Link href="/instructions" className="hover:text-asu-gold transition-colors">التعليمات</Link>
            <span className="text-slate-300">•</span>
            <Link href="/supervision" className="hover:text-asu-gold transition-colors">الإعداد والإشراف</Link>
            <span className="text-slate-300">•</span>
            <Link href="/objectives" className="hover:text-asu-gold transition-colors">الأهداف العامة</Link>
            <span className="text-slate-300">•</span>
            <Link href="/library" className="hover:text-asu-gold transition-colors">المكتبة الإثرائية</Link>
            <span className="text-slate-300">•</span>
            <Link href="/contact" className="hover:text-asu-gold transition-colors">الدعم والتواصل</Link>
          </div>

          {/* 5. حقوق الملكية في المنتصف */}
          <div className="pt-4 border-t border-slate-100 w-full flex flex-col items-center justify-center text-[11px] text-slate-500 gap-1.5 text-center">
            <span className="font-semibold text-slate-600">
              جميع الحقوق محفوظة © {new Date().getFullYear()} - د. نيرة مصطفى العاصي • جامعة طنطا
            </span>
            <div dir="rtl" className="flex flex-wrap items-center justify-center gap-1.5 text-slate-400">
              <span>تم تصميم وتطوير البيئة وفق المعايير الأكاديمية والتربوية والتكنولوجية بواسطة</span>
              <span className="font-extrabold text-asu-navy">
                مؤسسة رؤية للتصميم التعليمي
              </span>
              <a
                href="tel:01006656234"
                dir="ltr"
                className="font-mono font-bold text-slate-500 hover:text-asu-navy transition-colors"
              >
                01006656234
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
