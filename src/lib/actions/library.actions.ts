'use server';

import fs from 'fs/promises';
import { revalidatePath, updateTag } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';
import { isLiveSupabaseConfigured } from '@/lib/supabase/config';
import { assertAdmin } from '@/lib/auth/session';
import {
  CACHE_TAGS,
  getCachedLibraryVideos,
  LIBRARY_FILE_PATH,
  type LibraryVideo,
} from '@/lib/server/data';

export type { LibraryVideo };

// استخراج معرّف فيديو اليوتيوب من أي رابط (Standard, Shortened, Embed, etc.)
export async function extractYouTubeId(url: string): Promise<string | null> {
  if (!url) return null;
  const trimmed = url.trim();

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  const watchMatch = trimmed.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i
  );
  if (watchMatch && watchMatch[1]) {
    return watchMatch[1];
  }

  return null;
}

// جلب قائمة الفيديوهات (مخزنة مؤقتاً عبر unstable_cache لتقليل الطلبات لصفر تقريباً)
export async function getLibraryVideos(): Promise<LibraryVideo[]> {
  return getCachedLibraryVideos();
}

// إضافة فيديو يوتيوب جديد من لوحة تحكم المشرف (محمية بصلاحية الأدمن)
export async function addLibraryVideoAction(
  prevState: { error?: string; success?: boolean } | null,
  formData: FormData
): Promise<{ error?: string; success?: boolean }> {
  try {
    await assertAdmin();
  } catch (authErr: unknown) {
    const msg = authErr instanceof Error ? authErr.message : 'غير مصرح لك بتنفيذ هذه العملية';
    return { error: msg };
  }

  const title = (formData.get('title') as string)?.trim();
  const youtubeUrl = (formData.get('youtubeUrl') as string)?.trim();
  const category = (formData.get('category') as string)?.trim() || '';
  const duration = (formData.get('duration') as string)?.trim() || '';
  const description = (formData.get('description') as string)?.trim() || '';

  if (!title || !youtubeUrl) {
    return { error: 'يرجى إدخال عنوان الفيديو ورابط اليوتيوب' };
  }

  const youtubeId = await extractYouTubeId(youtubeUrl);
  if (!youtubeId) {
    return {
      error:
        'رابط اليوتيوب غير صحيح، يرجى التأكد من الرابط (مثال: https://www.youtube.com/watch?v=...)',
    };
  }

  const newVideo: LibraryVideo = {
    id: `vid-${Date.now()}`,
    title: title.slice(0, 200),
    description: (
      description || 'محتوى مرئي إثرائي حول تصميم وإنتاج المتاحف الافتراضية.'
    ).slice(0, 1000),
    youtubeUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
    youtubeId,
    category: category.slice(0, 100),
    duration: duration.slice(0, 50),
    addedAt: new Date().toISOString().split('T')[0],
  };

  if (isLiveSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase.from('library_videos').insert({
        id: newVideo.id,
        title: newVideo.title,
        description: newVideo.description,
        youtube_url: newVideo.youtubeUrl,
        youtube_id: newVideo.youtubeId,
        category: newVideo.category,
        duration: newVideo.duration,
        added_at: newVideo.addedAt,
      });

      if (error) {
        console.error('Supabase add video error:', error.message);
        return { error: 'تعذر حفظ الفيديو في قاعدة البيانات، يرجى المحاولة ثانية' };
      }

      updateTag(CACHE_TAGS.LIBRARY);
      revalidatePath('/library');
      revalidatePath('/admin/dashboard');
      return { success: true };
    } catch (err) {
      console.error('Supabase add video exception:', err);
      return { error: 'حدث خطأ أثناء الاتصال بقاعدة البيانات' };
    }
  }

  try {
    const currentVideos = await getCachedLibraryVideos();
    const updatedVideos = [newVideo, ...currentVideos.filter((v) => v.id !== newVideo.id)];
    await fs.writeFile(LIBRARY_FILE_PATH, JSON.stringify(updatedVideos, null, 2), 'utf-8');

    updateTag(CACHE_TAGS.LIBRARY);
    revalidatePath('/library');
    revalidatePath('/admin/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Failed to save library video locally:', error);
    return { error: 'حدث خطأ أثناء حفظ الفيديو' };
  }
}

// حذف فيديو من المكتبة (محمية بصلاحية الأدمن)
export async function deleteLibraryVideoAction(
  videoId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertAdmin();
  } catch (authErr: unknown) {
    const msg = authErr instanceof Error ? authErr.message : 'غير مصرح لك بتنفيذ هذه العملية';
    return { success: false, error: msg };
  }

  if (!videoId || !videoId.trim()) {
    return { success: false, error: 'معرف الفيديو غير صالح' };
  }

  if (isLiveSupabaseConfigured()) {
    try {
      const supabase = createServiceClient();
      const { error } = await supabase
        .from('library_videos')
        .delete()
        .eq('id', videoId);

      if (error) {
        console.error('Supabase delete video error:', error.message);
        return { success: false, error: 'فشل حذف الفيديو من قاعدة البيانات' };
      }

      updateTag(CACHE_TAGS.LIBRARY);
      revalidatePath('/library');
      revalidatePath('/admin/dashboard');
      return { success: true };
    } catch (err: unknown) {
      console.error('Supabase delete video exception:', err);
      return { success: false, error: 'فشل حذف الفيديو من قاعدة البيانات' };
    }
  }

  try {
    const currentVideos = await getCachedLibraryVideos();
    const updated = currentVideos.filter((v) => v.id !== videoId);
    await fs.writeFile(LIBRARY_FILE_PATH, JSON.stringify(updated, null, 2), 'utf-8');

    updateTag(CACHE_TAGS.LIBRARY);
    revalidatePath('/library');
    revalidatePath('/admin/dashboard');
    return { success: true };
  } catch (err) {
    console.error('Failed to delete video locally:', err);
    return { success: false, error: 'فشل حذف الفيديو محلياً' };
  }
}
