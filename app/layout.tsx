import type { Metadata } from 'next';
import { IBM_Plex_Sans_Thai } from 'next/font/google';
import './globals.css';

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ibm-plex-thai',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SmartLedger — ระบบบัญชีรายรับ-รายจ่ายอัจฉริยะ',
  description: 'Full-Stack Personal Finance Dashboard เชื่อมต่อ Supabase, LINE OA และแจ้งเตือนธนาคารอัตโนมัติ',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={ibmPlexSansThai.variable}>
      <body className="font-sans antialiased bg-[#F4F7F6] text-slate-900 selection:bg-emerald-100 selection:text-emerald-900">
        {children}
      </body>
    </html>
  );
}
