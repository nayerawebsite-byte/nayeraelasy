'use server';

import fs from 'fs/promises';
import { revalidatePath, updateTag } from 'next/cache';
import type { ExamType, Question, QuestionWithAnswer, QuestionType } from '@/lib/types/database';
import { createServiceClient } from '@/lib/supabase/server';
import { isLiveSupabaseConfigured } from '@/lib/supabase/config';
import { assertAdmin, getVerifiedUserSession } from '@/lib/auth/session';
import {
  CACHE_TAGS,
  getCachedModules,
  getCachedQuestionsWithAnswers,
  getExamQuestionsWithAnswersInternal,
  getSafeStudentExamQuestions,
  QUESTIONS_FILE_PATH,
  recordExamResultInternal,
} from '@/lib/server/data';

async function saveQuestionsLocally(questions: QuestionWithAnswer[]): Promise<boolean> {
  if (isLiveSupabaseConfigured()) return true;
  try {
    await fs.writeFile(QUESTIONS_FILE_PATH, JSON.stringify(questions, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing local exam-questions.json:', err);
    return false;
  }
}

// 1. قراءة جميع الأسئلة بالإجابات النموذجية — محصورة بالمشرف الأكاديمي فقط!
export async function getAllQuestionsAction(): Promise<QuestionWithAnswer[]> {
  await assertAdmin();
  return getCachedQuestionsWithAnswers();
}

// 2. جلب أسئلة اختبار معين للطلاب (بدون عمود الإجابة الصحيحة correct_option_index نهائياً)
export async function getExamQuestionsAction(examType?: ExamType): Promise<Question[]> {
  if (examType) {
    return getSafeStudentExamQuestions(examType);
  }
  const all = await getCachedQuestionsWithAnswers();
  return all.map((q) => ({
    id: q.id,
    exam_type: q.exam_type,
    question_type: q.question_type,
    question_text: q.question_text,
    options: q.options,
    order_index: q.order_index,
    created_at: q.created_at,
  }));
}

// 3. إضافة سؤال جديد لبنك الأسئلة (تُحفظ مباشرة في Supabase مع تحديث الكاش)
export async function createExamQuestionAction(data: {
  exam_type: ExamType;
  question_type?: QuestionType;
  question_text: string;
  options: string[];
  correct_option_index: number;
  order_index?: number;
}): Promise<{ success: boolean; question?: QuestionWithAnswer; error?: string }> {
  try {
    await assertAdmin();

    const cleanText = data.question_text?.trim();
    if (!cleanText) {
      return { success: false, error: 'يرجى إدخال نص السؤال' };
    }

    const cleanOptions = data.options?.map((o) => o.trim()).filter(Boolean) || [];
    if (cleanOptions.length < 2) {
      return { success: false, error: 'يجب توفير اختيارين على الأقل لكل سؤال' };
    }

    if (
      data.correct_option_index === undefined ||
      data.correct_option_index < 0 ||
      data.correct_option_index >= cleanOptions.length
    ) {
      return { success: false, error: 'يرجى تحديد الإجابة الصحيحة بشكل صحيح' };
    }

    const effectiveExamType: ExamType =
      data.exam_type === 'post_test' ? 'pre_test' : data.exam_type;

    const allQuestions = await getCachedQuestionsWithAnswers();
    const sameTypeQuestions = allQuestions.filter((q) =>
      effectiveExamType === 'pre_test'
        ? q.exam_type === 'pre_test' || q.exam_type === 'post_test'
        : q.exam_type === effectiveExamType
    );
    const nextOrder =
      data.order_index ||
      (sameTypeQuestions.length > 0
        ? Math.max(...sameTypeQuestions.map((q) => q.order_index)) + 1
        : 1);

    const questionType: QuestionType =
      data.question_type || (cleanOptions.length === 2 ? 'true_false' : 'multiple_choice');

    const prefix = effectiveExamType.startsWith('module_')
      ? effectiveExamType.replace('module_', 'mod-')
      : 'main';

    const newQuestion: QuestionWithAnswer = {
      id: `q-${prefix}-${Date.now()}`,
      exam_type: effectiveExamType,
      question_type: questionType,
      question_text: cleanText,
      options: cleanOptions,
      correct_option_index: data.correct_option_index,
      order_index: nextOrder,
      created_at: new Date().toISOString(),
    };

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase.from('questions').insert({
        id: newQuestion.id,
        exam_type: newQuestion.exam_type,
        question_type: newQuestion.question_type,
        question_text: newQuestion.question_text,
        options: newQuestion.options,
        correct_option_index: newQuestion.correct_option_index,
        order_index: newQuestion.order_index,
        created_at: newQuestion.created_at,
      });

      if (error) {
        console.error('Supabase createExamQuestion error:', error.message);
        return { success: false, error: 'تعذر حفظ السؤال في قاعدة البيانات' };
      }
    } else {
      const saved = await saveQuestionsLocally([...allQuestions, newQuestion]);
      if (!saved) {
        return { success: false, error: 'تعذر حفظ السؤال محلياً' };
      }
    }

    updateTag(CACHE_TAGS.QUESTIONS);
    revalidatePath('/pre-test');
    revalidatePath('/post-test');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true, question: newQuestion };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة السؤال';
    return { success: false, error: message };
  }
}

