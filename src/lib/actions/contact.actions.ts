'use server';

import crypto from 'crypto';

export interface SubmitContactInquiryParams {
  category: string;
  fullName: string;
  studentCode?: string;
  contactInfo?: string;
  subject?: string;
  message: string;
}

export async function submitContactInquiryAction(
  params: SubmitContactInquiryParams
): Promise<{ success: boolean; ticketId?: string; error?: string }> {
  try {
    const cleanName = (params.fullName || '').trim();
    const cleanMessage = (params.message || '').trim();
    const cleanCategory = (params.category || 'استفسار عام').trim().slice(0, 60);
    const cleanCode = (params.studentCode || '').trim().slice(0, 40);
    const cleanContact = (params.contactInfo || '').trim().slice(0, 120);
    const cleanSubject = (params.subject || 'استفسار من المنصة').trim().slice(0, 200);

    if (!cleanName || cleanName.length < 2) {
      return { success: false, error: 'يرجى إدخال الاسم الكامل' };
    }
    if (cleanName.length > 120) {
      return { success: false, error: 'الاسم الكامل أطول من الحد المسموح' };
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      return { success: false, error: 'يرجى كتابة نص الرسالة أو الاستفسار (5 أحرف على الأقل)' };
    }
    if (cleanMessage.length > 3000) {
      return { success: false, error: 'نص الرسالة طويل جداً (الحد الأقصى 3000 حرف)' };
    }

    const randomNum = crypto.randomInt(100000, 999999);
    const randomTicketId = `TNT-${cleanCategory.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'INQ'}-${randomNum}`;
    const timestamp = new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' });

    const webhookUrl = process.env.GOOGLE_SHEETS_CONTACT_WEBHOOK_URL?.trim();

    if (webhookUrl) {
      const payload = {
        ticketId: randomTicketId,
        timestamp,
        category: cleanCategory,
        fullName: cleanName,
        studentCode: cleanCode,
        contactInfo: cleanContact,
        subject: cleanSubject,
        message: cleanMessage,
      };

      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          redirect: 'follow',
          signal: AbortSignal.timeout(8000),
        });
      } catch (networkErr) {
        console.warn('Contact webhook notice:', networkErr);
      }
    } else {
      console.warn('GOOGLE_SHEETS_CONTACT_WEBHOOK_URL is not configured in environment variables.');
    }

    return {
      success: true,
      ticketId: randomTicketId,
    };
  } catch (err: unknown) {
    console.error('Error submitting contact inquiry:', err);
    return {
      success: false,
      error: 'حدث خطأ أثناء إرسال الاستفسار، يرجى المحاولة مرة أخرى.',
    };
  }
}
