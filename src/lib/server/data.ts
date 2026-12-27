import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import fs from 'fs/promises';
import path from 'path';
import type {
  ExamType,
  ExperimentalGroup,
  GamificationType,
  ModuleData,
  PersonalityType,
  Question,
  QuestionWithAnswer,
  StudentAccount,
} from '@/lib/types/database';
import { createServiceClient } from '@/lib/supabase/server';
import { isLiveSupabaseConfigured } from '@/lib/supabase/config';
import { getVerifiedUserSession, type UserSessionPayload } from '@/lib/auth/session';
import {
  decryptAdminSecret,
  encryptAdminSecret,
  isPasswordHashed,
} from '@/lib/auth/password';
import {
  calculateStudentActivityPoints,
  getGroupMeta,
  resolveStudentGroup,
} from '@/lib/gamification';
import defaultStudentsData from '@/data/students.json';
import defaultModulesData from '@/data/modules.json';
import defaultExamQuestions from '@/data/exam-questions.json';
import defaultLibraryVideos from '@/data/library-videos.json';

export interface LibraryVideo {
  id: string;
  title: string;
  description: string;
  youtubeUrl: string;
  youtubeId: string;
  category: string;
  duration: string;
  addedAt: string;
}

export interface DbAccountRow {
  id: string;
  username: string;
  password?: string;
  encrypted_password?: string | null;
  full_name?: string | null;
  phone?: string | null;
  role?: string | null;
  experimental_group?: ExperimentalGroup | null;
  gamification_type?: GamificationType | null;
  personality_type?: PersonalityType | null;
  completed_slides_modules?: string[] | null;
  total_points?: number | null;
  is_profile_completed?: boolean | null;
  is_banned?: boolean | null;
  pre_score?: number | null;
  post_score?: number | null;
  pre_scale_score?: number | null;
  post_scale_score?: number | null;
  pre_test_answers?: Record<string, number> | null;
  post_test_answers?: Record<string, number> | null;
  pre_scale_answers?: Record<string, number> | null;
  post_scale_answers?: Record<string, number> | null;
  module_quiz_scores?: StudentAccount['moduleQuizScores'] | null;
  activity_submissions?: StudentAccount['activitySubmissions'] | null;
  module_progress?: string | null;
  status?: StudentAccount['status'] | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface LeaderboardRowLite {
  id: string;
  username: string;
  fullName: string;
  experimentalGroup: ExperimentalGroup;
  totalPoints: number;
  isBanned: boolean;
}

export const CACHE_TAGS = {
  MODULES: 'modules',
  QUESTIONS: 'questions',
  LIBRARY: 'library-videos',
  LEADERBOARD_G3: 'leaderboard-G3',
  LEADERBOARD_G4: 'leaderboard-G4',
} as const;

export const STUDENTS_FILE_PATH = path.join(process.cwd(), 'src', 'data', 'students.json');
export const MODULES_FILE_PATH = path.join(process.cwd(), 'src', 'data', 'modules.json');
export const QUESTIONS_FILE_PATH = path.join(process.cwd(), 'src', 'data', 'exam-questions.json');
export const LIBRARY_FILE_PATH = path.join(process.cwd(), 'src', 'data', 'library-videos.json');

const STUDENT_PROGRESS_COLUMNS = [
  'id',
  'username',
  'full_name',
  'phone',
  'experimental_group',
  'gamification_type',
  'personality_type',
  'completed_slides_modules',
  'total_points',
  'is_profile_completed',
  'is_banned',
  'pre_score',
  'post_score',
  'pre_scale_score',
  'post_scale_score',
  'module_quiz_scores',
  'activity_submissions',
  'module_progress',
  'status',
  'created_at',
  'updated_at',
].join(', ');

const LEADERBOARD_COLUMNS = [
  'id',
  'username',
  'full_name',
  'experimental_group',
  'gamification_type',
  'personality_type',
  'total_points',
  'is_banned',
].join(', ');

const STUDENT_ADMIN_SUMMARY_COLUMNS = [
  'id',
  'username',
  'password',
  'full_name',
  'phone',
  'experimental_group',
  'gamification_type',
  'personality_type',
  'completed_slides_modules',
  'total_points',
  'is_profile_completed',
  'is_banned',
  'pre_score',
  'post_score',
  'pre_scale_score',
  'post_scale_score',
  'module_quiz_scores',
  'activity_submissions',
  'module_progress',
  'status',
  'created_at',
  'updated_at',
].join(', ');

const AUTH_LOOKUP_COLUMNS = [
  'id',
  'username',
  'password',
  'encrypted_password',
  'full_name',
  'phone',
  'role',
  'is_profile_completed',
  'is_banned',
].join(', ');

/**
 * تنظيف والتحقق من أمان الروابط لمنع هجمات javascript: أو data:
 */
export function sanitizeSafeUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

export function mapDbAccountToStudent(
  row: DbAccountRow,
  options?: { maskHashedPassword?: boolean }
): StudentAccount {
  const group = resolveStudentGroup({
    experimentalGroup: row.experimental_group || undefined,
    gamificationType: row.gamification_type || undefined,
    personalityType: row.personality_type || undefined,
  });
  const meta = getGroupMeta(group);

  const rawPassword = row.password || '';
  const safePassword =
    options?.maskHashedPassword && isPasswordHashed(rawPassword) ? '' : rawPassword;

  const mapped: StudentAccount = {
    id: row.id,
    username: row.username,
    password: safePassword,
    fullName: row.full_name || '',
    phone: row.phone || '',
    experimentalGroup: group,
    gamificationType: row.gamification_type || meta.gamificationType,
    personalityType: row.personality_type || meta.personalityType,
    completedSlidesModules: Array.isArray(row.completed_slides_modules)
      ? row.completed_slides_modules
      : [],
    totalPoints:
      row.total_points !== null && row.total_points !== undefined ? Number(row.total_points) : 0,
    isProfileCompleted: !!row.is_profile_completed,
    isBanned: !!row.is_banned,
    preScore: row.pre_score !== null && row.pre_score !== undefined ? Number(row.pre_score) : null,
    postScore:
      row.post_score !== null && row.post_score !== undefined ? Number(row.post_score) : null,
    preScaleScore:
      row.pre_scale_score !== null && row.pre_scale_score !== undefined
        ? Number(row.pre_scale_score)
        : null,
    postScaleScore:
      row.post_scale_score !== null && row.post_scale_score !== undefined
        ? Number(row.post_scale_score)
        : null,
    preTestAnswers: row.pre_test_answers || {},
    postTestAnswers: row.post_test_answers || {},
    preScaleAnswers: row.pre_scale_answers || {},
    postScaleAnswers: row.post_scale_answers || {},
    moduleQuizScores: row.module_quiz_scores || {},
    activitySubmissions: row.activity_submissions || {},
    moduleProgress: row.module_progress || '0/4',
    status: row.status || 'not_started',
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || undefined,
  };

  if (row.activity_submissions) {
    mapped.totalPoints = calculateStudentActivityPoints(mapped);
  }

  return mapped;
}

export function mapStudentToDbAccount(s: StudentAccount): DbAccountRow {
  const group = resolveStudentGroup(s);
  const meta = getGroupMeta(group);
  return {
    id: s.id,
    username: s.username,
    password: s.password,
    full_name: s.fullName,
    phone: s.phone,
    experimental_group: group,
    gamification_type: s.gamificationType || meta.gamificationType,
    personality_type: s.personalityType || meta.personalityType,
    completed_slides_modules: s.completedSlidesModules || [],
    total_points: calculateStudentActivityPoints(s),
    is_profile_completed: s.isProfileCompleted,
    is_banned: s.isBanned,
    pre_score: s.preScore,
    post_score: s.postScore,
    pre_scale_score: s.preScaleScore ?? null,
    post_scale_score: s.postScaleScore ?? null,
    pre_test_answers: s.preTestAnswers || {},
    post_test_answers: s.postTestAnswers || {},
    pre_scale_answers: s.preScaleAnswers || {},
    post_scale_answers: s.postScaleAnswers || {},
    module_quiz_scores: s.moduleQuizScores || {},
    activity_submissions: s.activitySubmissions || {},
    module_progress: s.moduleProgress,
    status: s.status,
    updated_at: new Date().toISOString(),
  };
}

export function normalizeStudentRecord(
  raw: StudentAccount,
  options?: { maskHashedPassword?: boolean }
): StudentAccount {
  const group = resolveStudentGroup(raw);
  const meta = getGroupMeta(group);
  const rawPwd = raw.password || '';
  const normalized: StudentAccount = {
    ...raw,
    password: options?.maskHashedPassword && isPasswordHashed(rawPwd) ? '' : rawPwd,
    experimentalGroup: group,
    gamificationType: raw.gamificationType || meta.gamificationType,
    personalityType: raw.personalityType || meta.personalityType,
    completedSlidesModules: Array.isArray(raw.completedSlidesModules)
      ? raw.completedSlidesModules
      : [],
    moduleProgress: raw.moduleProgress || '0/4',
  };
  normalized.totalPoints = calculateStudentActivityPoints(normalized);
  return normalized;
}

// =============================================================================
// 1. الجلسة والوصول السريع لبيانات الطالب الحالي (مخزّنة مؤقتاً لكل طلب HTTP واحد)
// =============================================================================

export const getVerifiedSessionCached = cache(async (): Promise<UserSessionPayload | null> => {
  return getVerifiedUserSession();
});

async function readLocalStudentsFile(): Promise<StudentAccount[]> {
  const fallback = (defaultStudentsData as unknown as StudentAccount[]).map((s) =>
    normalizeStudentRecord(s)
  );
  try {
    const data = await fs.readFile(STUDENTS_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(data) as StudentAccount[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((s) => normalizeStudentRecord(s));
    }
  } catch {
    // fallback
  }
  return fallback;
}

export async function writeLocalStudentsFile(students: StudentAccount[]): Promise<boolean> {
  // على فيرسيل مع سوبابيز القرص للقراءة فقط، لا نحاول الكتابة محلياً إطلاقاً
  if (isLiveSupabaseConfigured()) return true;
  try {
    await fs.writeFile(STUDENTS_FILE_PATH, JSON.stringify(students, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error saving local students.json:', err);
    return false;
  }
}

async function ensureStudentsSeededInSupabase(): Promise<void> {
  const supabase = createServiceClient();
  const { count, error } = await supabase
    .from('accounts')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'student');

  if (!error && count === 0) {
    const fallback = (defaultStudentsData as unknown as StudentAccount[]).map((s) =>
      normalizeStudentRecord(s)
    );
    if (fallback.length > 0) {
      const rows = fallback.map((s) => ({
        ...mapStudentToDbAccount(s),
        role: 'student',
        created_at: s.createdAt,
      }));
      const { error: seedError } = await supabase
        .from('accounts')
        .upsert(rows, { onConflict: 'id' });
      if (seedError) {
        console.warn('Auto-seed accounts error:', seedError.message);
      }
    }
  }
}

/**
 * استعلام صف واحد فقط لتسجيل الدخول (يمنع المسح الشامل للجدول ويمنع حقن PostgREST)
 */
export async function findAccountForLogin(identifier: string): Promise<DbAccountRow | null> {
  const cleanId = identifier.trim().toLowerCase();
  const numberedAdminMatch = cleanId.match(/^admin0?([1-9]|10)(?:@tu\.edu\.eg)?$/);
  const aliasUsername =
    cleanId === 'student1'
      ? 'user1001'
      : numberedAdminMatch
      ? `admin${numberedAdminMatch[1]}@tu.edu.eg`
      : cleanId;

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('accounts')
      .select(AUTH_LOOKUP_COLUMNS)
      .ilike('username', aliasUsername)
      .maybeSingle();

    if (!error && data) {
      return data as unknown as DbAccountRow;
    }

    // زرع تلقائي مرة واحدة فقط إذا كان جدول الطلاب فارغاً تماماً
    if (!error && !data) {
      await ensureStudentsSeededInSupabase();
      const { data: retryData } = await supabase
        .from('accounts')
        .select(AUTH_LOOKUP_COLUMNS)
        .ilike('username', aliasUsername)
        .maybeSingle();
      if (retryData) {
        return retryData as unknown as DbAccountRow;
      }
    }
    return null;
  }

  const localStudents = await readLocalStudentsFile();
  const matched = localStudents.find(
    (s) => s.username.toLowerCase() === aliasUsername
  );
  if (!matched) return null;
  return {
    id: matched.id,
    username: matched.username,
    password: matched.password,
    full_name: matched.fullName,
    phone: matched.phone,
    role: 'student',
    is_profile_completed: matched.isProfileCompleted,
    is_banned: matched.isBanned,
  };
}

/**
 * جلب صف طالب واحد خفيف (بدون كلمات المرور وخرائط الإجابات الضخمة)
 */
export async function getStudentProgressRowByIdOrUsername(
  id: string | null | undefined,
  username?: string | null
): Promise<StudentAccount | null> {
  const cleanId = id?.trim();
  const cleanUser = username?.trim().toLowerCase();
  if (!cleanId && !cleanUser) return null;

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    if (cleanId) {
      const { data, error } = await supabase
        .from('accounts')
        .select(STUDENT_PROGRESS_COLUMNS)
        .eq('id', cleanId)
        .maybeSingle();

      if (!error && data) {
        return mapDbAccountToStudent(data as unknown as DbAccountRow, {
          maskHashedPassword: true,
        });
      }
    }

    if (cleanUser) {
      const { data, error } = await supabase
        .from('accounts')
        .select(STUDENT_PROGRESS_COLUMNS)
        .ilike('username', cleanUser)
        .maybeSingle();

      if (!error && data) {
        return mapDbAccountToStudent(data as unknown as DbAccountRow, {
          maskHashedPassword: true,
        });
      }
    }

    return null;
  }

  const localStudents = await readLocalStudentsFile();
  const found = localStudents.find(
    (s) =>
      (cleanId && s.id.toLowerCase() === cleanId.toLowerCase()) ||
      (cleanUser && s.username.toLowerCase() === cleanUser)
  );
  return found ? normalizeStudentRecord(found, { maskHashedPassword: true }) : null;
}

/**
 * جلب سجل الطالب الحالي المخزّن مؤقتاً على مستوى الطلب الواحد (React.cache)
 * يشترك فيه layout.tsx و page.tsx فلا يتكرر استعلام قاعدة البيانات أبداً في نفس الصفحة!
 */
export const getCurrentStudentCached = cache(async (): Promise<StudentAccount | null> => {
  const session = await getVerifiedSessionCached();
  if (!session || session.role !== 'student') {
    return null;
  }
  return getStudentProgressRowByIdOrUsername(session.id, session.student_id);
});

/**
 * جلب ملخص قائمة الطلاب للإدارة (بدون خرائط الإجابات الضخمة لتقليل نقل البيانات بنسبة ~80%)
 */
export async function getAllStudentsAdminInternal(): Promise<StudentAccount[]> {
  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('accounts')
      .select(STUDENT_ADMIN_SUMMARY_COLUMNS)
      .eq('role', 'student')
      .order('username', { ascending: true });

    if (!error && data && data.length > 0) {
      return (data as unknown as DbAccountRow[]).map((row) =>
        mapDbAccountToStudent(row, { maskHashedPassword: true })
      );
    }

    if (!error && data && data.length === 0) {
      await ensureStudentsSeededInSupabase();
      const { data: seeded } = await supabase
        .from('accounts')
        .select(STUDENT_ADMIN_SUMMARY_COLUMNS)
        .eq('role', 'student')
        .order('username', { ascending: true });
      if (seeded && seeded.length > 0) {
        return (seeded as unknown as DbAccountRow[]).map((row) =>
          mapDbAccountToStudent(row, { maskHashedPassword: true })
        );
      }
    }
  }

