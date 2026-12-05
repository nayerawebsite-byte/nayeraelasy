import type {
  ExperimentalGroup,
  GamificationType,
  PersonalityType,
  StudentAccount,
} from '@/lib/types/database';

export interface GroupMeta {
  group: ExperimentalGroup;
  groupCode: 1 | 2 | 3 | 4;
  gamificationType: GamificationType;
  gamificationCode: 1 | 2;
  personalityType: PersonalityType;
  personalityCode: 1 | 2;
  groupLabel: string;
  gamificationLabel: string;
  personalityLabel: string;
  shortAdminLabel: string;
}

export const EXPERIMENTAL_GROUPS: Record<ExperimentalGroup, GroupMeta> = {
  G1: {
    group: 'G1',
    groupCode: 1,
    gamificationType: 'progress_bar',
    gamificationCode: 1,
    personalityType: 'extrovert',
    personalityCode: 1,
    groupLabel: 'المجموعة الأولى (G1)',
    gamificationLabel: 'أشرطة التقدم',
    personalityLabel: 'انبساطي',
    shortAdminLabel: 'G1 • شريط التقدم + انبساطي',
  },
  G2: {
    group: 'G2',
    groupCode: 2,
    gamificationType: 'progress_bar',
    gamificationCode: 1,
    personalityType: 'introvert',
    personalityCode: 2,
    groupLabel: 'المجموعة الثانية (G2)',
    gamificationLabel: 'أشرطة التقدم',
    personalityLabel: 'انطوائي',
    shortAdminLabel: 'G2 • شريط التقدم + انطوائي',
  },
  G3: {
    group: 'G3',
    groupCode: 3,
    gamificationType: 'leaderboard',
    gamificationCode: 2,
    personalityType: 'extrovert',
    personalityCode: 1,
    groupLabel: 'المجموعة الثالثة (G3)',
    gamificationLabel: 'لوحة الصدارة التراكمية',
    personalityLabel: 'انبساطي',
    shortAdminLabel: 'G3 • لوحة الصدارة + انبساطي',
  },
  G4: {
    group: 'G4',
    groupCode: 4,
    gamificationType: 'leaderboard',
    gamificationCode: 2,
    personalityType: 'introvert',
    personalityCode: 2,
    groupLabel: 'المجموعة الرابعة (G4)',
    gamificationLabel: 'لوحة الصدارة التراكمية',
    personalityLabel: 'انطوائي',
    shortAdminLabel: 'G4 • لوحة الصدارة + انطوائي',
  },
};

export function getGroupMeta(group?: ExperimentalGroup | null): GroupMeta {
  if (group && EXPERIMENTAL_GROUPS[group]) {
    return EXPERIMENTAL_GROUPS[group];
  }
  return EXPERIMENTAL_GROUPS.G1;
}

export function resolveStudentGroup(student?: Partial<StudentAccount> | null): ExperimentalGroup {
  if (student?.experimentalGroup && EXPERIMENTAL_GROUPS[student.experimentalGroup]) {
    return student.experimentalGroup;
  }
  const gType = student?.gamificationType;
  const pType = student?.personalityType;
  if (gType === 'leaderboard' && pType === 'introvert') return 'G4';
  if (gType === 'leaderboard') return 'G3';
  if (pType === 'introvert') return 'G2';
  return 'G1';
}

export function resolveStudentGamificationType(
  student?: Partial<StudentAccount> | null
): GamificationType {
  if (student?.gamificationType === 'progress_bar' || student?.gamificationType === 'leaderboard') {
    return student.gamificationType;
  }
  return getGroupMeta(resolveStudentGroup(student)).gamificationType;
}

export interface ProgressStageItem {
  id: string;
  order: number;
  label: string;
  weight: number;
  completed: boolean;
  isCurrent: boolean;
}

export interface StudentProgressBarData {
  percentage: number;
  completedCount: number;
  totalStages: number;
  currentStageLabel: string;
  motivationalMessage: string;
  stages: ProgressStageItem[];
}

const PROGRESS_STAGE_DEFINITIONS = [
  { id: 'pre_test', label: 'الاختبار والمقياس القبلي' },
  { id: 'module-1-study', label: 'الموديول الأول' },
  { id: 'module-1-activity', label: 'أنشطة الموديول الأول' },
  { id: 'module-2-study', label: 'الموديول الثاني' },
  { id: 'module-2-activity', label: 'أنشطة الموديول الثاني' },
  { id: 'module-3-study', label: 'الموديول الثالث' },
  { id: 'module-3-activity', label: 'أنشطة الموديول الثالث' },
  { id: 'module-4-study', label: 'الموديول الرابع' },
  { id: 'module-4-activity', label: 'أنشطة الموديول الرابع' },
  { id: 'post_test', label: 'الاختبار والمقياس البعدي' },
] as const;