// 4. تعديل سؤال موجود (تُحفظ مباشرة في Supabase مع تحديث الكاش)
export async function updateExamQuestionAction(
  id: string,
  data: Partial<QuestionWithAnswer>
): Promise<{ success: boolean; question?: QuestionWithAnswer; error?: string }> {
  try {
    await assertAdmin();

    const allQuestions = await getCachedQuestionsWithAnswers();
    const idx = allQuestions.findIndex((q) => q.id === id);

    if (idx === -1) {
      return { success: false, error: 'لم يتم العثور على السؤال' };
    }

    const updatedQuestion: QuestionWithAnswer = {
      ...allQuestions[idx],
      ...data,
      id,
      question_text: data.question_text ? data.question_text.trim() : allQuestions[idx].question_text,
      options: data.options
        ? data.options.map((o) => o.trim()).filter(Boolean)
        : allQuestions[idx].options,
    };

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('questions')
        .update({
          exam_type: updatedQuestion.exam_type,
          question_type: updatedQuestion.question_type || 'multiple_choice',
          question_text: updatedQuestion.question_text,
          options: updatedQuestion.options,
          correct_option_index: updatedQuestion.correct_option_index,
          order_index: updatedQuestion.order_index,
        })
        .eq('id', id);

      if (error) {
        console.error('Supabase updateExamQuestion error:', error.message);
        return { success: false, error: 'تعذر تحديث السؤال في قاعدة البيانات' };
      }
    } else {
      const nextList = [...allQuestions];
      nextList[idx] = updatedQuestion;
      const saved = await saveQuestionsLocally(nextList);
      if (!saved) {
        return { success: false, error: 'تعذر حفظ تعديل السؤال محلياً' };
      }
    }

    updateTag(CACHE_TAGS.QUESTIONS);
    revalidatePath('/pre-test');
    revalidatePath('/post-test');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true, question: updatedQuestion };
  } catch (err: unknown) {
    console.error('Error updating question:', err);
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء تعديل السؤال';
    return { success: false, error: message };
  }
}

// 5. حذف سؤال (يحذف مباشرة من Supabase مع تحديث الكاش)
export async function deleteExamQuestionAction(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertAdmin();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase.from('questions').delete().eq('id', id);
      if (error) {
        console.error('Supabase deleteExamQuestion error:', error.message);
        return { success: false, error: 'تعذر حذف السؤال من قاعدة البيانات' };
      }
    } else {
      const allQuestions = await getCachedQuestionsWithAnswers();
      const filtered = allQuestions.filter((q) => q.id !== id);
      if (filtered.length === allQuestions.length) {
        return { success: false, error: 'لم يتم العثور على السؤال لحذفه' };
      }
      await saveQuestionsLocally(filtered);
    }

    updateTag(CACHE_TAGS.QUESTIONS);
    revalidatePath('/pre-test');
    revalidatePath('/post-test');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true };
  } catch (err: unknown) {
    console.error('Error deleting question:', err);
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء حذف السؤال';
    return { success: false, error: message };
  }
}