  const local = await readLocalStudentsFile();
  return local.map((s) => {
    const normalized = normalizeStudentRecord(s, { maskHashedPassword: true });
    return {
      ...normalized,
      preTestAnswers: {},
      postTestAnswers: {},
      preScaleAnswers: {},
      postScaleAnswers: {},
    };
  });
}

/**
 * جلب تفاصيل وإجابات طالب واحد كاملة عند الطلب فقط (عند فتح نافذة معاينة إجابات الطالب)
 */
export async function getStudentFullAdminInternal(
  studentId: string
): Promise<StudentAccount | null> {
  const cleanId = studentId.trim();
  if (!cleanId) return null;

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('accounts')
      .select('*')
      .eq('id', cleanId)
      .maybeSingle();

    if (!error && data) {
      return mapDbAccountToStudent(data as unknown as DbAccountRow, {
        maskHashedPassword: true,
      });
    }
    return null;
  }

  const local = await readLocalStudentsFile();
  const found = local.find((s) => s.id.toLowerCase() === cleanId.toLowerCase());
  return found ? normalizeStudentRecord(found, { maskHashedPassword: true }) : null;
}

// =============================================================================
// 2. لوحة الصدارة المخزّنة مؤقتاً لكل مجموعة (G3 / G4) — استعلام خفيف جداً
// =============================================================================