export function getProgressMotivationalMessage(percentage: number): string {
  if (percentage >= 100) {
    return 'تهانينا! لقد استكملت جميع مراحل البرنامج التعليمي بنجاح.';
  }
  if (percentage >= 75) {
    return 'استمر، لقد اقتربت من تحقيق هدفك وإتمام البرنامج التعليمي!';
  }
  if (percentage === 50) {
    return 'رائع! لقد وصلت إلى منتصف البرنامج التعليمي.';
  }
  if (percentage >= 25) {
    return 'تقدم رائع! لقد تجاوزت ربع البرنامج التعليمي بنجاح.';
  }
  if (percentage > 0) {
    return `أحسنت! لقد أنجزت ${percentage}% من البرنامج التعليمي.`;
  }
  return 'ابدأ رحلتك الآن بأداء الاختبار القبلي لتسجيل أول 10% في شريط تقدمك.';
}

export function computeStudentProgressBar(
  student: Partial<StudentAccount> | null | undefined
): StudentProgressBarData {
  const completedSlides = new Set(student?.completedSlidesModules || []);
  const submissions = student?.activitySubmissions || {};
  const completedModules = parseInt((student?.moduleProgress || '0/4').split('/')[0] || '0', 10) || 0;

  const hasActivity = (modId: string) => Boolean(submissions[modId]);

  const rawCompletion: Record<string, boolean> = {
    pre_test:
      student?.preScore !== null &&
      student?.preScore !== undefined &&
      student?.preScaleScore !== null &&
      student?.preScaleScore !== undefined,
    'module-1-study': completedSlides.has('module-1') || hasActivity('module-1') || completedModules >= 1,
    'module-1-activity': hasActivity('module-1') || completedModules >= 1,
    'module-2-study': completedSlides.has('module-2') || hasActivity('module-2') || completedModules >= 2,
    'module-2-activity': hasActivity('module-2') || completedModules >= 2,
    'module-3-study': completedSlides.has('module-3') || hasActivity('module-3') || completedModules >= 3,
    'module-3-activity': hasActivity('module-3') || completedModules >= 3,
    'module-4-study': completedSlides.has('module-4') || hasActivity('module-4') || completedModules >= 4,
    'module-4-activity': hasActivity('module-4') || completedModules >= 4,
    post_test:
      student?.postScore !== null &&
      student?.postScore !== undefined &&
      student?.postScaleScore !== null &&
      student?.postScaleScore !== undefined,
  };

  let foundFirstIncomplete = false;
  const stages: ProgressStageItem[] = PROGRESS_STAGE_DEFINITIONS.map((def, idx) => {
    const completed = Boolean(rawCompletion[def.id]);
    let isCurrent = false;
    if (!completed && !foundFirstIncomplete) {
      isCurrent = true;
      foundFirstIncomplete = true;
    }
    return {
      id: def.id,
      order: idx + 1,
      label: def.label,
      weight: 10,
      completed,
      isCurrent,
    };
  });

  const completedCount = stages.filter((s) => s.completed).length;
  const percentage = Math.min(100, Math.round((completedCount / stages.length) * 100));
  const currentStage = stages.find((s) => s.isCurrent);
  const currentStageLabel = currentStage
    ? currentStage.label
    : percentage >= 100
    ? 'تم إتمام البرنامج التعليمي بالكامل'
    : 'الاختبار القبلي';

  return {
    percentage,
    completedCount,
    totalStages: stages.length,
    currentStageLabel,
    motivationalMessage: getProgressMotivationalMessage(percentage),
    stages,
  };
}

export const MODULE_IDS_ORDER = ['module-1', 'module-2', 'module-3', 'module-4'] as const;

export function calculateStudentActivityPoints(
  student: Partial<StudentAccount> | null | undefined
): number {
  const submissions = student?.activitySubmissions;
  if (!submissions) return 0;

  let sum = 0;
  for (const modId of MODULE_IDS_ORDER) {
    const sub = submissions[modId];
    if (sub && typeof sub.score === 'number' && !Number.isNaN(sub.score)) {
      const clamped = Math.min(100, Math.max(0, Math.round(sub.score)));
      sum += clamped;
    }
  }
  return Math.min(400, sum);
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  displayName: string;
  username: string;
  points: number;
  isCurrentUser: boolean;
}

export interface LeaderboardSummary {
  points: number;
  rank: number | null;
  isInTop10: boolean;
  pointsToNextRank: number | null;
  rankedCount: number;
}

