'use server';

import fs from 'fs/promises';
import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ModuleData } from '@/lib/types/database';
import { createServiceClient } from '@/lib/supabase/server';
import { isLiveSupabaseConfigured } from '@/lib/supabase/config';
import { assertAdmin, getVerifiedUserSession } from '@/lib/auth/session';
import {
  CACHE_TAGS,
  getCachedModules,
  mapModuleDataToDbRow,
  MODULES_FILE_PATH,
  recordActivitySubmissionInternal,
  recordModuleCompletionInternal,
  sanitizeSafeUrl,
} from '@/lib/server/data';

async function saveModulesLocally(modules: ModuleData[]): Promise<boolean> {
  if (isLiveSupabaseConfigured()) return true;
  try {
    await fs.writeFile(MODULES_FILE_PATH, JSON.stringify(modules, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing local modules.json:', err);
    return false;
  }
}

// 1. قراءة قائمة الموديولات (مخزنة مؤقتاً عبر unstable_cache)
export async function getModulesListAction(): Promise<ModuleData[]> {
  return getCachedModules();
}

// 2. إضافة موديول جديد (تُحفظ في Supabase مع تحديث الكاش)
export async function createModuleAction(
  data: Omit<ModuleData, 'id' | 'createdAt'>
): Promise<{ success: boolean; module?: ModuleData; error?: string }> {
  try {
    await assertAdmin();

    const cleanTitle = data.title?.trim();
    if (!cleanTitle) {
      return { success: false, error: 'يرجى إدخال عنوان الوحدة التعليمية' };
    }

    const modules = await getCachedModules();
    const newId = `module-${Date.now()}`;
    const nextOrder =
      data.order || (modules.length > 0 ? Math.max(...modules.map((m) => m.order)) + 1 : 1);

    const newModule: ModuleData = {
      id: newId,
      order: nextOrder,
      title: cleanTitle,
      subtitle: data.subtitle?.trim() || '',
      durationMinutes: data.durationMinutes || 30,
      images: Array.isArray(data.images) ? data.images.filter(Boolean) : [],
      slides: Array.isArray(data.slides) ? data.slides : [],
      scaffolding: data.scaffolding || undefined,
      sections: Array.isArray(data.sections) ? data.sections : [],
      activity: {
        id: `act-${newId}`,
        title: data.activity?.title?.trim() || 'نشاط تطبيقي',
        description: data.activity?.description?.trim() || '',
        requiresSubmission: data.activity?.requiresSubmission ?? true,
      },
      activities: Array.isArray(data.activities) ? data.activities : undefined,
      selfAssessmentQuestions: Array.isArray(data.selfAssessmentQuestions)
        ? data.selfAssessmentQuestions
        : undefined,
      createdAt: new Date().toISOString(),
    };

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase.from('modules').insert({
        ...mapModuleDataToDbRow(newModule),
        created_at: newModule.createdAt,
      });

      if (error) {
        console.error('Supabase createModule error:', error.message);
        return { success: false, error: 'تعذر حفظ الوحدة التعليمية في قاعدة البيانات' };
      }
    } else {
      const updated = [...modules, newModule].sort((a, b) => a.order - b.order);
      await saveModulesLocally(updated);
    }

    updateTag(CACHE_TAGS.MODULES);
    revalidatePath('/');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true, module: newModule };
  } catch (err: unknown) {
    console.error('Error creating module:', err);
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء إضافة الموديول التعليمي';
    return { success: false, error: message };
  }
}

// 3. تعديل موديول موجود (تُحفظ في Supabase مع تحديث الكاش)
export async function updateModuleAction(
  id: string,
  data: Partial<ModuleData>
): Promise<{ success: boolean; module?: ModuleData; error?: string }> {
  try {
    await assertAdmin();

    const modules = await getCachedModules();
    const idx = modules.findIndex((m) => m.id === id);

    if (idx === -1) {
      return { success: false, error: 'لم يتم العثور على الوحدة التعليمية' };
    }

    const updatedModule: ModuleData = {
      ...modules[idx],
      ...data,
      id,
      title: data.title ? data.title.trim() : modules[idx].title,
      subtitle: data.subtitle !== undefined ? data.subtitle.trim() : modules[idx].subtitle,
      images: Array.isArray(data.images) ? data.images.filter(Boolean) : modules[idx].images,
      slides: Array.isArray(data.slides) ? data.slides : modules[idx].slides,
      scaffolding: data.scaffolding !== undefined ? data.scaffolding : modules[idx].scaffolding,
      sections: Array.isArray(data.sections) ? data.sections : modules[idx].sections,
      activity: data.activity
        ? { ...modules[idx].activity, ...data.activity }
        : modules[idx].activity,
      updatedAt: new Date().toISOString(),
    };

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('modules')
        .update(mapModuleDataToDbRow(updatedModule))
        .eq('id', id);

      if (error) {
        console.error('Supabase updateModule error:', error.message);
        return { success: false, error: 'تعذر تحديث الوحدة التعليمية في قاعدة البيانات' };
      }
    } else {
      const next = [...modules];
      next[idx] = updatedModule;
      next.sort((a, b) => a.order - b.order);
      await saveModulesLocally(next);
    }

    updateTag(CACHE_TAGS.MODULES);
    revalidatePath('/');
    revalidatePath('/modules');
    revalidatePath(`/modules/${id}`);
    revalidatePath('/admin/dashboard');

    return { success: true, module: updatedModule };
  } catch (err: unknown) {
    console.error('Error updating module:', err);
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ التعديلات';
    return { success: false, error: message };
  }
}

