import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';

const PUBLIC_API_PREFIXES = [
  '/api/auth/',
  '/api/line-webhook',
  '/api/auto-sync',
  '/api/cron/',
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ปล่อยผ่านไฟล์ระบบของ Next.js และไฟล์ static
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico)$/)
  ) {
    return NextResponse.next();
  }

  // ปล่อยผ่าน Public APIs (Auth, LINE Webhook, Mobile Auto-Sync)
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  // หน้า /login: ถ้าล็อกอินแล้วให้เด้งเข้า Dashboard ทันที
  if (pathname === '/login') {
    if (session) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // ป้องกัน API ภายใน (เช่น /api/transactions)
  if (pathname.startsWith('/api/')) {
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // หน้าเว็บทั้งหมด: ถ้ายังไม่ล็อกอินให้เด้งไป /login
  if (!session) {
    const loginUrl = new URL('/login', request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