export interface StudentLeaderboardData {
  entries: LeaderboardEntry[];
  mySummary: LeaderboardSummary;
  motivationalMessage: string;
}

export function getLeaderboardMotivationalMessage(summary: LeaderboardSummary): string {
  if (summary.points <= 0) {
    return 'أرسل أنشطة الموديولات ليتم تقييمها وإضافة نقاطك إلى لوحة الصدارة التراكمية.';
  }
  if (summary.rank === 1) {
    return 'تهانينا! أنت في صدارة الترتيب التراكمي حالياً، استمر في الحفاظ على تفوقك.';
  }
  if (summary.rank !== null && summary.rank <= 3) {
    return 'تهانينا! لقد حققت أحد المراكز الثلاثة الأولى في لوحة الصدارة التراكمية.';
  }
  if (summary.isInTop10) {
    return 'رائع! أنت ضمن قائمة العشرة الأوائل، استمر في تحسين أدائك للوصول إلى مركز متقدم.';
  }
  return 'أحسنت! لقد اكتسبت نقاطاً جديدة، استمر في أداء الأنشطة للتقدم نحو قائمة العشرة الأوائل.';
}

export interface LeaderboardCandidate {
  id: string;
  username: string;
  fullName: string;
  points: number;
}

export function computeGroupLeaderboardFromCandidates(
  candidates: LeaderboardCandidate[],
  currentStudentId?: string | null,
  currentStudentPoints = 0
): StudentLeaderboardData {
  const cleanCurrentId = currentStudentId?.trim().toLowerCase() || null;

  const sorted = candidates
    .filter((item) => item.points > 0)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return a.username.localeCompare(b.username);
    });

  // حساب الرتب في زمن خطي O(N) بدلاً من O(N^2) مع الحفاظ على تعادل المراكز (Standard Competition Ranking)
  const rankedAll: LeaderboardEntry[] = [];
  let currentRank = 1;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (i > 0 && item.points < sorted[i - 1].points) {
      currentRank = i + 1;
    }
    const isMe =
      !!cleanCurrentId &&
      (item.id.toLowerCase() === cleanCurrentId ||
        item.username.toLowerCase() === cleanCurrentId);

    rankedAll.push({
      rank: currentRank,
      studentId: item.id,
      displayName: item.fullName?.trim() || item.username,
      username: item.username,
      points: item.points,
      isCurrentUser: isMe,
    });
  }

  const entries = rankedAll.slice(0, 10);
  const myRanked = rankedAll.find((e) => e.isCurrentUser) || null;
  const myPoints = myRanked ? myRanked.points : currentStudentPoints;
  const myRank = myRanked ? myRanked.rank : null;
  const isInTop10 = entries.some((e) => e.isCurrentUser);

  let pointsToNextRank: number | null = null;
  for (let i = rankedAll.length - 1; i >= 0; i--) {
    if (rankedAll[i].points > myPoints) {
      pointsToNextRank = rankedAll[i].points - myPoints;
      break;
    }
  }

  const mySummary: LeaderboardSummary = {
    points: myPoints,
    rank: myRank,
    isInTop10,
    pointsToNextRank,
    rankedCount: rankedAll.length,
  };

  return {
    entries,
    mySummary,
    motivationalMessage: getLeaderboardMotivationalMessage(mySummary),
  };
}

export function computeGroupLeaderboard(
  allStudents: StudentAccount[],
  group: 'G3' | 'G4',
  currentStudentId?: string | null
): StudentLeaderboardData {
  const cleanCurrentId = currentStudentId?.trim().toLowerCase() || null;

  const groupStudents = allStudents.filter(
    (s) => resolveStudentGroup(s) === group && !s.isBanned
  );

  const candidates: LeaderboardCandidate[] = groupStudents.map((s) => ({
    id: s.id,
    username: s.username,
    fullName: s.fullName || '',
    points: calculateStudentActivityPoints(s),
  }));

  const currentStudentRecord = cleanCurrentId
    ? groupStudents.find(
        (s) =>
          s.id.toLowerCase() === cleanCurrentId ||
          s.username.toLowerCase() === cleanCurrentId
      )
    : undefined;

  const myPoints = currentStudentRecord ? calculateStudentActivityPoints(currentStudentRecord) : 0;
  return computeGroupLeaderboardFromCandidates(candidates, currentStudentId, myPoints);
}

export type StudentGamificationState =
  | {
      type: 'progress_bar';
      progressBar: StudentProgressBarData;
    }
  | {
      type: 'leaderboard';
      leaderboard: StudentLeaderboardData;
    };
