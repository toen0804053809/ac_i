import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  getConfiguredCredentials,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

// Simple in-memory rate limiter per IP (max 8 failed attempts per 10 minutes)
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;
const attemptStore = new Map<string, { count: number; resetAt: number }>();

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'local';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = attemptStore.get(ip);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailure(ip: string) {
  const now = Date.now();
  const entry = attemptStore.get(ip);
  if (!entry || entry.resetAt <= now) {
    attemptStore.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารออีก ${Math.ceil(rate.retryAfterSec / 60)} นาที`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const rememberMe = Boolean(body.rememberMe);

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const expected = getConfiguredCredentials();
    if (username !== expected.username || password !== expected.password) {
      recordFailure(ip);
      return NextResponse.json(
        { success: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' },
        { status: 401 }
      );
    }

    // Clear failed counter on successful login
    attemptStore.delete(ip);

    const { token, maxAge } = await createSessionToken(username, rememberMe);

    const response = NextResponse.json({
      success: true,
      user: { username },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
