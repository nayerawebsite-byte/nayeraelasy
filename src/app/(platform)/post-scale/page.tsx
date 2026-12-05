import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getStudentProgressAction } from '@/lib/actions/student.actions';
import { getExamQuestionsAction } from '@/lib/actions/exam.actions';
import { getSpatialScaleSections, SPATIAL_SCALE_TOTAL_ITEMS } from '@/lib/spatial-scale';
import { SpatialScaleRunner } from '@/components/exam/spatial-scale-runner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Award, Lock, TrendingUp } from 'lucide-react';

export default async function PostScalePage() {
  const [progress, postQuestions] = await Promise.all([
    getStudentProgressAction(),
    getExamQuestionsAction('post_test'),
  ]);

  if (!progress.isLoggedIn) {
    redirect('/login');
  }

  if (!progress.isProfileCompleted && progress.role !== 'admin') {
    redirect('/complete-profile');
  }

  if (!progress.isAllModulesCompleted && progress.role !== 'admin') {
    redirect('/modules');
  }

  // يجب إتمام الاختبار البعدي أولاً قبل المقياس البعدي
  if (!progress.postTestCompleted && progress.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 text-center">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-9 h-9" />
          </div>
          <Badge variant="warning" className="px-3 py-1 text-xs">
            المقياس البعدي مغلق حالياً
          </Badge>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            يرجى أداء الاختبار البعدي أولاً
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            أتمم أولاً اختبار مهارات إنتاج المتاحف الافتراضية البعدي، ثم سينتقل بك النظام مباشرة إلى المقياس البعدي للذكاء البصري المكاني.
          </p>
          <div className="pt-3">
            <Link href="/post-test">
              <Button size="lg" className="gap-2 bg-asu-navy hover:bg-asu-navy-light text-white font-bold">
                <span>الانتقال للاختبار البعدي</span>
                <ArrowLeft className="w-4 h-4 mr-1" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const examTotal = postQuestions.length || 80;

  if (progress.postScaleCompleted && progress.role !== 'admin') {
    const examDiff = (progress.postScore ?? 0) - (progress.preScore ?? 0);
    const scaleDiff = (progress.postScaleScore ?? 0) - (progress.preScaleScore ?? 0);

    return (
      <div className="max-w-3xl mx-auto py-10 px-4 text-center">
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-asu-gold/40 shadow-2xl space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-asu-gold/15 text-asu-gold-dark flex items-center justify-center mx-auto shadow-inner border border-asu-gold/30">
            <Award className="w-10 h-10 text-asu-gold" />
          </div>

          <div>
            <Badge variant="gold" className="px-3 py-1 text-xs mb-2">
              إتمام البرنامج التعليمي والقياس البعدي بنجاح
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-black text-asu-navy">
              تهانينا يا {progress.fullName || 'طالبنا العزيز'}!
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              جامعة طنطا • كلية التربية النوعية • تنمية مهارات إنتاج المتاحف الافتراضية والذكاء البصري المكاني
            </p>
          </div>

          {/* نتائج الاختبار التحصيلي + مقياس الذكاء البصري المكاني */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-right">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-black text-asu-navy">اختبار مهارات إنتاج المتاحف الافتراضية</p>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">القبلي:</span>
                <span className="font-mono font-bold text-slate-700">{progress.preScore ?? '-'} / {examTotal}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">البعدي:</span>
                <span className="font-mono font-black text-emerald-700">{progress.postScore ?? '-'} / {examTotal}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
                <span className="font-bold text-asu-gold-dark flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  النمو:
                </span>
                <span className="font-mono font-black text-asu-navy">
                  {examDiff >= 0 ? `+${examDiff}` : examDiff}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-black text-asu-navy">مقياس الذكاء البصري المكاني</p>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">القبلي:</span>
                <span className="font-mono font-bold text-slate-700">{progress.preScaleScore ?? '-'} / {SPATIAL_SCALE_TOTAL_ITEMS}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">البعدي:</span>
                <span className="font-mono font-black text-emerald-700">{progress.postScaleScore ?? '-'} / {SPATIAL_SCALE_TOTAL_ITEMS}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
                <span className="font-bold text-asu-gold-dark flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  النمو:
                </span>
                <span className="font-mono font-black text-asu-navy">
                  {scaleDiff >= 0 ? `+${scaleDiff}` : scaleDiff}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto gap-2 bg-asu-navy hover:bg-asu-navy-light text-white font-bold">
                <span>العودة للصفحة الرئيسية</span>
                <ArrowLeft className="w-4 h-4 mr-1" />
              </Button>
            </Link>
            <Link href="/modules" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto border-slate-200 text-slate-700">
                مراجعة الوحدات التعليمية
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
        scaleType="post_scale"
        scaleTitle="المقياس البعدي للذكاء البصري المكاني"
        sections={sections}
        onCompleteRedirectUrl="/"
      />
    </div>
  );
}
