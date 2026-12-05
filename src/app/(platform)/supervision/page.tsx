import { FACULTY_LOGO_URL, UNIVERSITY_LOGO_URL } from '@/lib/constants/branding';
import { Award, BookOpen, GraduationCap, Sparkles, UserCheck } from 'lucide-react';

export const metadata = {
  title: 'الإعداد والإشراف | منصة تنمية مهارات إنتاج المتاحف الافتراضية • جامعة طنطا',
  description: 'فريق الإعداد والإشراف العلمي - كلية التربية النوعية جامعة طنطا - قسم تكنولوجيا التعليم',
};

interface Supervisor {
  name: string;
  role: string;
  affiliation: string;
}

const PRIMARY_SUPERVISORS: Supervisor[] = [
  {
    name: 'أ.د/ حسناء عبد العاطي إسماعيل الطياخ',
    role: 'أستاذ ورئيس قسم تكنولوجيا التعليم',
    affiliation: 'كلية التربية النوعية - جامعة طنطا',
  },
  {
    name: 'أ.م.د/ سناء عبد الحميد نوفل',
    role: 'أستاذ تكنولوجيا التعليم المساعد',
    affiliation: 'كلية التربية النوعية - جامعة طنطا',
  },
];

const CO_SUPERVISOR: Supervisor = {
  name: 'د. أميرة إبراهيم عبد الغني',
  role: 'مدرس تكنولوجيا التعليم',
  affiliation: 'كلية التربية النوعية - جامعة طنطا',
};

function SupervisorCard({ supervisor }: { supervisor: Supervisor }) {
  return (
    <div className="rounded-2xl bg-white border border-asu-gold/45 shadow-sm hover:shadow-md hover:border-asu-gold transition-all p-4 sm:p-5 text-center space-y-1.5 relative overflow-hidden">
      <div className="h-1 w-16 mx-auto rounded-full bg-gradient-to-r from-asu-navy via-asu-gold to-asu-navy mb-2" />
      <p className="text-sm sm:text-base font-black text-rose-700 leading-snug">
        {supervisor.name}
      </p>
      <p className="text-xs sm:text-sm font-bold text-slate-800">
        {supervisor.role}
      </p>
      <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
        {supervisor.affiliation}
      </p>
    </div>
  );
}