async function fetchGroupLeaderboardRowsFromDb(
  group: 'G3' | 'G4'
): Promise<LeaderboardRowLite[]> {
  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from('accounts')
      .select(LEADERBOARD_COLUMNS)
      .eq('role', 'student')
      .eq('experimental_group', group)
      .eq('is_banned', false)
      .gt('total_points', 0)
      .order('total_points', { ascending: false })
      .order('username', { ascending: true });

    if (!error && data) {
      return (data as unknown as DbAccountRow[]).map((row) => ({
        id: row.id,
        username: row.username,
        fullName: row.full_name || '',
        experimentalGroup: group,
        totalPoints: Number(row.total_points || 0),
        isBanned: false,
      }));
    }
  }

  const local = await readLocalStudentsFile();
  return local
    .filter((s) => resolveStudentGroup(s) === group && !s.isBanned)
    .map((s) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName || '',
      experimentalGroup: group,
      totalPoints: calculateStudentActivityPoints(s),
      isBanned: false,
    }))
    .filter((item) => item.totalPoints > 0)
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      return a.username.localeCompare(b.username);
    });
}

const getCachedLeaderboardG3 = unstable_cache(
  async () => fetchGroupLeaderboardRowsFromDb('G3'),
  ['leaderboard-G3-v1'],
  { revalidate: 60, tags: [CACHE_TAGS.LEADERBOARD_G3] }
);

