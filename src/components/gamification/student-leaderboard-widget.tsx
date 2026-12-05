'use client';

import React, { useEffect, useState } from 'react';
import type { LeaderboardEntry, StudentLeaderboardData } from '@/lib/gamification';
import { Trophy, Sparkles, Medal, X, ArrowUpCircle, Users } from 'lucide-react';

const POINTS_STORAGE_KEY = 'vm_lb_last_points';
const RANK_STORAGE_KEY = 'vm_lb_last_rank';

function RankMedalBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 text-base shadow-2xs"
        title="المركز الأول"
      >
        🥇
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span
        className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 border border-slate-300 text-base shadow-2xs"
        title="المركز الثاني"
      >
        🥈
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span
        className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-orange-100 border border-orange-300 text-base shadow-2xs"
        title="المركز الثالث"
      >
        🥉
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 text-xs font-black font-mono text-slate-700">
      {rank}
    </span>
  );
}

export function StudentLeaderboardCard({
  data,
  compact = false,
}: {
  data: StudentLeaderboardData;
  compact?: boolean;
}) {
  const { entries, mySummary, motivationalMessage } = data;

  return (
    <div className="rounded-2xl sm:rounded-3xl bg-white border border-asu-gold/40 shadow-sm overflow-hidden text-right">
      {/* الترويسة الموحدة للوحة الصدارة التراكمية */}
      <div className="bg-gradient-to-l from-asu-navy-dark via-asu-navy to-[#1d2e72] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-asu-gold/20 border border-asu-gold/40 text-asu-gold-light flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-white">
              لوحة الصدارة التراكمية
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-200">
              ترتيب أعلى 10 متعلمين وفق النقاط التراكمية للأنشطة (الحد الأقصى 400 نقطة)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold">
            <span className="text-slate-300">نقاطك: </span>
            <span className="text-asu-gold-light font-mono font-black">
              {mySummary.points}
            </span>
            <span className="text-slate-300"> / 400</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold">
            <span className="text-slate-300">ترتيبك: </span>
            <span className="text-white font-mono font-black">
              {mySummary.rank !== null ? `#${mySummary.rank}` : 'لم يُسجّل بعد'}
            </span>
          </div>
        </div>
      </div>

      {/* شريط الرسالة التحفيزية وفارق النقاط */}
      <div className="px-4 sm:px-5 py-3 bg-asu-gold-50/70 border-b border-asu-gold/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <span className="font-bold text-asu-navy flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-asu-gold-dark shrink-0" />
          <span>{motivationalMessage}</span>
        </span>
        {mySummary.pointsToNextRank !== null && mySummary.pointsToNextRank > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-900 bg-amber-100/80 border border-amber-300/70 px-2.5 py-0.5 rounded-full shrink-0">
            <ArrowUpCircle className="w-3.5 h-3.5 text-amber-700" />
            <span>
              تحتاج إلى {mySummary.pointsToNextRank} نقطة لمعادلة أقرب مركز أعلى منك
            </span>
          </span>
        )}
      </div>

      {/* جدول العشرة الأوائل أو الحالة الفارغة عند البداية */}
      <div className={compact ? 'p-3 sm:p-4' : 'p-4 sm:p-5'}>
        {entries.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-asu-gold/15 text-asu-gold-dark flex items-center justify-center mx-auto">
              <Medal className="w-6 h-6" />
            </div>
            <p className="text-sm font-black text-asu-navy">
              لوحة الصدارة فارغة حالياً
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              تبدأ المنافسة برصيد صفر نقطة للجميع، وبمجرد تسليمك للأنشطة وتقييمها من المشرف الأكاديمي تبدأ النقاط بالظهور وتحديث المراكز تلقائياً.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500 font-extrabold">
                  <th className="py-2.5 px-3 w-20">المركز</th>
                  <th className="py-2.5 px-3">المتعلم</th>
                  <th className="py-2.5 px-3 text-left">النقاط التراكمية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry: LeaderboardEntry) => (
                  <tr
                    key={entry.studentId}
                    className={`transition-colors ${
                      entry.isCurrentUser
                        ? 'bg-asu-gold/15 font-black text-asu-navy ring-1 ring-inset ring-asu-gold/40'
                        : 'hover:bg-slate-50/80 text-slate-800'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <RankMedalBadge rank={entry.rank} />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold">
                          {entry.displayName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          ({entry.username})
                        </span>
                        {entry.isCurrentUser && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-asu-navy text-asu-gold-light">
                            أنت
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-left">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 font-mono font-black text-asu-navy text-xs sm:text-sm">
                        {entry.points}
                        <span className="text-[10px] font-sans font-bold text-slate-500">نقطة</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function StudentLeaderboardBanner({ data }: { data: StudentLeaderboardData }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const myPoints = data.mySummary.points;
    const myRank = data.mySummary.rank;

    const rawPrevPts = window.sessionStorage.getItem(POINTS_STORAGE_KEY);
    const rawPrevRank = window.sessionStorage.getItem(RANK_STORAGE_KEY);

    if (rawPrevPts === null) {
      window.sessionStorage.setItem(POINTS_STORAGE_KEY, String(myPoints));
      if (myRank !== null) {
        window.sessionStorage.setItem(RANK_STORAGE_KEY, String(myRank));
      }
      return;
    }

    const prevPts = Number(rawPrevPts);
    const prevRank = rawPrevRank !== null ? Number(rawPrevRank) : null;

    const pointsIncreased = !Number.isNaN(prevPts) && myPoints > prevPts;
    const rankImproved =
      myRank !== null && (prevRank === null || (!Number.isNaN(prevRank) && myRank < prevRank));

    if (pointsIncreased || rankImproved) {
      window.sessionStorage.setItem(POINTS_STORAGE_KEY, String(myPoints));
      if (myRank !== null) {
        window.sessionStorage.setItem(RANK_STORAGE_KEY, String(myRank));
      }
      const msg = rankImproved
        ? `رائع! لقد تحسن ترتيبك إلى المركز #${myRank} بإجمالي ${myPoints} نقطة.`
        : `أحسنت! لقد اكتسبت نقاطاً جديدة وأصبح مجموعك التراكمي ${myPoints} نقطة.`;
      const showTimer = setTimeout(() => setToastMessage(msg), 0);
      const hideTimer = setTimeout(() => setToastMessage(null), 6500);
      return () => {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
      };
    }
  }, [data.mySummary.points, data.mySummary.rank]);

  return (
    <div className="mb-5 sm:mb-6 w-full text-right">
      {/* إشعار تحفيزي عند اكتساب نقاط جديدة أو تحسن الترتيب فقط */}
      {toastMessage && (
        <div className="fixed bottom-5 left-5 z-50 max-w-sm bg-asu-navy-dark text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-asu-gold/60 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4">
          <div className="w-8 h-8 rounded-xl bg-asu-gold/20 text-asu-gold-light flex items-center justify-center shrink-0 mt-0.5">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="flex-1 space-y-0.5">
            <p className="text-[11px] font-bold text-asu-gold-light">تحديث لوحة الصدارة التراكمية</p>
            <p className="text-xs sm:text-sm font-extrabold leading-snug">{toastMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-300 hover:text-white p-1 cursor-pointer"
            aria-label="إغلاق الرسالة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* الشريط العلوي الثابت للوحة الصدارة التراكمية */}
      <div className="rounded-2xl sm:rounded-3xl bg-white border border-asu-gold/45 shadow-sm p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-asu-gold/15 border border-asu-gold/40 text-asu-gold-dark flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black text-asu-navy">
                لوحة الصدارة التراكمية
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <Users className="w-3 h-3" />
                <span>أعلى 10 متعلمين</span>
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              {data.mySummary.pointsToNextRank !== null && data.mySummary.pointsToNextRank > 0
                ? `متبقي ${data.mySummary.pointsToNextRank} نقطة لمعادلة المركز الأعلى التالي`
                : data.motivationalMessage}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-extrabold text-asu-navy font-mono">
              {data.mySummary.points} / 400 نقطة
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-asu-navy-50 border border-asu-navy/20 text-xs font-extrabold text-asu-navy">
              {data.mySummary.rank !== null ? `المركز #${data.mySummary.rank}` : 'بانتظار أول تقييم'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-asu-navy hover:bg-asu-navy-light text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-asu-gold-light" />
            <span>عرض لوحة الصدارة</span>
          </button>
        </div>
      </div>

      {/* النافذة المنبثقة لعرض لوحة الصدارة الكاملة */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto relative rounded-3xl shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute top-3 left-3 z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label="إغلاق لوحة الصدارة"
            >
              <X className="w-4 h-4" />
            </button>
            <StudentLeaderboardCard data={data} />
          </div>
        </div>
      )}
    </div>
  );
}