// 4. حذف موديول (يحذف من Supabase مع تحديث الكاش)
export async function deleteModuleAction(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertAdmin();

    if (isLiveSupabaseConfigured()) {
      const supabase = createServiceClient();
      const { error } = await supabase.from('modules').delete().eq('id', id);
      if (error) {
        console.error('Supabase deleteModule error:', error.message);
        return { success: false, error: 'تعذر حذف الوحدة التعليمية من قاعدة البيانات' };
      }
    } else {
      const modules = await getCachedModules();
      const filtered = modules.filter((m) => m.id !== id);
      if (filtered.length === modules.length) {
        return { success: false, error: 'لم يتم العثور على الوحدة لحذفها' };
      }
      await saveModulesLocally(filtered);
    }

    updateTag(CACHE_TAGS.MODULES);
    revalidatePath('/');
    revalidatePath('/modules');
    revalidatePath('/admin/dashboard');

    return { success: true };
  } catch (err: unknown) {
    console.error('Error deleting module:', err);
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء حذف الوحدة';
    return { success: false, error: message };
  }
}

// 5. تسليم الطالب لحل النشاط التطبيقي في الموديول (بجلسة موقّعة رقمياً وتحديث جزئي آمن)
export async function submitModuleActivityAction(
  moduleId: string,
  answerText: string,
  fileUrl?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanText = (answerText || '').trim();
    if (cleanText.length < 5) {
      return { success: false, error: 'يرجى كتابة إجابة وافية للنشاط (5 أحرف على الأقل)' };
    }
    if (cleanText.length > 25000) {
      return { success: false, error: 'نص إجابة النشاط طويل جداً' };
    }

    const session = await getVerifiedUserSession();
    if (!session) {
      return { success: false, error: 'يرجى تسجيل الدخول أولاً لتسليم النشاط' };
    }

    if (session.role === 'admin') {
      return { success: true };
    }

    const safeFileUrl = sanitizeSafeUrl(fileUrl);
    const res = await recordActivitySubmissionInternal(session.id, session.student_id, moduleId, {
      answerText: cleanText,
      fileUrl: safeFileUrl,
    });

    if (res.success) {
      revalidatePath('/', 'layout');
      revalidatePath(`/modules/${moduleId}`);
      revalidatePath('/modules');
      revalidatePath('/admin/dashboard');
      return { success: true };
    }

    return { success: false, error: res.error || 'فشل تسليم النشاط' };
  } catch (err) {
    console.error('Error in submitModuleActivityAction:', err);
    return { success: false, error: 'حدث خطأ أثناء تسليم النشاط' };
  }
}

// 6. إتمام الوحدة والانتقال للتالي (بجلسة موقّعة رقمياً وتحديث جزئي واحد)
export async function completeModuleAction(moduleId: string): Promise<void> {
  const modules = await getCachedModules();
  const moduleIndex = modules.findIndex((m) => m.id === moduleId);
  if (moduleIndex === -1) return;

  const nextIndex = moduleIndex + 1;
  const session = await getVerifiedUserSession();

  if (session && session.role === 'student') {
    await recordModuleCompletionInternal(session.id, session.student_id, moduleId);
  }

  revalidatePath('/modules');
  revalidatePath(`/modules/${moduleId}`);
  revalidatePath('/');
  revalidatePath('/post-test');
  revalidatePath('/admin/dashboard');

  if (nextIndex >= modules.length) {
    redirect('/post-test');
  } else {
    redirect('/modules');
  }
}