const getCachedLeaderboardG4 = unstable_cache(
  async () => fetchGroupLeaderboardRowsFromDb('G4'),
  ['leaderboard-G4-v1'],
  { revalidate: 60, tags: [CACHE_TAGS.LEADERBOARD_G4] }
);

export async function getCachedGroupLeaderboardRows(
  group: 'G3' | 'G4'
): Promise<LeaderboardRowLite[]> {
  return group === 'G4' ? getCachedLeaderboardG4() : getCachedLeaderboardG3();
}

// =============================================================================
// 3. الموديولات (Supabase + unstable_cache + Fallback محلي)
// =============================================================================

interface DbModuleRow {
  id: string;
  order: number;
  title: string;
  subtitle?: string | null;
  duration_minutes?: number | null;
  images?: string[] | null;
  slides?: ModuleData['slides'] | null;
  scaffolding?: ModuleData['scaffolding'] | null;
  sections?: ModuleData['sections'] | null;
  activity?: ModuleData['activity'] | null;
  activities?: ModuleData['activities'] | null;
  self_assessment_questions?: ModuleData['selfAssessmentQuestions'] | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export function mapDbModuleToModuleData(row: DbModuleRow): ModuleData {
  return {
    id: row.id,
    order: Number(row.order || 1),
    title: row.title,
    subtitle: row.subtitle || '',
    durationMinutes: Number(row.duration_minutes || 30),
    images: Array.isArray(row.images) ? row.images : [],
    slides: Array.isArray(row.slides) ? row.slides : [],
    scaffolding: row.scaffolding || undefined,
    sections: Array.isArray(row.sections) ? row.sections : [],
    activity: row.activity || {
      id: `act-${row.id}`,
      title: 'نشاط تطبيقي',
      description: '',
      requiresSubmission: true,
    },
    activities: Array.isArray(row.activities) && row.activities.length > 0 ? row.activities : undefined,
    selfAssessmentQuestions:
      Array.isArray(row.self_assessment_questions) && row.self_assessment_questions.length > 0
        ? row.self_assessment_questions
        : undefined,
    createdAt: row.created_at || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

export function mapModuleDataToDbRow(m: ModuleData): DbModuleRow {
  return {
    id: m.id,
    order: m.order,
    title: m.title,
    subtitle: m.subtitle || '',
    duration_minutes: m.durationMinutes || 30,
    images: Array.isArray(m.images) ? m.images : [],
    slides: Array.isArray(m.slides) ? m.slides : [],
    scaffolding: m.scaffolding || null,
    sections: Array.isArray(m.sections) ? m.sections : [],
    activity: m.activity || null,
    activities: Array.isArray(m.activities) ? m.activities : [],
    self_assessment_questions: Array.isArray(m.selfAssessmentQuestions)
      ? m.selfAssessmentQuestions
      : [],
    updated_at: new Date().toISOString(),
  };
}

async function fetchModulesInternal(): Promise<ModuleData[]> {
  const bundled = [...(defaultModulesData as ModuleData[])].sort((a, b) => a.order - b.order);

  if (isLiveSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data, error } = await supabase
        .from('modules')
        .select('*')
        .order('order', { ascending: true });

      if (!error && data && data.length > 0) {
        return (data as unknown as DbModuleRow[]).map(mapDbModuleToModuleData);
      }

      if (!error && data && data.length === 0 && bundled.length > 0) {
        const rows = bundled.map((m) => ({
          ...mapModuleDataToDbRow(m),
          created_at: m.createdAt || new Date().toISOString(),
        }));
        const { error: seedError } = await supabase
          .from('modules')
          .upsert(rows, { onConflict: 'id' });
        if (seedError) {
          console.warn('Auto-seed modules warning:', seedError.message);
        }
        return bundled;
      }
    } catch (err) {
      console.warn('Supabase fetchModules warning, using bundled defaults:', err);
    }
    return bundled;
  }

  try {
    const fileContent = await fs.readFile(MODULES_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(fileContent) as ModuleData[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.sort((a, b) => a.order - b.order);
    }
  } catch {
    // fallback
  }
  return bundled;
}

export const getCachedModules = unstable_cache(
  async () => fetchModulesInternal(),
  ['modules-list-v1'],
  { revalidate: 300, tags: [CACHE_TAGS.MODULES] }
);

// =============================================================================
// 4. بنك الأسئلة (Supabase + unstable_cache + فصل الإجابات عن الطالب)
// =============================================================================

interface DbQuestionRow {
  id: string;
  exam_type: ExamType;
  question_type?: QuestionWithAnswer['question_type'] | null;
  question_text: string;
  options: string[];
  correct_option_index: number;
  order_index: number;
  created_at?: string | null;
}

async function fetchAllQuestionsWithAnswersInternal(): Promise<QuestionWithAnswer[]> {
  const bundled = [...(defaultExamQuestions as QuestionWithAnswer[])].sort(
    (a, b) => a.order_index - b.order_index
  );

  if (isLiveSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data, error } = await supabase
        .from('questions')
        .select('*')
        .order('order_index', { ascending: true });

      if (!error && data && data.length > 0) {
        return (data as unknown as DbQuestionRow[]).map((q) => ({
          id: q.id,
          exam_type: q.exam_type,
          question_type: q.question_type || (q.options.length === 2 ? 'true_false' : 'multiple_choice'),
          question_text: q.question_text,
          options: Array.isArray(q.options) ? q.options : [],
          correct_option_index: Number(q.correct_option_index),
          order_index: Number(q.order_index || 1),
          created_at: q.created_at || undefined,
        }));
      }

      if (!error && data && data.length === 0 && bundled.length > 0) {
        const rows = bundled.map((q) => ({
          id: q.id,
          exam_type: q.exam_type,
          question_type: q.question_type || (q.options.length === 2 ? 'true_false' : 'multiple_choice'),
          question_text: q.question_text,
          options: q.options,
          correct_option_index: q.correct_option_index,
          order_index: q.order_index,
          created_at: q.created_at || new Date().toISOString(),
        }));
        const { error: seedError } = await supabase
          .from('questions')
          .upsert(rows, { onConflict: 'id' });
        if (seedError) {
          console.warn('Auto-seed questions warning:', seedError.message);
        }
        return bundled;
      }
    } catch (err) {
      console.warn('Supabase fetchQuestions warning, using bundled defaults:', err);
    }
    return bundled;
  }

