import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ระบบบัญชีรายรับ-รายจ่าย (LINE & Web Sync)',
  description: 'Full-Stack Accounting Dashboard เชื่อมต่อกับ Supabase และรองรับ LINE Webhook',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="antialiased bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