// 6. تسليم وتصحيح الاختبار ديناميكياً وحفظ إجابات الطالب باستعلام تحديث جزئي واحد
export interface SubmitExamResult {
  success: boolean;
  score?: number;
  total?: number;
  error?: string;
}

export async function submitExamAction(
  examType: ExamType,
  answers: Record<string, number>,
  writtenAnswers?: Record<string, string>
): Promise<SubmitExamResult> {
  const session = await getVerifiedUserSession();
  if (!session) {
    return { success: false, error: 'يجب تسجيل الدخول أولاً لتسليم الاختبار' };
  }

  // 1. جلب أسئلة الاختبار مع مفتاح التصحيح من الكاش الداخلي على الخادم فقط
  const questions = await getExamQuestionsWithAnswersInternal(examType);
  const totalQuestions = questions.length;

  let selfAssessmentCount = 0;
  let completedModuleId: string | undefined;

  if (examType.startsWith('module_')) {
    const modId = examType.replace('module_', '');
    completedModuleId = modId;
    const modules = await getCachedModules();
    const targetMod = modules.find((m) => m.id === modId);
    const selfQs = targetMod?.selfAssessmentQuestions || [];
    selfAssessmentCount = selfQs.length;

    if (selfQs.length > 0) {
      const missingWritten = selfQs.filter(
        (sq) => !(writtenAnswers?.[sq.id] || '').trim()
      ).length;
      if (missingWritten > 0) {
        return {
          success: false,
          error: `لا يمكن تسليم التقويم: يرجى الإجابة على جميع أسئلة التقويم الذاتي المقالية أولاً (متبقي ${missingWritten} سؤال).`,
        };
      }
    }
  }

  if (totalQuestions === 0 && selfAssessmentCount === 0) {
    return { success: false, error: 'لا توجد أسئلة متوفرة في هذا الاختبار حالياً' };
  }

  const unansweredCount = questions.filter((q) => answers?.[q.id] === undefined).length;
  if (unansweredCount > 0) {
    return {
      success: false,
      error: `لا يمكن تسليم الاختبار: متبقي ${unansweredCount} أسئلة لم يتم الإجابة عليها. يجب الإجابة على كافة الأسئلة أولاً.`,
    };
  }

  // تصحيح آمن على الخادم وتنقية خريطة الإجابات لتشمل أسئلة هذا الاختبار فقط
  let calculatedScore = 0;
  const sanitizedAnswers: Record<string, number> = {};
  questions.forEach((q) => {
    const selected = Number(answers[q.id]);
    if (Number.isInteger(selected) && selected >= 0 && selected < q.options.length) {
      sanitizedAnswers[q.id] = selected;
      if (selected === q.correct_option_index) {
        calculatedScore += 1;
      }
    }
  });

  // تنظيف الإجابات المقالية بحد أقصى منطقي لكل سؤال
  let sanitizedWritten: Record<string, string> | undefined;
  if (writtenAnswers && Object.keys(writtenAnswers).length > 0) {
    sanitizedWritten = {};
    for (const [k, v] of Object.entries(writtenAnswers)) {
      if (typeof v === 'string') {
        sanitizedWritten[k] = v.trim().slice(0, 5000);
      }
    }
  }

  // للأدمن (معاينة فقط) لا نكتب في جدول الطلاب
  if (session.role === 'admin') {
    return {
      success: true,
      score: calculatedScore,
      total: totalQuestions,
    };
  }

  // 2. حفظ النتيجة وإتمام الموديول (إن كان تقويم موديول) في عملية تحديث جزئية واحدة فقط
  const saveRes = await recordExamResultInternal(
    session.id,
    session.student_id,
    examType,
    calculatedScore,
    totalQuestions,
    sanitizedAnswers,
    sanitizedWritten,
    completedModuleId ? { alsoCompleteModuleId: completedModuleId } : undefined
  );

  if (!saveRes.success) {
    return { success: false, error: saveRes.error || 'تعذر حفظ نتيجة الاختبار' };
  }

  revalidatePath('/');
  revalidatePath('/pre-test');
  revalidatePath('/pre-scale');
  revalidatePath('/post-test');
  revalidatePath('/post-scale');
  revalidatePath('/modules');
  revalidatePath('/admin/dashboard');

  return {
    success: true,
    score: calculatedScore,
    total: totalQuestions,
  };
}