  try {
    const fileContent = await fs.readFile(QUESTIONS_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(fileContent) as QuestionWithAnswer[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.sort((a, b) => a.order_index - b.order_index);
    }
  } catch {
    // fallback
  }
  return bundled;
}

export const getCachedQuestionsWithAnswers = unstable_cache(
  async () => fetchAllQuestionsWithAnswersInternal(),
  ['questions-all-v1'],
  { revalidate: 300, tags: [CACHE_TAGS.QUESTIONS] }
);

export async function getExamQuestionsWithAnswersInternal(
  examType?: ExamType
): Promise<QuestionWithAnswer[]> {
  const all = await getCachedQuestionsWithAnswers();
  if (!examType) return all;

  if (examType === 'pre_test' || examType === 'post_test') {
    return all
      .filter((q) => q.exam_type === 'pre_test' || q.exam_type === 'post_test')
      .sort((a, b) => a.order_index - b.order_index);
  }

  return all
    .filter((q) => q.exam_type === examType)
    .sort((a, b) => a.order_index - b.order_index);
}

/**
 * تنقية الأسئلة وإزالة عمود الإجابة الصحيحة تماماً قبل إرسالها لصفحات الطلاب
 */
export async function getSafeStudentExamQuestions(examType: ExamType): Promise<Question[]> {
  const list = await getExamQuestionsWithAnswersInternal(examType);
  return list.map((q) => ({
    id: q.id,
    exam_type: q.exam_type,
    question_type: q.question_type,
    question_text: q.question_text,
    options: q.options,
    order_index: q.order_index,
    created_at: q.created_at,
  }));
}

// =============================================================================
// 5. المكتبة الإثرائية (Supabase + unstable_cache)
// =============================================================================

async function fetchLibraryVideosInternal(): Promise<LibraryVideo[]> {
  const bundled = defaultLibraryVideos as LibraryVideo[];

  if (isLiveSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { data, error } = await supabase
        .from('library_videos')
        .select('*')
        .order('added_at', { ascending: false })
        .order('id', { ascending: true });

      if (!error && data && data.length > 0) {
        return data.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          youtubeUrl: item.youtube_url,
          youtubeId: item.youtube_id,
          category: item.category,
          duration: item.duration,
          addedAt: item.added_at,
        }));
      }

      if (!error && data && data.length === 0 && bundled.length > 0) {
        const insertRows = bundled.map((v) => ({
          id: v.id,
          title: v.title,
          description: v.description,
          youtube_url: v.youtubeUrl,
          youtube_id: v.youtubeId,
          category: v.category,
          duration: v.duration,
          added_at: v.addedAt,
        }));
        const { error: seedError } = await supabase
          .from('library_videos')
          .upsert(insertRows, { onConflict: 'id' });
        if (seedError) {
          console.warn('Auto-seed library_videos warning:', seedError.message);
        }
        return bundled;
      }
    } catch (err) {
      console.warn('Supabase fetchLibraryVideos warning, using bundled defaults:', err);
    }
    return bundled;
  }

  try {
    const fileContent = await fs.readFile(LIBRARY_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(fileContent) as LibraryVideo[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // fallback
  }
  return bundled;
}

export const getCachedLibraryVideos = unstable_cache(
  async () => fetchLibraryVideosInternal(),
  ['library-videos-v1'],
  { revalidate: 300, tags: [CACHE_TAGS.LIBRARY] }
);

// =============================================================================
// 6. دوال تعديل داخلية معزولة (ليست Server Actions عامة — لا يمكن استدعاؤها من المتصفح)
//    تحديث جزئي للأعمدة المتغيرة فقط + فحص أخطاء سوبابيز بدقة
// =============================================================================

export async function recordExamResultInternal(
  studentId: string,
  username: string | undefined,
  examType: ExamType,
  score: number,
  total: number,
  answers?: Record<string, number>,
  writtenAnswers?: Record<string, string>,
  options?: { alsoCompleteModuleId?: string }
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const student = await getStudentProgressRowByIdOrUsername(studentId, username);
    if (!student) {
      return { success: false, error: 'لم يتم العثور على سجل الطالب' };
    }
    if (student.isBanned) {
      return { success: false, error: 'عذراً، هذا الحساب موقوف من قِبل الإدارة' };
    }

    // منع إعادة الاختبار القبلي أو البعدي من جهة الخادم
    if (examType === 'pre_test' && student.preScore !== null) {
      return { success: false, error: 'تم تسليم الاختبار القبلي مسبقاً ولا يمكن إعادته.' };
    }
    if (examType === 'post_test' && student.postScore !== null) {
      return { success: false, error: 'تم تسليم الاختبار البعدي مسبقاً ولا يمكن إعادته.' };
    }

    const patch: Record<string, unknown> = { updated_at: nowIso };

    if (examType === 'pre_test') {
      patch.pre_score = score;
      if (answers) patch.pre_test_answers = answers;
      if (student.status === 'not_started') patch.status = 'in_progress';
    } else if (examType === 'post_test') {
      patch.post_score = score;
      if (answers) patch.post_test_answers = answers;
      const hasPostScale = student.postScaleScore !== null && student.postScaleScore !== undefined;
      patch.status = hasPostScale ? 'completed' : 'in_progress';
    } else if (examType.startsWith('module_')) {
      const modId = examType.replace('module_', '');
      const updatedQuizScores = {
        ...(student.moduleQuizScores || {}),
        [modId]: {
          score,
          total,
          completedAt: nowIso,
          answers: answers || {},
          ...(writtenAnswers && Object.keys(writtenAnswers).length > 0 ? { writtenAnswers } : {}),
        },
      };
      patch.module_quiz_scores = updatedQuizScores;
      if (student.status === 'not_started') patch.status = 'in_progress';

      if (options?.alsoCompleteModuleId) {
        const modules = await getCachedModules();
        const totalModules = modules.length || 1;
        const modIdx = modules.findIndex((m) => m.id === options.alsoCompleteModuleId);
        if (modIdx !== -1) {
          const currentCompleted = Math.max(
            parseInt(student.moduleProgress?.split('/')[0] || '0', 10) || 0,
            modIdx + 1
          );
          patch.module_progress = `${currentCompleted}/${totalModules}`;
        }
      }
    }

    const { error } = await supabase
      .from('accounts')
      .update(patch)
      .eq('id', student.id);

    if (error) {
      console.error('Supabase recordExamResultInternal error:', error.message);
      return { success: false, error: 'تعذر حفظ نتيجة الاختبار في قاعدة البيانات، يرجى المحاولة ثانية' };
    }

    return { success: true };
  }

  // Fallback محلي للتطوير فقط
  const students = await readLocalStudentsFile();
  const cleanId = studentId.trim().toLowerCase();
  const cleanUser = (username || '').trim().toLowerCase();
  const idx = students.findIndex(
    (s) =>
      s.id.toLowerCase() === cleanId ||
      (cleanUser && s.username.toLowerCase() === cleanUser)
  );
  if (idx === -1) return { success: false, error: 'لم يتم العثور على سجل الطالب' };
  if (students[idx].isBanned) return { success: false, error: 'هذا الحساب موقوف' };

  if (examType === 'pre_test' && students[idx].preScore !== null) {
    return { success: false, error: 'تم تسليم الاختبار القبلي مسبقاً ولا يمكن إعادته.' };
  }
  if (examType === 'post_test' && students[idx].postScore !== null) {
    return { success: false, error: 'تم تسليم الاختبار البعدي مسبقاً ولا يمكن إعادته.' };
  }

  if (examType === 'pre_test') {
    students[idx].preScore = score;
    if (answers) students[idx].preTestAnswers = answers;
    if (students[idx].status === 'not_started') students[idx].status = 'in_progress';
  } else if (examType === 'post_test') {
    students[idx].postScore = score;
    if (answers) students[idx].postTestAnswers = answers;
    const hasPostScale =
      students[idx].postScaleScore !== null && students[idx].postScaleScore !== undefined;
    students[idx].status = hasPostScale ? 'completed' : 'in_progress';
  } else if (examType.startsWith('module_')) {
    const modId = examType.replace('module_', '');
    students[idx].moduleQuizScores = {
      ...(students[idx].moduleQuizScores || {}),
      [modId]: {
        score,
        total,
        completedAt: nowIso,
        answers: answers || {},
        ...(writtenAnswers && Object.keys(writtenAnswers).length > 0 ? { writtenAnswers } : {}),
      },
    };
    if (students[idx].status === 'not_started') students[idx].status = 'in_progress';

    if (options?.alsoCompleteModuleId) {
      const modules = await getCachedModules();
      const totalModules = modules.length || 1;
      const modIdx = modules.findIndex((m) => m.id === options.alsoCompleteModuleId);
      if (modIdx !== -1) {
        const currentCompleted = Math.max(
          parseInt(students[idx].moduleProgress?.split('/')[0] || '0', 10) || 0,
          modIdx + 1
        );
        students[idx].moduleProgress = `${currentCompleted}/${totalModules}`;
      }
    }
  }

  students[idx].updatedAt = nowIso;
  await writeLocalStudentsFile(students);
  return { success: true };
}

