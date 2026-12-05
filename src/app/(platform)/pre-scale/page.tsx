import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStudentProgressAction } from '@/lib/actions/student.actions';
import { getSpatialScaleSections } from '@/lib/spatial-scale';
import { SpatialScaleRunner } from '@/components/exam/spatial-scale-runner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';

export default async function PreScalePage() {
  const progress = await getStudentProgressAction();

  if (!progress.isLoggedIn) {
    redirect('/login');
  }

  if (!progress.isProfileCompleted && progress.role !== 'admin') {
    redirect('/complete-profile');
  }

  // يجب إتمام الاختبار القبلي أولاً قبل أداء المقياس القبلي
  if (!progress.preTestCompleted && progress.role !== 'admin') {
    redirect('/pre-test');
  }

  // منع إعادة المقياس القبلي بعد تسليمه
  if (progress.preScaleCompleted && progress.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto py-10 px-4 text-center">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-emerald-200 shadow-xl space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <Badge variant="success" className="px-3 py-1 text-xs">
            تم تسليم المقياس القبلي بنجاح
          </Badge>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            أحسنت يا {progress.fullName || 'طالبنا العزيز'}، تم تسليم المقياس القبلي بنجاح!
          </h1>

          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
            تم تسجيل إجاباتك في مقياس الذكاء البصري المكاني بنجاح (ولا يمكن إعادة أداء المقياس القبلي). يمكنك الآن بدء دراسة الموديولات التعليمية الأربعة.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/modules" className="w-full sm:w-auto">
              <Button
                size="lg"
                className="w-full sm:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                <span>الانتقال لدراسة الموديولات</span>
                <ArrowLeft className="w-4 h-4 mr-1" />
              </Button>
            </Link>
            <Link href="/" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto border-slate-200 text-slate-700">
                العودة للرئيسية
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sections = getSpatialScaleSections();

  return (
    <div className="py-4">
      <SpatialScaleRunner
        scaleType="pre_scale"
        scaleTitle="المقياس القبلي للذكاء البصري المكاني"
        sections={sections}
        onCompleteRedirectUrl="/modules"
      />
    </div>
  );
}
