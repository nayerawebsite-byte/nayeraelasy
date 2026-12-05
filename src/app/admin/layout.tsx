import { redirect } from 'next/navigation';
import { getVerifiedSessionCached } from '@/lib/server/data';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getVerifiedSessionCached();

  if (!session) {
    redirect('/login');
  }

  // جدار حماية صارم بالتحقق الرقمي: خاص فقط بحسابات المسؤول
  if (session.role !== 'admin') {
    redirect('/');
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {children}
    </div>
  );
}