export async function recordActivitySubmissionInternal(
  studentId: string,
  username: string | undefined,
  moduleId: string,
  data: { answerText: string; fileUrl?: string }
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const safeFileUrl = sanitizeSafeUrl(data.fileUrl);

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const student = await getStudentProgressRowByIdOrUsername(studentId, username);
    if (!student) return { success: false, error: 'لم يتم العثور على سجل الطالب' };
    if (student.isBanned) return { success: false, error: 'عذراً، هذا الحساب موقوف من قِبل الإدارة' };

    const existingSubs = student.activitySubmissions || {};
    const prevSub = existingSubs[moduleId];
    const updatedSubs = {
      ...existingSubs,
      [moduleId]: {
        answerText: data.answerText.trim(),
        fileUrl: safeFileUrl,
        submittedAt: nowIso,
        score: prevSub?.score ?? null,
        gradedAt: prevSub?.gradedAt,
        feedback: prevSub?.feedback,
      },
    };

    const { error } = await supabase
      .from('accounts')
      .update({
        activity_submissions: updatedSubs,
        updated_at: nowIso,
      })
      .eq('id', student.id);

    if (error) {
      console.error('Supabase recordActivitySubmissionInternal error:', error.message);
      return { success: false, error: 'تعذر حفظ إجابة النشاط في قاعدة البيانات' };
    }
    return { success: true };
  }

  const students = await readLocalStudentsFile();
  const cleanId = studentId.trim().toLowerCase();
  const cleanUser = (username || '').trim().toLowerCase();
  const idx = students.findIndex(
    (s) =>
      s.id.toLowerCase() === cleanId ||
      (cleanUser && s.username.toLowerCase() === cleanUser)
  );
  if (idx === -1) return { success: false, error: 'لم يتم العثور على سجل الطالب' };
  if (students[idx].isBanned) return { success: false, error: 'هذا الحساب موقوف' };

  const prevSub = students[idx].activitySubmissions?.[moduleId];
  students[idx].activitySubmissions = {
    ...(students[idx].activitySubmissions || {}),
    [moduleId]: {
      answerText: data.answerText.trim(),
      fileUrl: safeFileUrl,
      submittedAt: nowIso,
      score: prevSub?.score ?? null,
      gradedAt: prevSub?.gradedAt,
      feedback: prevSub?.feedback,
    },
  };
  students[idx].updatedAt = nowIso;
  await writeLocalStudentsFile(students);
  return { success: true };
}