export default function SupervisionPage() {
  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8 px-1 sm:px-4 text-right">
      {/* الإطار الأكاديمي الملكي الفاخر */}
      <div className="relative rounded-3xl p-3 sm:p-5 md:p-6 bg-gradient-to-br from-asu-navy-dark via-asu-navy to-[#0f183e] shadow-[0_25px_65px_rgba(16,26,68,0.45)] border-2 border-asu-gold/80">
        {/* هالات الإضاءة الذهبية */}
        <div className="absolute -top-16 -right-16 w-72 h-72 bg-asu-gold/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-72 h-72 bg-asu-gold/20 rounded-full blur-3xl pointer-events-none" />

        {/* الإطار الذهبي الداخلي */}
        <div className="relative rounded-2xl p-2 sm:p-3.5 border border-asu-gold/50 bg-white/5 backdrop-blur-xs">
          {/* زخارف الأركان الأربعة */}
          <div className="absolute top-2 right-2 w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-r-2 border-asu-gold rounded-tr-xl pointer-events-none" />
          <div className="absolute top-2 left-2 w-7 h-7 sm:w-9 sm:h-9 border-t-2 border-l-2 border-asu-gold rounded-tl-xl pointer-events-none" />
          <div className="absolute bottom-2 right-2 w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-r-2 border-asu-gold rounded-br-xl pointer-events-none" />
          <div className="absolute bottom-2 left-2 w-7 h-7 sm:w-9 sm:h-9 border-b-2 border-l-2 border-asu-gold rounded-bl-xl pointer-events-none" />

          {/* بطاقة الغلاف الأكاديمي الرسمية */}
          <div className="relative rounded-xl bg-gradient-to-b from-white via-[#fcfcfd] to-slate-50/90 border-2 border-asu-gold/35 shadow-2xl p-5 sm:p-8 md:p-12 space-y-8 sm:space-y-10">
            {/* 1. ترويسة الجامعة والكلية والقسم والشعار */}
            <div className="flex flex-col-reverse sm:flex-row items-center sm:items-start justify-between gap-4 border-b border-slate-200/80 pb-6">
              <div className="text-center sm:text-right space-y-1">
                <p className="text-base sm:text-xl font-black text-asu-navy">جامعة طنطا</p>
                <p className="text-sm sm:text-base font-extrabold text-slate-700">كلية التربية النوعية</p>
                <p className="text-xs sm:text-sm font-bold text-asu-gold-dark flex items-center justify-center sm:justify-start gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-asu-gold" />
                  <span>قسم تكنولوجيا التعليم</span>
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white border border-asu-gold/40 p-2 shadow-md flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={UNIVERSITY_LOGO_URL}
                    alt="شعار جامعة طنطا"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white border border-asu-gold/40 p-2 shadow-md flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={FACULTY_LOGO_URL}
                    alt="شعار كلية التربية النوعية - جامعة طنطا"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            </div>

            {/* 2. عنوان البحث / الرسالة */}
            <div className="rounded-2xl bg-gradient-to-br from-asu-navy-50/60 via-white to-asu-gold-50/40 border border-asu-navy/15 p-5 sm:p-7 md:p-8 text-center shadow-2xs space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-asu-navy/5 border border-asu-navy/15 text-[11px] font-extrabold text-asu-navy">
                <BookOpen className="w-3.5 h-3.5 text-asu-gold-dark" />
                <span>عنوان الدراسة العلمية</span>
              </div>

              <h1 className="text-base sm:text-xl md:text-2xl font-black text-asu-navy leading-loose max-w-3xl mx-auto">
                التفاعل بين نمط محفزات الألعاب الرقمية
                {' '}<span className="text-asu-gold-dark">&laquo;التحديات الشخصية / المقارنات الاجتماعية&raquo;</span>{' '}
                ونمط الشخصية{' '}<span className="text-asu-gold-dark">&laquo;انبساطي / انطوائي&raquo;</span>{' '}
                وأثره على تنمية مهارات إنتاج المتاحف الافتراضية والذكاء البصري المكاني لدى طلاب تكنولوجيا التعليم
              </h1>
            </div>

            {/* 3. بيان الدرجة العلمية */}
            <div className="text-center space-y-1.5">
              <p className="text-xs sm:text-sm md:text-base font-bold text-slate-700 leading-relaxed">
                رسالة مقدمة ضمن متطلبات الحصول على درجة الماجستير في التربية النوعية
              </p>
              <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-asu-gold/15 border border-asu-gold/35 text-xs sm:text-sm font-black text-asu-navy">
                <GraduationCap className="w-4 h-4 text-asu-gold-dark" />
                <span>&laquo;تخصص تكنولوجيا التعليم&raquo;</span>
              </div>
            </div>

            {/* 4. إعداد الباحثة */}
            <div className="text-center space-y-2 py-2">
              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-sky-700">
                <UserCheck className="w-4 h-4" />
                <span>إعداد الباحثة</span>
              </div>
              <p className="text-lg sm:text-2xl font-black text-rose-700">
                نيره مصطفى مصطفى العاصى
              </p>
            </div>

            {/* 5. هيئة الإشراف */}
            <div className="space-y-5 pt-2 border-t border-slate-200/80">
              <div className="text-center">
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-asu-navy text-white text-xs sm:text-sm font-black shadow-sm">
                  <Award className="w-4 h-4 text-asu-gold-light" />
                  <span>إشراف</span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PRIMARY_SUPERVISORS.map((sup) => (
                  <SupervisorCard key={sup.name} supervisor={sup} />
                ))}
              </div>

              <div className="max-w-md mx-auto">
                <SupervisorCard supervisor={CO_SUPERVISOR} />
              </div>
            </div>

            {/* 6. السنة الهجرية والميلادية */}
            <div className="pt-4 border-t border-slate-200/70 text-center">
              <span className="inline-block px-5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm font-black text-asu-navy">
                1448هـ - 2026م
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