export async function recordModuleCompletionInternal(
  studentId: string,
  username: string | undefined,
  moduleId: string
): Promise<{ success: boolean; progress?: string; error?: string }> {
  const modules = await getCachedModules();
  const totalModules = modules.length || 1;
  const moduleIndex = modules.findIndex((m) => m.id === moduleId);
  if (moduleIndex === -1) return { success: false, error: 'الوحدة غير موجودة' };

  const nowIso = new Date().toISOString();

  if (isLiveSupabaseConfigured()) {
    const supabase = createServiceClient();
    const student = await getStudentProgressRowByIdOrUsername(studentId, username);
    if (!student) return { success: false, error: 'لم يتم العثور على سجل الطالب' };
    if (student.isBanned) return { success: false, error: 'عذراً، هذا الحساب موقوف' };

    const currentCompleted = Math.max(
      parseInt(student.moduleProgress?.split('/')[0] || '0', 10) || 0,
      moduleIndex + 1
    );
    const nextProgress = `${currentCompleted}/${totalModules}`;

    const patch: Record<string, unknown> = {
      module_progress: nextProgress,
      updated_at: nowIso,
    };
    if (student.status === 'not_started') {
      patch.status = 'in_progress';
    }

    const { error } = await supabase.from('accounts').update(patch).eq('id', student.id);
    if (error) {
      console.error('Supabase recordModuleCompletionInternal error:', error.message);
      return { success: false, error: 'تعذر حفظ تقدم الوحدة' };
    }
    return { success: true, progress: nextProgress };
  }

  const students = await readLocalStudentsFile();
  const cleanId = studentId.trim().toLowerCase();
  const cleanUser = (username || '').trim().toLowerCase();
  const idx = students.findIndex(
    (s) =>
      s.id.toLowerCase() === cleanId ||
      (cleanUser && s.username.toLowerCase() === cleanUser)
  );
  if (idx === -1) return { success: false, error: 'لم يتم العثور على سجل الطالب' };

  const currentCompleted = Math.max(
    parseInt(students[idx].moduleProgress?.split('/')[0] || '0', 10) || 0,
    moduleIndex + 1
  );
  students[idx].moduleProgress = `${currentCompleted}/${totalModules}`;
  if (students[idx].status === 'not_started') students[idx].status = 'in_progress';
  students[idx].updatedAt = nowIso;
  await writeLocalStudentsFile(students);
  return { success: true, progress: students[idx].moduleProgress };
}

/**
 * جلب حسابات فريق الإعداد والإشراف (ذات صلاحيات الإدارة المخزنة في جدول accounts)
 * تُستخدم للمشرف العام فقط ولا تعيد كلمات المرور أبداً
 */
export async function backfillAdminEncryptedPasswordInternal(
  accountId: string,
  plainPassword: string
): Promise<void> {
  if (!isLiveSupabaseConfigured() || !accountId || !plainPassword) return;
  const encrypted = encryptAdminSecret(plainPassword);
  if (!encrypted) return;
  try {
    const supabase = createServiceClient();
    await supabase
      .from('accounts')
      .update({ encrypted_password: encrypted })
      .eq('id', accountId)
      .eq('role', 'admin');
  } catch {
    // non-fatal background backfill
  }
}

export async function getSupervisionAdminsInternal(options?: {
  includePasswords?: boolean;
}): Promise<
  Array<{
    id: string;
    username: string;
    fullName: string;
    category: 'supervision' | 'official';
    password?: string;
    isBanned: boolean;
    createdAt: string;
  }>
> {
  if (!isLiveSupabaseConfigured()) {
    return [];
  }

  const includePasswords = Boolean(options?.includePasswords);
  const selectCols = includePasswords
    ? 'id, username, full_name, is_banned, created_at, encrypted_password'
    : 'id, username, full_name, is_banned, created_at';

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('accounts')
    .select(selectCols)
    .eq('role', 'admin')
    .order('created_at', { ascending: true });

  if (error || !data) {
    if (error) {
      console.error('Supabase getSupervisionAdminsInternal error:', error.message);
    }
    return [];
  }

  const PRIORITY_ORDER: Record<string, number> = {
    'admin-hasnaa': 1,
    'admin-sanaa': 2,
    'admin-amira': 3,
    'admin-nayera': 4,
    'admin-01': 101,
    'admin-02': 102,
    'admin-03': 103,
    'admin-04': 104,
    'admin-05': 105,
    'admin-06': 106,
    'admin-07': 107,
    'admin-08': 108,
    'admin-09': 109,
    'admin-10': 110,
  };

  const SUPERVISION_IDS = new Set([
    'admin-hasnaa',
    'admin-sanaa',
    'admin-amira',
    'admin-nayera',
  ]);

  return (data as unknown as Array<Record<string, unknown>>)
    .map((row) => {
      const id = String(row.id);
      const decrypted = includePasswords
        ? decryptAdminSecret(typeof row.encrypted_password === 'string' ? row.encrypted_password : null)
        : null;
      return {
        id,
        username: String(row.username),
        fullName: String(row.full_name || row.username),
        category: (SUPERVISION_IDS.has(id) ? 'supervision' : 'official') as
          | 'supervision'
          | 'official',
        ...(includePasswords && decrypted ? { password: decrypted } : {}),
        isBanned: Boolean(row.is_banned),
        createdAt: String(row.created_at || ''),
      };
    })
    .sort((a, b) => {
      const pa = PRIORITY_ORDER[a.id] ?? 50;
      const pb = PRIORITY_ORDER[b.id] ?? 50;
      if (pa !== pb) return pa - pb;
      return a.createdAt.localeCompare(b.createdAt);
    });
}
